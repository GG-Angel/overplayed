from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.database.schemas import AccessRequestRow, EmailJobRow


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
