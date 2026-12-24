from datetime import datetime, timedelta
from typing import Any

import pytest

from src.database.schemas import AccessRequestRow, AccessStatus
from src.services.queue.errors import InvalidTokenError, UnknownUserError
from src.services.queue.models import QueueUserStatus
from src.services.queue.requests import AccessRequestRepository
from src.services.queue.service import QueueService
from tests.queue.helpers import NOW, all_jobs, queue_user, set_row, spotify_user


class KnownUsers:
    """Spotify's signup check, for a fixed set of registered emails."""

    def __init__(self, *emails: str):
        self._emails = set(emails)

    async def user_exists(self, email: str) -> bool:
        return email in self._emails


class ServiceEnv:
    def __init__(self, repo: AccessRequestRepository, sessions):
        self.repo = repo
        self.sessions = sessions
        self.token = ""
        self._tokens_given = 0
        self.service = self.service_with()

    def service_with(
        self, *, user_limit: int = 5, daily_add_limit: int = 5
    ) -> QueueService:
        return QueueService(
            self.repo,
            KnownUsers("a@x.com", "b@x.com"),
            user_limit=user_limit,
            daily_add_limit=daily_add_limit,
            access_duration=timedelta(hours=24),
            verification_url_template="http://web/verify/{token}",
            token_factory=self._new_token,
            now_factory=lambda: NOW,
        )

    async def status(self, email: str) -> QueueUserStatus | None:
        return await self.service.get_user_status(email)

    async def row(self, email: str) -> AccessRequestRow | None:
        return await self.repo.get_by_email(email)

    async def set_row(self, email: str, **values: Any) -> None:
        await set_row(self.sessions, email, **values)

    async def activate(self, email: str, *, at: datetime) -> None:
        await self.repo.adopt(spotify_user(email, at))

    async def use_up_daily_limit(self, *, at: datetime) -> None:
        for number in range(5):
            email = f"former{number}@x.com"
            await self.activate(email, at=at)
            await self.repo.expire(email)

    def _new_token(self) -> str:
        self._tokens_given += 1
        self.token = f"token-{self._tokens_given}"
        return self.token


@pytest.fixture
def env(repo, sessions):
    return ServiceEnv(repo, sessions)


async def test_status_follows_the_user_through_the_queue(env):
    assert await env.service.get_user_status("a@x.com") is None
    await env.service.request_access("A@x.com")
    assert (await env.status("a@x.com")).status == "confirmation_pending"
    await env.service.verify_access(env.token)
    assert (await env.status("a@x.com")).position == 1
    await env.set_row("a@x.com", status=AccessStatus.ACTIVATING)
    assert (await env.status("a@x.com")).status == "in_queue"
    await env.set_row("a@x.com", status=AccessStatus.ACTIVE, activated_at=NOW)
    assert (await env.status("a@x.com")).end_time == NOW + timedelta(hours=24)


@pytest.mark.parametrize("status", [AccessStatus.EXPIRED, AccessStatus.FAILED])
async def test_finished_requests_report_no_status(env, status):
    await env.service.request_access("a@x.com")
    await env.set_row("a@x.com", status=status)
    assert await env.status("a@x.com") is None


async def test_status_is_none_after_the_link_expires(env):
    await env.service.request_access("a@x.com")
    await env.set_row("a@x.com", token_expires_at=NOW + timedelta(seconds=1))
    assert (await env.status("a@x.com")).status == "confirmation_pending"
    await env.set_row("a@x.com", token_expires_at=NOW)
    assert await env.status("a@x.com") is None


async def test_unknown_spotify_user_is_not_saved(env):
    with pytest.raises(UnknownUserError):
        await env.service.request_access("nobody@x.com")
    assert await env.row("nobody@x.com") is None


async def test_request_saves_an_email_with_the_verification_link(env):
    await env.service.request_access("A@x.com")
    [job] = await all_jobs(env.sessions)
    assert job.variables == {
        "email": "a@x.com",
        "verification_url": f"http://web/verify/{env.token}",
    }


async def test_repeated_request_succeeds_without_another_email(env):
    await env.service.request_access("a@x.com")
    await env.service.request_access("a@x.com")
    assert len(await all_jobs(env.sessions)) == 1


async def test_verifying_returns_the_email_or_rejects_the_token(env):
    await env.service.request_access("a@x.com")
    assert await env.service.verify_access(env.token) == "a@x.com"
    with pytest.raises(InvalidTokenError):
        await env.service.verify_access("unknown")


async def test_overview_estimates_the_next_opening(env):
    await env.activate("a@x.com", at=NOW - timedelta(hours=1))
    overview = await env.service_with(user_limit=1).get_queue_overview()
    assert (overview.filled_slots, overview.open_slots) == (1, 0)
    assert overview.next_available_time == NOW + timedelta(hours=23)


async def test_overview_counts_queued_users_against_the_openings(env):
    await env.activate("a@x.com", at=NOW - timedelta(hours=1))
    await queue_user(env.repo, "b@x.com", NOW)

    roomy = await env.service_with(user_limit=3).get_queue_overview()
    assert (roomy.filled_slots, roomy.open_slots, roomy.num_waiting) == (2, 1, 0)
    assert roomy.next_available_time is None

    full = await env.service_with(user_limit=1).get_queue_overview()
    assert (full.filled_slots, full.open_slots, full.num_waiting) == (1, 0, 1)
    assert full.next_available_time == NOW + timedelta(hours=47)


async def test_overview_has_no_open_slots_once_the_daily_limit_is_reached(env):
    await env.use_up_daily_limit(at=NOW - timedelta(hours=1))
    overview = await env.service.get_queue_overview()
    assert overview.open_slots == 0
    assert overview.next_available_time == NOW + timedelta(hours=23)


async def test_estimate_waits_for_the_daily_limit(env):
    await env.use_up_daily_limit(at=NOW - timedelta(hours=1))
    await queue_user(env.repo, "a@x.com", NOW)
    assert (await env.status("a@x.com")).start_time == NOW + timedelta(hours=23)


async def test_estimate_counts_the_users_ahead_as_additions(env):
    await queue_user(env.repo, "a@x.com", NOW - timedelta(minutes=2))
    await queue_user(env.repo, "b@x.com", NOW - timedelta(minutes=1))
    service = env.service_with(daily_add_limit=1)
    assert (await service.get_user_status("a@x.com")).start_time == NOW
    assert (await service.get_user_status("b@x.com")).start_time == NOW + timedelta(
        hours=24
    )


async def test_estimate_waits_for_every_user_over_the_limit_to_leave(env):
    await env.activate("a@x.com", at=NOW - timedelta(hours=3))
    await env.activate("b@x.com", at=NOW - timedelta(hours=1))
    overview = await env.service_with(user_limit=1).get_queue_overview()
    assert (overview.filled_slots, overview.open_slots) == (1, 0)
    assert overview.next_available_time == NOW + timedelta(hours=23)
