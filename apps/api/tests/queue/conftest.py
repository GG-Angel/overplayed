import pytest

from src.services.queue.requests import AccessRequestRepository


@pytest.fixture
def repo(sessions):
    return AccessRequestRepository(sessions)
