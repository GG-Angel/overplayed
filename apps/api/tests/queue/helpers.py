import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.database.schemas import AccessRequestRow, EmailJobRow
from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
    SpotifyUnavailableError,
)
from src.services.queue.requests import AccessRequestRepository
from src.services.queue.spotify.models import SpotifyUser

NOW = datetime(2026, 1, 1, 12, tzinfo=UTC)


async def request_access(
    repo: AccessRequestRepository, email: str, token: str, now: datetime = NOW
) -> bool:
    return await repo.request_access(
        email,
        token=token,
        email_variables={"email": email, "verification_url": token},
        now=now,
    )


async def queue_user(repo: AccessRequestRepository, email: str, at: datetime) -> None:
    await request_access(repo, email, email, now=at)
    await repo.queue_by_token(email, now=at)


def build_spotify_user(email: str, created_at: datetime = NOW) -> SpotifyUser:
    return SpotifyUser(
        id=email,
        name=email,
        email=email,
        client_id="client-id",
        created_at=created_at,
    )


async def update_request(
    db_sessionmaker: async_sessionmaker[AsyncSession], email: str, **values: Any
) -> None:
    async with db_sessionmaker.begin() as db_session:
        await db_session.execute(
            update(AccessRequestRow)
            .where(AccessRequestRow.email == email)
            .values(**values)
        )


async def get_email_jobs(
    db_sessionmaker: async_sessionmaker[AsyncSession],
) -> list[EmailJobRow]:
    async with db_sessionmaker() as db_session:
        return list(
            await db_session.scalars(select(EmailJobRow).order_by(EmailJobRow.id))
        )


@asynccontextmanager
async def collect_notifications(
    db_sessionmaker: async_sessionmaker[AsyncSession], *channels: str
) -> AsyncIterator[asyncio.Queue[str]]:
    """Collect the channel name of every notification Postgres sends."""
    notified_channels: asyncio.Queue[str] = asyncio.Queue()

    def record_channel(_connection, _pid, channel, _payload):
        notified_channels.put_nowait(channel)

    async with db_sessionmaker.kw["bind"].connect() as connection:
        asyncpg_connection = (await connection.get_raw_connection()).driver_connection
        for channel in channels:
            await asyncpg_connection.add_listener(channel, record_channel)

        yield notified_channels


@dataclass(frozen=True)
class SentEmail:
    to: str
    template_id: str
    variables: dict[str, str]
    idempotency_key: str


class RecordingSender:
    """Email sender that records every attempt and fails when told to."""

    def __init__(self):
        self.attempts: list[SentEmail] = []
        self.delivered: list[SentEmail] = []
        self.error: BaseException | None = None
        self.undeliverable_emails: set[str] = set()
        self.during_send: Callable[[], Awaitable[None]] | None = None

    async def send_async(
        self,
        *,
        to: str,
        template_id: str,
        variables: dict[str, str],
        idempotency_key: str,
    ) -> None:
        email = SentEmail(to, template_id, variables, idempotency_key)
        self.attempts.append(email)

        if self.during_send is not None:
            await self.during_send()

        if self.error is not None:
            raise self.error
        if to in self.undeliverable_emails:
            raise RuntimeError(f"Cannot deliver to {to}")

        self.delivered.append(email)


class FakeSpotify:
    """Spotify's user management, keyed by email."""

    def __init__(self, *, user_limit: int = 5, now: datetime = NOW):
        self.users: dict[str, SpotifyUser] = {}
        self.user_limit = user_limit
        self.now = now
        self.list_error: Exception | None = None
        self.add_errors: dict[str, BaseException] = {}
        self.remove_errors: dict[str, BaseException] = {}
        self.adds_before_error = False
        self._ids_given = 0

    async def list_users(self) -> list[SpotifyUser]:
        if self.list_error is not None:
            raise self.list_error

        return list(self.users.values())

    async def add_user(self, email: str) -> SpotifyUser:
        error = self.add_errors.get(email)
        if error is not None and not self.adds_before_error:
            raise error
        if email in self.users:
            raise SpotifyOutcomeUnknownError(f"{email} already exists.")
        if len(self.users) >= self.user_limit:
            raise SpotifyUnavailableError("No room for another user.")

        user = self.add_existing(email, created_at=self.now)
        if error is not None:
            raise error

        return user.model_copy(
            update={"id": "", "created_at": self.now - timedelta(milliseconds=15)}
        )

    async def remove_user(self, user_id: str) -> None:
        assert user_id, "Users can only be removed by the id from the list."
        for email, user in list(self.users.items()):
            if user.id == user_id:
                if email in self.remove_errors:
                    raise self.remove_errors[email]
                del self.users[email]

    def add_existing(self, email: str, *, created_at: datetime) -> SpotifyUser:
        self._ids_given += 1
        user = build_spotify_user(email, created_at).model_copy(
            update={"id": f"id-{self._ids_given}"}
        )
        self.users[email] = user
        return user
