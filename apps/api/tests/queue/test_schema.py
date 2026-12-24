from datetime import UTC, datetime

import pytest
from sqlalchemy.exc import IntegrityError

from src.database.schemas import AccessRequestRow, AccessStatus

NOW = datetime(2026, 1, 1, 12, tzinfo=UTC)


async def test_email_is_unique(sessions):
    async with sessions() as session:
        session.add_all(
            AccessRequestRow(
                email="a@example.com", status=AccessStatus.PENDING, requested_at=NOW
            )
            for _ in range(2)
        )
        with pytest.raises(IntegrityError):
            await session.commit()
