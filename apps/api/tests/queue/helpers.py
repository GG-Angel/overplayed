from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.database.schemas import AccessRequestRow, EmailJobRow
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
