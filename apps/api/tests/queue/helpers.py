from collections.abc import Awaitable, Callable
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


async def request(
    repo: AccessRequestRepository, email: str, token: str, now: datetime = NOW
) -> bool:
    return await repo.request_access(
        email,
        token=token,
        variables={"email": email, "verification_url": token},
        now=now,
    )


async def queue_user(repo: AccessRequestRepository, email: str, at: datetime) -> None:
    await request(repo, email, email, now=at)
    await repo.verify(email, now=at)


def spotify_user(email: str, created_at: datetime = NOW) -> SpotifyUser:
    return SpotifyUser(
        id=email,
        name=email,
        email=email,
        client_id="client-id",
        created_at=created_at,
    )


async def set_row(
    sessions: async_sessionmaker[AsyncSession], email: str, **values: Any
) -> None:
    async with sessions.begin() as session:
        await session.execute(
            update(AccessRequestRow)
            .where(AccessRequestRow.email == email)
            .values(**values)
        )


async def all_jobs(sessions: async_sessionmaker[AsyncSession]) -> list[EmailJobRow]:
    async with sessions() as session:
        return list(await session.scalars(select(EmailJobRow).order_by(EmailJobRow.id)))


@dataclass(frozen=True)
class SentEmail:
    to: str
    template_id: str
    variables: dict[str, str]
    idempotency_key: str


class RecordingSender:
    """Email sender that records every attempt and fails when told to."""

    def __init__(self):
        self.calls: list[SentEmail] = []
        self.delivered: list[SentEmail] = []
        self.error: BaseException | None = None
        self.failing: set[str] = set()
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
        self.calls.append(email)
        if self.during_send is not None:
            await self.during_send()
        if self.error is not None:
            raise self.error
        if to in self.failing:
            raise RuntimeError(f"Cannot deliver to {to}")
        self.delivered.append(email)


class FakeSpotify:
    """Spotify's user management, keyed by email in the case it was added with."""

    def __init__(self, *, limit: int = 5, now: datetime = NOW):
        self.users: dict[str, SpotifyUser] = {}
        self.limit = limit
        self.now = now
        self.list_error: Exception | None = None
        self.errors: dict[str, BaseException] = {}
        self.removal_errors: dict[str, BaseException] = {}
        self.applies_before_error = False
        self._ids_given = 0

    async def list_users(self) -> list[SpotifyUser]:
        if self.list_error is not None:
            raise self.list_error
        return list(self.users.values())

    async def add_user(self, email: str) -> SpotifyUser:
        error = self.errors.get(email)
        if error is not None and not self.applies_before_error:
            raise error
        if email in self.users:
            raise SpotifyOutcomeUnknownError(f"{email} already exists.")
        if len(self.users) >= self.limit:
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
                if email in self.removal_errors:
                    raise self.removal_errors[email]
                del self.users[email]

    def add_existing(self, email: str, *, created_at: datetime) -> SpotifyUser:
        self._ids_given += 1
        user = spotify_user(email, created_at).model_copy(
            update={"id": f"id-{self._ids_given}"}
        )
        self.users[email] = user
        return user
