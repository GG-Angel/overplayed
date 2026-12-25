import pytest

from src.services.queue.requests import AccessRequestRepository


@pytest.fixture
def repo(db_sessionmaker):
    return AccessRequestRepository(db_sessionmaker)
