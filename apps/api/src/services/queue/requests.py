from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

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
from src.services.queue.spotify.models import SpotifyUser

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
            await self._save_email_job(
                session, request_id, EmailKind.VERIFICATION, variables, now=now
            )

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

    async def get_tracked(self, emails: Collection[str]) -> list[AccessRequestRow]:
        """Get the requests for these emails and every request that holds a slot."""
        async with self._sessions() as session:
            rows = await session.scalars(
                select(AccessRequestRow).where(
                    or_(
                        AccessRequestRow.email.in_([email.lower() for email in emails]),
                        AccessRequestRow.status.in_(
                            [AccessStatus.ACTIVATING, AccessStatus.ACTIVE]
                        ),
                    )
                )
            )
            return list(rows)

    async def claim_next(
        self,
        *,
        listed: Collection[str],
        user_limit: int,
        daily_add_limit: int,
        now: datetime,
    ) -> AccessRequestRow | None:
        """Reserve a slot for the next unlisted user in line, if both limits allow."""
        async with self._sessions.begin() as session:
            occupied = await self._count_occupied_slots(session, listed)
            additions = await self._count_recent_additions(session, now=now)
            if occupied >= user_limit or additions >= daily_add_limit:
                return None

            next_in_line = (
                select(AccessRequestRow.id)
                .where(
                    AccessRequestRow.status == AccessStatus.QUEUED,
                    AccessRequestRow.email.not_in([email.lower() for email in listed]),
                    or_(
                        AccessRequestRow.next_attempt_at.is_(None),
                        AccessRequestRow.next_attempt_at <= now,
                    ),
                )
                .order_by(AccessRequestRow.queued_at, AccessRequestRow.id)
                .limit(1)
                .with_for_update()
                .scalar_subquery()
            )
            row = await session.scalar(
                update(AccessRequestRow)
                .where(
                    AccessRequestRow.id == next_in_line,
                    AccessRequestRow.status == AccessStatus.QUEUED,
                )
                .values(status=AccessStatus.ACTIVATING)
                .returning(AccessRequestRow)
            )

        if row is not None:
            logger.debug(f"Reserved a slot for access request {row.id}")
        return row

    async def activate(
        self,
        user: SpotifyUser,
        *,
        from_status: AccessStatus,
        notify: bool,
        now: datetime,
    ) -> bool:
        """Record that a user is on Spotify, if their request has the given status."""
        activation = (
            update(AccessRequestRow)
            .where(
                AccessRequestRow.email == user.email,
                AccessRequestRow.status == from_status,
            )
            .values(status=AccessStatus.ACTIVE, activated_at=user.created_at)
            .returning(AccessRequestRow.id)
        )

        async with self._sessions.begin() as session:
            request_id = await session.scalar(activation)
            if request_id is None:
                return False
            session.add(UserAdditionRow(email=user.email, added_at=user.created_at))
            if notify:
                await self._save_email_job(
                    session,
                    request_id,
                    EmailKind.ONBOARDED,
                    {"email": user.email},
                    now=now,
                )

        logger.debug(f"Activated access request {request_id}")
        return True

    async def adopt(self, user: SpotifyUser) -> bool:
        """Start tracking a user who is on Spotify without having made a request."""
        adoption = (
            insert(AccessRequestRow)
            .values(
                email=user.email,
                status=AccessStatus.ACTIVE,
                requested_at=user.created_at,
                activated_at=user.created_at,
            )
            .on_conflict_do_nothing(index_elements=[AccessRequestRow.email])
            .returning(AccessRequestRow.id)
        )

        async with self._sessions.begin() as session:
            request_id = await session.scalar(adoption)
            if request_id is None:
                return False
            session.add(UserAdditionRow(email=user.email, added_at=user.created_at))

        logger.debug(f"Adopted access request {request_id}")
        return True

    async def requeue(
        self, email: str, *, next_attempt_at: datetime | None = None
    ) -> bool:
        """Give up a reserved slot and return the user to their place in line."""
        return await self._change_status(
            email,
            from_status=AccessStatus.ACTIVATING,
            status=AccessStatus.QUEUED,
            next_attempt_at=next_attempt_at,
        )

    async def expire(self, email: str) -> bool:
        """End an active user's access."""
        return await self._change_status(
            email, from_status=AccessStatus.ACTIVE, status=AccessStatus.EXPIRED
        )

    async def _change_status(
        self, email: str, *, from_status: AccessStatus, **values: Any
    ) -> bool:
        change = (
            update(AccessRequestRow)
            .where(
                AccessRequestRow.email == email.lower(),
                AccessRequestRow.status == from_status,
            )
            .values(**values)
            .returning(AccessRequestRow.id)
        )

        async with self._sessions.begin() as session:
            request_id = await session.scalar(change)

        if request_id is None:
            return False
        logger.debug(f"Moved access request {request_id} to {values['status']}")
        return True

    async def _count_occupied_slots(
        self, session: AsyncSession, listed: Collection[str]
    ) -> int:
        unlisted = await session.execute(
            select(func.count())
            .select_from(AccessRequestRow)
            .where(
                AccessRequestRow.status.in_(
                    [AccessStatus.ACTIVATING, AccessStatus.ACTIVE]
                ),
                AccessRequestRow.email.not_in([email.lower() for email in listed]),
            )
        )
        return len(listed) + unlisted.scalar_one()

    async def _count_recent_additions(
        self, session: AsyncSession, *, now: datetime
    ) -> int:
        added = await session.execute(
            select(func.count())
            .select_from(UserAdditionRow)
            .where(UserAdditionRow.added_at > now - _ADDITION_WINDOW)
        )
        reserved = await session.execute(
            select(func.count())
            .select_from(AccessRequestRow)
            .where(AccessRequestRow.status == AccessStatus.ACTIVATING)
        )
        return added.scalar_one() + reserved.scalar_one()

    async def _save_email_job(
        self,
        session: AsyncSession,
        request_id: int,
        kind: EmailKind,
        variables: dict[str, str],
        *,
        now: datetime,
    ) -> None:
        session.add(
            EmailJobRow(
                access_request_id=request_id,
                kind=kind,
                variables=variables,
                status=EmailJobStatus.PENDING,
                next_attempt_at=now,
                created_at=now,
            )
        )
        await session.execute(select(func.pg_notify(EMAIL_CHANNEL, "")))
