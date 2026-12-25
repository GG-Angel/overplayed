from datetime import timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from limits.aio.storage import MemoryStorage

from src.core.limiter import RateLimiter
from src.server import build_app
from src.services.queue.dependencies import get_queue_service, get_turnstile_verifier
from src.services.queue.models import (
    ActiveUserStatus,
    ConfirmationFailedStatus,
    EndedUserStatus,
    PendingUserStatus,
    QueuedUserStatus,
)
from src.state import get_app_config, get_rate_limiter
from tests.queue.helpers import NOW

EMAIL = "a@x.com"
LATER = NOW + timedelta(hours=1)


class FakeQueueService:
    def __init__(self):
        self.user_status = None
        self.verification_error = None

    async def get_user_status(self, email):
        return self.user_status

    async def request_access(self, email):
        pass

    async def verify_access(self, token):
        if self.verification_error:
            raise self.verification_error
        return EMAIL


class PassingTurnstileVerifier:
    async def validate_request(self, request, form):
        pass


@pytest.fixture
def queue_service():
    return FakeQueueService()


@pytest.fixture
def client(queue_service):
    rate_limiter = RateLimiter(MemoryStorage(), enabled=True)

    app = build_app()
    app.dependency_overrides = {
        get_queue_service: lambda: queue_service,
        get_turnstile_verifier: PassingTurnstileVerifier,
        get_app_config: lambda: SimpleNamespace(frontend_url="http://web"),
        get_rate_limiter: lambda: rate_limiter,
    }

    with TestClient(app, follow_redirects=False) as client:
        yield client


@pytest.mark.parametrize(
    ("user_status", "expected_body"),
    [
        (PendingUserStatus(), {"status": "confirmation_pending"}),
        (ConfirmationFailedStatus(), {"status": "confirmation_failed"}),
        (EndedUserStatus(), {"status": "access_ended"}),
        (
            QueuedUserStatus(position=1, start_time=None),
            {
                "status": "in_queue",
                "position_in_queue": 1,
                "estimated_start_time": None,
            },
        ),
        (
            ActiveUserStatus(end_time=LATER),
            {
                "status": "active",
                "estimated_end_time": LATER.isoformat().replace("+00:00", "Z"),
            },
        ),
    ],
)
def test_status_response(client, queue_service, user_status, expected_body):
    queue_service.user_status = user_status
    response = client.get(f"/api/queue/users/{EMAIL}")
    assert response.json() == {"email": EMAIL, **expected_body}


def test_status_of_an_unknown_email_is_not_found(client):
    assert client.get(f"/api/queue/users/{EMAIL}").status_code == 404


def test_requesting_access_too_often_explains_the_limit(client):
    form = {"email": EMAIL, "cf-turnstile-response": "token"}
    responses = [client.post("/api/queue/requests", json=form) for _ in range(6)]

    assert [response.status_code for response in responses] == [204] * 5 + [429]
    assert responses[-1].json()["detail"] == (
        "You've sent too many requests. Please try again in an hour."
    )


def test_verifying_too_often_redirects_to_the_access_page(client):
    responses = [client.get("/api/queue/verifications/token") for _ in range(6)]
    locations = [response.headers["location"] for response in responses]

    assert locations == ["http://web/access?email=a%40x.com"] * 5 + [
        "http://web/access?error=rate_limited"
    ]


def test_unexpected_verification_errors_redirect_to_the_access_page(
    client, queue_service
):
    queue_service.verification_error = ConnectionError("Postgres is down")

    response = client.get("/api/queue/verifications/token")

    assert response.headers["location"] == (
        "http://web/access?error=verification_failed"
    )
