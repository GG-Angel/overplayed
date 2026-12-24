import asyncio
from datetime import timedelta

import pytest
import resend
from sqlalchemy import text

from src.core.config import EmailConfig
from src.database.schemas import (
    AccessRequestRow,
    AccessStatus,
    EmailJobRow,
    EmailJobStatus,
)
from src.services.queue.dispatcher import (
    EmailDispatcher,
    ResendEmailSender,
)
from tests.queue.helpers import (
    NOW,
    RecordingSender,
    all_jobs,
    request,
    set_row,
    spotify_user,
)

LINK_TTL = timedelta(minutes=15)
EMAIL_CONFIG = EmailConfig()


class Env:
    def __init__(self, repo, sessions):
        self.repo = repo
        self.sessions = sessions
        self.now = NOW
        self.sender = RecordingSender()
        self.dispatcher = EmailDispatcher(
            sessions,
            self.sender,
            EMAIL_CONFIG,
            link_ttl=LINK_TTL,
            now_factory=lambda: self.now,
        )
        self._tokens_given = 0

    def later(self, delta: timedelta) -> None:
        self.now += delta

    async def request(self, email: str) -> bool:
        self._tokens_given += 1
        return await request(
            self.repo, email, f"token-{self._tokens_given}", now=self.now
        )

    async def onboard(self, email: str) -> None:
        await self.request(email)
        await self.dispatcher.send_due()
        await set_row(self.sessions, email, status=AccessStatus.QUEUED)
        await self.repo.activate(
            spotify_user(email, self.now),
            from_status=AccessStatus.QUEUED,
            send_onboarded_email=True,
            now=self.now,
        )

    async def row(self, email: str) -> AccessRequestRow:
        row = await self.repo.get_by_email(email)
        assert row is not None
        return row

    async def jobs(self) -> list[EmailJobRow]:
        return await all_jobs(self.sessions)


async def reset_database(env: Env) -> None:
    async with env.sessions.begin() as session:
        await session.execute(
            text("TRUNCATE access_requests, email_jobs RESTART IDENTITY CASCADE")
        )


@pytest.fixture
def env(repo, sessions):
    return Env(repo, sessions)


async def test_sending_starts_the_link_timer(env):
    await env.request("a@x.com")
    env.later(timedelta(minutes=5))

    async def take_ten_seconds():
        env.later(timedelta(seconds=10))

    env.sender.during_send = take_ten_seconds
    assert await env.dispatcher.send_due() == EMAIL_CONFIG.poll_interval
    assert (await env.row("a@x.com")).token_expires_at == env.now + LINK_TTL


async def test_emails_use_the_template_of_their_kind(env):
    await env.onboard("a@x.com")
    await env.dispatcher.send_due()
    verification, onboarded = env.sender.calls
    assert verification.template_id == "email-verification"
    assert verification.variables == {
        "email": "a@x.com",
        "verification_url": "token-1",
    }
    assert onboarded.template_id == "onboarded-email"
    assert onboarded.variables == {"email": "a@x.com"}


async def test_failed_send_is_retried_with_the_same_key(env):
    await env.request("a@x.com")
    env.sender.error = RuntimeError("resend down")
    await env.dispatcher.send_due()
    env.sender.error = None
    env.later(timedelta(minutes=1))
    await env.dispatcher.send_due()
    first, second = env.sender.calls
    assert first == second
    await env.dispatcher.send_due()
    assert len(env.sender.calls) == 2


async def test_key_differs_when_a_job_id_is_reused(env):
    await reset_database(env)
    await env.request("a@x.com")
    await env.dispatcher.send_due()
    await reset_database(env)
    env.later(timedelta(seconds=1))
    await env.request("a@x.com")
    await env.dispatcher.send_due()
    first, second = env.sender.calls
    timestamp = int(NOW.timestamp())
    assert first.idempotency_key == f"access-email-1-{timestamp}"
    assert second.idempotency_key == f"access-email-1-{timestamp + 1}"


