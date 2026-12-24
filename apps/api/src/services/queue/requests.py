from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from loguru import logger
from sqlalchemy import ColumnElement, and_, func, or_, select, tuple_, update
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

ADDITION_WINDOW = timedelta(hours=24)

IN_LINE_STATUSES = (AccessStatus.QUEUED, AccessStatus.ACTIVATING)
_SLOT_HOLDING_STATUSES = (AccessStatus.ACTIVATING, AccessStatus.ACTIVE)
_VERIFIED_STATUSES = (
    AccessStatus.QUEUED,
    AccessStatus.ACTIVATING,
    AccessStatus.ACTIVE,
)
_FINISHED_STATUSES = (AccessStatus.EXPIRED, AccessStatus.FAILED)


@dataclass(frozen=True)
class QueueSnapshot:
    """The queue as of one instant."""

    active_since: list[datetime]
    num_in_line: int
    recent_addition_times: list[datetime]


class AccessRequestRepository:
    """Repository for access requests stored in Postgres."""

    def __init__(self, db_sessionmaker: async_sessionmaker[AsyncSession]):
        self._db_sessionmaker = db_sessionmaker

    async def request_access(
        self,
        email: str,
        *,
        token: str,
        email_variables: dict[str, str],
        now: datetime,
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
        replaced_columns = {
            column.name: new_request.excluded[column.name]
            for column in AccessRequestRow.__table__.columns
            if column.name not in ("id", "email")
        }
        is_finished = AccessRequestRow.status.in_(_FINISHED_STATUSES)
        has_expired_link = and_(
            AccessRequestRow.status == AccessStatus.PENDING,
            AccessRequestRow.token_expires_at <= now,
        )
        start_or_restart = new_request.on_conflict_do_update(
            index_elements=[AccessRequestRow.email],
            set_=replaced_columns,
            where=or_(is_finished, has_expired_link),
        ).returning(AccessRequestRow.id)

        async with self._db_sessionmaker.begin() as db_session:
            request_id = await db_session.scalar(start_or_restart)
            if request_id is None:
                return False

            await self._save_email_job(
                db_session, request_id, EmailKind.VERIFICATION, email_variables, now=now
            )

        logger.debug(f"Saved access request {request_id}")
        return True

    async def queue_by_token(self, token: str, *, now: datetime) -> str | None:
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
        already_verified_email = select(AccessRequestRow.email).where(
            AccessRequestRow.token == token,
            AccessRequestRow.status.in_(_VERIFIED_STATUSES),
        )

        async with self._db_sessionmaker.begin() as db_session:
            email = await db_session.scalar(enqueue)
            if email is None:
                return await db_session.scalar(already_verified_email)

            await self._notify(db_session, QUEUE_CHANNEL)

        logger.debug(f"Queued user: {email}")
        return email

    async def get_by_email(self, email: str) -> AccessRequestRow | None:
        """Get the request for an email, or None if there is none."""
        async with self._db_sessionmaker() as db_session:
            return await db_session.scalar(
                select(AccessRequestRow).where(AccessRequestRow.email == email.lower())
            )

    async def get_position_in_line(self, request: AccessRequestRow) -> int:
        """Return the 1-based place in line of a queued or activating request."""
        joined_earlier = tuple_(
            AccessRequestRow.queued_at, AccessRequestRow.id
        ) < tuple_(request.queued_at, request.id)

        async with self._db_sessionmaker() as db_session:
            num_ahead = await self._count(
                db_session,
                AccessRequestRow,
                AccessRequestRow.status.in_(IN_LINE_STATUSES),
                joined_earlier,
            )

        return num_ahead + 1

    async def get_snapshot(self, *, now: datetime) -> QueueSnapshot:
        """Read the active users, the length of the line and the recent additions."""
        async with self._db_sessionmaker() as db_session:
            await db_session.connection(
                execution_options={"isolation_level": "REPEATABLE READ"}
            )

            active_since = await db_session.scalars(
                select(AccessRequestRow.activated_at).where(
                    AccessRequestRow.status == AccessStatus.ACTIVE
                )
            )
            num_in_line = await self._count(
                db_session,
                AccessRequestRow,
                AccessRequestRow.status.in_(IN_LINE_STATUSES),
            )
            recent_addition_times = await db_session.scalars(
                select(UserAdditionRow.added_at)
                .where(UserAdditionRow.added_at > now - ADDITION_WINDOW)
                .order_by(UserAdditionRow.added_at)
            )

            return QueueSnapshot(
                active_since=[since for since in active_since if since is not None],
                num_in_line=num_in_line,
                recent_addition_times=list(recent_addition_times),
            )

    async def get_by_emails_or_holding_slot(
        self, emails: Collection[str]
    ) -> list[AccessRequestRow]:
        """Get the requests for these emails and every request that holds a slot."""
        async with self._db_sessionmaker() as db_session:
            requests = await db_session.scalars(
                select(AccessRequestRow).where(
                    or_(
                        AccessRequestRow.email.in_(_lowercase(emails)),
                        AccessRequestRow.status.in_(_SLOT_HOLDING_STATUSES),
                    )
                )
            )
            return list(requests)

    async def claim_next(
        self,
        *,
        emails_on_spotify: Collection[str],
        user_limit: int,
        daily_add_limit: int,
        now: datetime,
    ) -> AccessRequestRow | None:
        """Reserve a slot for the next user in line, if both limits allow.

        Users who are already on Spotify are passed over.
        """
        next_in_line = (
            select(AccessRequestRow.id)
            .where(
                AccessRequestRow.status == AccessStatus.QUEUED,
                AccessRequestRow.email.not_in(_lowercase(emails_on_spotify)),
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
        reserve_slot = (
            update(AccessRequestRow)
            .where(
                AccessRequestRow.id == next_in_line,
                AccessRequestRow.status == AccessStatus.QUEUED,
            )
            .values(status=AccessStatus.ACTIVATING)
            .returning(AccessRequestRow)
        )

        async with self._db_sessionmaker.begin() as db_session:
            num_occupied_slots = await self._count_occupied_slots(
                db_session, emails_on_spotify
            )
            num_recent_additions = await self._count_recent_additions(
                db_session, now=now
            )
            if (
                num_occupied_slots >= user_limit
                or num_recent_additions >= daily_add_limit
            ):
                return None

            request = await db_session.scalar(reserve_slot)

        if request is not None:
            logger.debug(f"Reserved a slot for access request {request.id}")
        return request

    async def activate(
        self,
        user: SpotifyUser,
        *,
        from_status: AccessStatus,
        send_onboarded_email: bool,
        now: datetime,
    ) -> None:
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

        async with self._db_sessionmaker.begin() as db_session:
            request_id = await db_session.scalar(activation)
            if request_id is None:
                return

            db_session.add(UserAdditionRow(email=user.email, added_at=user.created_at))

            if send_onboarded_email:
                await self._save_email_job(
                    db_session,
                    request_id,
                    EmailKind.ONBOARDED,
                    {"email": user.email},
                    now=now,
                )

        logger.debug(f"Activated access request {request_id}")

    async def adopt(self, user: SpotifyUser) -> None:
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

        async with self._db_sessionmaker.begin() as db_session:
            request_id = await db_session.scalar(adoption)
            if request_id is None:
                return

            db_session.add(UserAdditionRow(email=user.email, added_at=user.created_at))

        logger.debug(f"Adopted access request {request_id}")

    async def requeue(
        self, email: str, *, next_attempt_at: datetime | None = None
    ) -> None:
        """Give up a reserved slot and return the user to their place in line."""
        await self._change_status(
            email,
            from_status=AccessStatus.ACTIVATING,
            status=AccessStatus.QUEUED,
            next_attempt_at=next_attempt_at,
        )

    async def expire(self, email: str) -> None:
        """End an active user's access."""
        await self._change_status(
            email, from_status=AccessStatus.ACTIVE, status=AccessStatus.EXPIRED
        )

    async def _change_status(
        self, email: str, *, from_status: AccessStatus, **values: Any
    ) -> None:
        change = (
            update(AccessRequestRow)
            .where(
                AccessRequestRow.email == email.lower(),
                AccessRequestRow.status == from_status,
            )
            .values(**values)
            .returning(AccessRequestRow.id)
        )

        async with self._db_sessionmaker.begin() as db_session:
            request_id = await db_session.scalar(change)

        if request_id is not None:
            logger.debug(f"Moved access request {request_id} to {values['status']}")

    async def _count_occupied_slots(
        self, db_session: AsyncSession, emails_on_spotify: Collection[str]
    ) -> int:
        """Count everyone on Spotify, plus requests holding a slot without being there."""
        num_missing_from_spotify = await self._count(
            db_session,
            AccessRequestRow,
            AccessRequestRow.status.in_(_SLOT_HOLDING_STATUSES),
            AccessRequestRow.email.not_in(_lowercase(emails_on_spotify)),
        )
        return len(emails_on_spotify) + num_missing_from_spotify

    async def _count_recent_additions(
        self, db_session: AsyncSession, *, now: datetime
    ) -> int:
        """Count additions within the daily window, including ones being attempted."""
        num_added = await self._count(
            db_session,
            UserAdditionRow,
            UserAdditionRow.added_at > now - ADDITION_WINDOW,
        )
        num_being_added = await self._count(
            db_session,
            AccessRequestRow,
            AccessRequestRow.status == AccessStatus.ACTIVATING,
        )
        return num_added + num_being_added

    async def _count(
        self,
        db_session: AsyncSession,
        table: type[AccessRequestRow | UserAdditionRow],
        *conditions: ColumnElement[bool],
    ) -> int:
        result = await db_session.execute(
            select(func.count()).select_from(table).where(*conditions)
        )
        return result.scalar_one()

    async def _save_email_job(
        self,
        db_session: AsyncSession,
        request_id: int,
        kind: EmailKind,
        variables: dict[str, str],
        *,
        now: datetime,
    ) -> None:
        db_session.add(
            EmailJobRow(
                access_request_id=request_id,
                kind=kind,
                variables=variables,
                status=EmailJobStatus.PENDING,
                next_attempt_at=now,
                created_at=now,
            )
        )
        await self._notify(db_session, EMAIL_CHANNEL)

    async def _notify(self, db_session: AsyncSession, channel: str) -> None:
        await db_session.execute(select(func.pg_notify(channel, "")))


def _lowercase(emails: Collection[str]) -> list[str]:
    return [email.lower() for email in emails]
