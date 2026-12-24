from dataclasses import dataclass
from datetime import datetime, timedelta

from loguru import logger
from sqlalchemy import and_, func, or_, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.database.schemas import (
    AccessRequestRow,
    AccessStatus,
    EmailJobRow,
    EmailJobStatus,
    EmailKind,
    UserAdditionRow,
)

QUEUE_CHANNEL = "access_queue"
EMAIL_CHANNEL = "email_jobs"

_ADDITION_WINDOW = timedelta(hours=24)


@dataclass(frozen=True)
class QueueSnapshot:
    """The queue as of one instant."""

    active_since: list[datetime]
    waiting: int
    recent_additions: list[datetime]


class AccessRequestRepository:
    """Repository for access requests stored in Postgres."""

    def __init__(self, sessions: async_sessionmaker[AsyncSession]):
        self._sessions = sessions

    async def request_access(
        self, email: str, *, token: str, variables: dict[str, str], now: datetime
    ) -> bool:
        """Start a request and save its verification email, unless one is live."""
        new_request = insert(AccessRequestRow).values(
            email=email.lower(),
            status=AccessStatus.PENDING,
            requested_at=now,
            token=token,
            token_expires_at=None,
            queued_at=None,
            next_attempt_at=None,
            activated_at=None,
        )
        upsert = new_request.on_conflict_do_update(
            index_elements=[AccessRequestRow.email],
            set_={
                column.name: new_request.excluded[column.name]
                for column in AccessRequestRow.__table__.columns
                if column.name not in ("id", "email")
            },
            where=or_(
                AccessRequestRow.status.in_(
                    [AccessStatus.EXPIRED, AccessStatus.FAILED]
                ),
                and_(
                    AccessRequestRow.status == AccessStatus.PENDING,
                    AccessRequestRow.token_expires_at <= now,
                ),
            ),
        ).returning(AccessRequestRow.id)

        async with self._sessions.begin() as session:
            request_id = await session.scalar(upsert)
            if request_id is None:
                return False
            session.add(
                EmailJobRow(
                    access_request_id=request_id,
                    kind=EmailKind.VERIFICATION,
                    variables=variables,
                    status=EmailJobStatus.PENDING,
                    next_attempt_at=now,
                    created_at=now,
                )
            )
            await session.execute(select(func.pg_notify(EMAIL_CHANNEL, "")))

        logger.debug(f"Saved access request {request_id}")
        return True

    async def verify(self, token: str, *, now: datetime) -> str | None:
        """Queue the request behind a link and return its email, if the link is good."""
        enqueue = (
            update(AccessRequestRow)
            .where(
                AccessRequestRow.token == token,
                AccessRequestRow.status == AccessStatus.PENDING,
                or_(
                    AccessRequestRow.token_expires_at.is_(None),
                    AccessRequestRow.token_expires_at > now,
                ),
            )
            .values(status=AccessStatus.QUEUED, queued_at=now)
            .returning(AccessRequestRow.email)
        )
        already_verified = select(AccessRequestRow.email).where(
            AccessRequestRow.token == token,
            AccessRequestRow.status.in_(
                [AccessStatus.QUEUED, AccessStatus.ACTIVATING, AccessStatus.ACTIVE]
            ),
        )

        async with self._sessions.begin() as session:
            email = await session.scalar(enqueue)
            if email is None:
                return await session.scalar(already_verified)
            await session.execute(select(func.pg_notify(QUEUE_CHANNEL, "")))

        logger.debug(f"Queued user: {email}")
        return email

    async def get(self, email: str) -> AccessRequestRow | None:
        """Get the request for an email, or None if there is none."""
        async with self._sessions() as session:
            return await session.scalar(
                select(AccessRequestRow).where(AccessRequestRow.email == email.lower())
            )

    async def position(self, row: AccessRequestRow) -> int:
        """Return the 1-based place in line of a queued or activating request."""
        is_activating = AccessRequestRow.status == AccessStatus.ACTIVATING
        joined_earlier = tuple_(
            AccessRequestRow.queued_at, AccessRequestRow.id
        ) < tuple_(row.queued_at, row.id)
        if row.status == AccessStatus.ACTIVATING:
            is_ahead = and_(is_activating, joined_earlier)
        else:
            is_ahead = or_(
                is_activating,
                and_(AccessRequestRow.status == AccessStatus.QUEUED, joined_earlier),
            )

        async with self._sessions() as session:
            ahead = await session.execute(
                select(func.count())
                .select_from(AccessRequestRow)
                .where(is_ahead, AccessRequestRow.id != row.id)
            )
        return 1 + ahead.scalar_one()

    async def snapshot(self, *, now: datetime) -> QueueSnapshot:
        """Read the active users, the length of the line and the recent additions."""
        async with self._sessions() as session:
            await session.connection(
                execution_options={"isolation_level": "REPEATABLE READ"}
            )
            active_since = await session.scalars(
                select(AccessRequestRow.activated_at).where(
                    AccessRequestRow.status == AccessStatus.ACTIVE
                )
            )
            waiting = await session.execute(
                select(func.count())
                .select_from(AccessRequestRow)
                .where(
                    AccessRequestRow.status.in_(
                        [AccessStatus.QUEUED, AccessStatus.ACTIVATING]
                    )
                )
            )
            recent_additions = await session.scalars(
                select(UserAdditionRow.added_at)
                .where(UserAdditionRow.added_at > now - _ADDITION_WINDOW)
                .order_by(UserAdditionRow.added_at)
            )
            return QueueSnapshot(
                active_since=[since for since in active_since if since is not None],
                waiting=waiting.scalar_one(),
                recent_additions=list(recent_additions),
            )