async def test_retries_back_off_up_to_an_hour(env):
    await env.onboard("a@x.com")
    env.sender.error = RuntimeError("resend down")
    delays = []
    for _ in range(9):
        await env.dispatcher.send_due()
        next_attempt_at = (await env.jobs())[-1].next_attempt_at
        delays.append((next_attempt_at - env.now).total_seconds())
        env.now = next_attempt_at
    assert delays == [30, 60, 120, 240, 480, 960, 1920, 3600, 3600]


async def test_slow_send_counts_as_a_failed_attempt(env):
    dispatcher = EmailDispatcher(
        env.sessions,
        env.sender,
        EmailConfig(send_timeout=0.01),
        link_ttl=LINK_TTL,
        now_factory=lambda: env.now,
    )
    await env.request("a@x.com")
    env.sender.during_send = asyncio.Event().wait
    await dispatcher.send_due()
    (job,) = await env.jobs()
    assert (job.status, job.attempts) == (EmailJobStatus.PENDING, 1)


async def test_undeliverable_verification_allows_a_new_request(env):
    await env.request("a@x.com")
    env.sender.error = RuntimeError("bounced")
    env.later(timedelta(minutes=15))
    await env.dispatcher.send_due()
    assert (await env.row("a@x.com")).status is AccessStatus.FAILED
    assert await env.request("a@x.com") is True


async def test_onboarded_email_is_retried_for_twenty_hours(env):
    await env.onboard("a@x.com")
    env.sender.error = RuntimeError("resend down")
    env.later(timedelta(minutes=15))
    await env.dispatcher.send_due()
    assert (await env.jobs())[-1].status is EmailJobStatus.PENDING
    env.later(timedelta(hours=20) - timedelta(minutes=15))
    await env.dispatcher.send_due()
    assert (await env.jobs())[-1].status is EmailJobStatus.FAILED
    assert (await env.row("a@x.com")).status is AccessStatus.ACTIVE


async def test_sent_verification_leaves_a_verified_request_alone(env):
    await env.request("a@x.com")
    await env.repo.queue_by_token("token-1", now=env.now)
    await env.dispatcher.send_due()
    row = await env.row("a@x.com")
    assert (row.status, row.token_expires_at) == (AccessStatus.QUEUED, None)


async def test_crash_while_sending_leaves_the_job_due(env):
    await env.request("a@x.com")
    env.sender.error = asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        await env.dispatcher.send_due()
    env.sender.error = None
    await env.dispatcher.send_due()
    assert (await env.jobs())[0].status is EmailJobStatus.SENT


async def test_one_bad_job_does_not_stop_others(env):
    await env.request("bad@x.com")
    await env.request("good@x.com")
    env.sender.failing = {"bad@x.com"}
    await env.dispatcher.send_due()
    assert [c.to for c in env.sender.delivered] == ["good@x.com"]


async def test_job_being_sent_is_skipped_by_another_run(env):
    await env.request("a@x.com")

    async def run_again():
        env.sender.during_send = None
        async with asyncio.timeout(5):
            await env.dispatcher.send_due()

    env.sender.during_send = run_again
    await env.dispatcher.send_due()
    assert len(env.sender.calls) == 1


async def test_resend_sender_passes_the_idempotency_key(monkeypatch):
    received = []

    async def send_async(params, options=None):
        received.append((params, options))

    monkeypatch.setattr(resend, "api_key", None)
    monkeypatch.setattr(resend.Emails, "send_async", send_async)

    await ResendEmailSender("key").send_async(
        to="a@x.com",
        template_id="onboarded-email",
        variables={"email": "a@x.com"},
        idempotency_key="access-email-1-2",
    )

    assert received == [
        (
            {
                "to": "a@x.com",
                "template": {
                    "id": "onboarded-email",
                    "variables": {"email": "a@x.com"},
                },
            },
            {"idempotency_key": "access-email-1-2"},
        )
    ]
