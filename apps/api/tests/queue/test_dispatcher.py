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
from src.services.queue.dispatcher import EmailDispatcher, ResendEmailSender
from tests.queue.helpers import (
    NOW,
    RecordingSender,
    build_spotify_user,
    get_email_jobs,
    request_access,
    update_request,
)

LINK_TTL = timedelta(minutes=15)
EMAIL_CONFIG = EmailConfig()


class DispatcherEnv:
    def __init__(self, repo, db_sessionmaker):
        self.repo = repo
        self.db_sessionmaker = db_sessionmaker
        self.now = NOW
        self.sender = RecordingSender()
        self.dispatcher = EmailDispatcher(
            db_sessionmaker,
            self.sender,
            EMAIL_CONFIG,
            link_ttl=LINK_TTL,
            now_factory=lambda: self.now,
        )
        self._tokens_given = 0

    def advance_time(self, delta: timedelta) -> None:
        self.now += delta

    async def request_access(self, email: str) -> bool:
        self._tokens_given += 1
        return await request_access(
            self.repo, email, f"token-{self._tokens_given}", now=self.now
        )

    async def onboard(self, email: str) -> None:
        await self.request_access(email)
        await self.dispatcher.send_due()
        await update_request(self.db_sessionmaker, email, status=AccessStatus.QUEUED)
        await self.repo.activate(
            build_spotify_user(email, self.now),
            from_status=AccessStatus.QUEUED,
            send_onboarded_email=True,
            now=self.now,
        )

    async def get_request(self, email: str) -> AccessRequestRow:
        request = await self.repo.get_by_email(email)
        assert request is not None
        return request

    async def get_email_jobs(self) -> list[EmailJobRow]:
        return await get_email_jobs(self.db_sessionmaker)


async def reset_database(env: DispatcherEnv) -> None:
    async with env.db_sessionmaker.begin() as db_session:
        await db_session.execute(
            text("TRUNCATE access_requests, email_jobs RESTART IDENTITY CASCADE")
        )


@pytest.fixture
def env(repo, db_sessionmaker):
    return DispatcherEnv(repo, db_sessionmaker)


async def test_sending_starts_the_link_timer(env):
    await env.request_access("a@x.com")
    env.advance_time(timedelta(minutes=5))

    async def take_ten_seconds():
        env.advance_time(timedelta(seconds=10))

    env.sender.during_send = take_ten_seconds

    assert await env.dispatcher.send_due() == EMAIL_CONFIG.poll_interval
    assert (await env.get_request("a@x.com")).token_expires_at == env.now + LINK_TTL


async def test_emails_use_the_template_of_their_kind(env):
    await env.onboard("a@x.com")
    await env.dispatcher.send_due()
    verification, onboarded = env.sender.attempts

    assert verification.template_id == "email-verification"
    assert verification.variables == {
        "email": "a@x.com",
        "verification_url": "token-1",
    }
    assert onboarded.template_id == "onboarded-email"
    assert onboarded.variables == {"email": "a@x.com"}


async def test_failed_send_is_retried_with_the_same_key(env):
    await env.request_access("a@x.com")
    env.sender.error = RuntimeError("resend down")
    await env.dispatcher.send_due()
    env.sender.error = None
    env.advance_time(timedelta(minutes=1))
    await env.dispatcher.send_due()
    first, second = env.sender.attempts

    assert first == second

    await env.dispatcher.send_due()

    assert len(env.sender.attempts) == 2


async def test_key_differs_when_a_job_id_is_reused(env):
    await reset_database(env)
    await env.request_access("a@x.com")
    await env.dispatcher.send_due()
    await reset_database(env)
    env.advance_time(timedelta(seconds=1))
    await env.request_access("a@x.com")
    await env.dispatcher.send_due()
    first, second = env.sender.attempts
    timestamp = int(NOW.timestamp())

    assert first.idempotency_key == f"access-email-1-{timestamp}"
    assert second.idempotency_key == f"access-email-1-{timestamp + 1}"


async def test_retries_back_off_up_to_an_hour(env):
    await env.onboard("a@x.com")
    env.sender.error = RuntimeError("resend down")
    delays = []

    for _ in range(9):
        await env.dispatcher.send_due()
        next_attempt_at = (await env.get_email_jobs())[-1].next_attempt_at
        delays.append((next_attempt_at - env.now).total_seconds())
        env.now = next_attempt_at

    assert delays == [30, 60, 120, 240, 480, 960, 1920, 3600, 3600]


async def test_slow_send_counts_as_a_failed_attempt(env):
    dispatcher = EmailDispatcher(
        env.db_sessionmaker,
        env.sender,
        EmailConfig(send_timeout=0.01),
        link_ttl=LINK_TTL,
        now_factory=lambda: env.now,
    )
    await env.request_access("a@x.com")
    env.sender.during_send = asyncio.Event().wait
    await dispatcher.send_due()
    [job] = await env.get_email_jobs()

    assert (job.status, job.attempts) == (EmailJobStatus.PENDING, 1)


async def test_undeliverable_verification_allows_a_new_request(env):
    await env.request_access("a@x.com")
    env.sender.error = RuntimeError("bounced")
    env.advance_time(timedelta(minutes=15))
    await env.dispatcher.send_due()

    assert (await env.get_request("a@x.com")).status is AccessStatus.FAILED
    assert await env.request_access("a@x.com") is True


async def test_onboarded_email_is_retried_for_twenty_hours(env):
    await env.onboard("a@x.com")
    env.sender.error = RuntimeError("resend down")
    env.advance_time(timedelta(minutes=15))
    await env.dispatcher.send_due()

    assert (await env.get_email_jobs())[-1].status is EmailJobStatus.PENDING

    env.advance_time(timedelta(hours=20) - timedelta(minutes=15))
    await env.dispatcher.send_due()

    assert (await env.get_email_jobs())[-1].status is EmailJobStatus.FAILED
    assert (await env.get_request("a@x.com")).status is AccessStatus.ACTIVE


async def test_sent_verification_leaves_a_verified_request_alone(env):
    await env.request_access("a@x.com")
    await env.repo.queue_by_token("token-1", now=env.now)
    await env.dispatcher.send_due()
    request = await env.get_request("a@x.com")

    assert (request.status, request.token_expires_at) == (AccessStatus.QUEUED, None)


async def test_crash_while_sending_leaves_the_job_due(env):
    await env.request_access("a@x.com")
    env.sender.error = asyncio.CancelledError()

    with pytest.raises(asyncio.CancelledError):
        await env.dispatcher.send_due()

    env.sender.error = None
    await env.dispatcher.send_due()

    assert (await env.get_email_jobs())[0].status is EmailJobStatus.SENT


async def test_one_bad_job_does_not_stop_others(env):
    await env.request_access("bad@x.com")
    await env.request_access("good@x.com")
    env.sender.undeliverable_emails = {"bad@x.com"}
    await env.dispatcher.send_due()

    assert [email.to for email in env.sender.delivered] == ["good@x.com"]


async def test_job_being_sent_is_skipped_by_another_run(env):
    await env.request_access("a@x.com")

    async def run_again():
        env.sender.during_send = None
        async with asyncio.timeout(5):
            await env.dispatcher.send_due()

    env.sender.during_send = run_again
    await env.dispatcher.send_due()

    assert len(env.sender.attempts) == 1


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
