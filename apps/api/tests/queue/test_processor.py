import asyncio
from datetime import timedelta

import pytest

from src.database.schemas import AccessStatus, EmailKind
from src.services.queue.dispatcher import EmailDispatcher
from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
    SpotifyUnavailableError,
    SpotifyUnrecognizedError,
    SpotifyUserManagementError,
)
from src.services.queue.processor import RECHECK_DELAY, QueueProcessor
from src.services.queue.requests import AccessRequestRepository
from tests.queue.helpers import (
    NOW,
    FakeSpotify,
    RecordingSender,
    all_jobs,
    queue_user,
    request,
    set_row,
)

POLL_INTERVAL = 300.0


class ProcessorEnv:
    def __init__(self, repo: AccessRequestRepository, sessions):
        self.repo = repo
        self.sessions = sessions
        self.spotify = FakeSpotify()
        self.ended_sessions: list[str] = []
        self.fail_ending_sessions = False
        self.processor = self.new_processor()
        self._last_queued_at = NOW - timedelta(minutes=10)

    def new_processor(
        self, *, user_limit: int = 5, daily_add_limit: int = 5
    ) -> QueueProcessor:
        return QueueProcessor(
            self.repo,
            self.spotify,
            self,
            user_limit=user_limit,
            daily_add_limit=daily_add_limit,
            access_duration=timedelta(hours=24),
            poll_interval=POLL_INTERVAL,
            now_factory=lambda: self.spotify.now,
        )

    async def run_cycles(self, count: int) -> None:
        for _ in range(count):
            delay = await self.processor.run_cycle()
            self.spotify.now += timedelta(seconds=delay)

    async def end_all_sessions(self, email: str) -> None:
        if self.fail_ending_sessions:
            raise RuntimeError("redis down")
        self.ended_sessions.append(email)

    async def request(self, email: str) -> None:
        await request(self.repo, email, email)

    async def queue(self, *emails: str) -> None:
        for email in emails:
            self._last_queued_at += timedelta(seconds=1)
            await queue_user(self.repo, email, self._last_queued_at)

    async def status_of(self, email: str) -> AccessStatus:
        return (await self._get_row(email)).status

    async def position(self, email: str) -> int:
        return await self.repo.position(await self._get_row(email))

    async def onboarded_emails(self) -> list[str]:
        return [
            job.variables["email"]
            for job in await all_jobs(self.sessions)
            if job.kind is EmailKind.ONBOARDED
        ]

    async def _get_row(self, email: str):
        row = await self.repo.get(email)
        assert row is not None
        return row


@pytest.fixture
def env(repo, sessions):
    return ProcessorEnv(repo, sessions)


async def test_user_who_joins_during_a_cycle_gets_the_onboarded_email(env, monkeypatch):
    await env.queue("first@x.com")
    add_user = env.spotify.add_user

    async def add_user_while_another_joins(email):
        if email == "first@x.com":
            env.spotify.now += timedelta(seconds=5)
            await request(env.repo, "late@x.com", "late", now=env.spotify.now)
            env.spotify.now += timedelta(seconds=20)
            await env.repo.verify("late", now=env.spotify.now)
        return await add_user(email)

    monkeypatch.setattr(env.spotify, "add_user", add_user_while_another_joins)
    sender = RecordingSender()
    dispatcher = EmailDispatcher(
        env.sessions,
        sender,
        link_ttl=timedelta(minutes=15),
        now_factory=lambda: env.spotify.now,
    )

    await env.processor.run_cycle()
    await dispatcher.send_due()

    onboarded = [e.to for e in sender.delivered if e.template_id == "onboarded-email"]
    assert sorted(onboarded) == ["first@x.com", "late@x.com"]


@pytest.mark.parametrize("applied", [True, False])
async def test_crash_during_activation_recovers(env, applied):
    await env.queue("a@x.com")
    env.spotify.applies_before_error = applied
    env.spotify.errors["a@x.com"] = asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVATING

    env.spotify.errors.clear()
    await env.new_processor().run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert await env.onboarded_emails() == ["a@x.com"]


async def test_unknown_outcome_waits_for_a_new_list(env):
    await env.queue("a@x.com")
    env.spotify.errors["a@x.com"] = SpotifyOutcomeUnknownError()
    assert await env.processor.run_cycle() == RECHECK_DELAY
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVATING


async def test_unrecognized_error_does_not_block_the_line(env):
    await env.queue("bad@x.com", "good@x.com")
    env.spotify.errors["bad@x.com"] = SpotifyUnrecognizedError()
    await env.processor.run_cycle()
    await env.processor.run_cycle()
    assert await env.status_of("good@x.com") is AccessStatus.ACTIVE
    assert await env.status_of("bad@x.com") is AccessStatus.QUEUED


async def test_unrecognized_error_defers_the_user_for_two_polls(env):
    await env.queue("a@x.com")
    env.spotify.errors["a@x.com"] = SpotifyUnrecognizedError()
    assert await env.processor.run_cycle() == POLL_INTERVAL
    env.spotify.errors.clear()

    env.spotify.now = NOW + timedelta(seconds=2 * POLL_INTERVAL - 1)
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED
    env.spotify.now = NOW + timedelta(seconds=2 * POLL_INTERVAL)
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE


async def test_users_with_unrecognized_errors_do_not_block_the_line(env):
    bad_emails = ["bad1@x.com", "bad2@x.com", "bad3@x.com"]
    await env.queue(*bad_emails, "good@x.com")
    env.spotify.errors = {email: SpotifyUnrecognizedError() for email in bad_emails}
    assert await env.processor.run_cycle() == POLL_INTERVAL
    assert await env.status_of("good@x.com") is AccessStatus.ACTIVE
    assert [await env.position(email) for email in bad_emails] == [1, 2, 3]


async def test_filling_stops_after_as_many_unrecognized_errors_as_slots(env):
    await env.queue("bad1@x.com", "bad2@x.com", "good@x.com")
    env.spotify.errors = {
        email: SpotifyUnrecognizedError() for email in ["bad1@x.com", "bad2@x.com"]
    }
    env.processor = env.new_processor(user_limit=2)
    assert await env.processor.run_cycle() == POLL_INTERVAL
    assert await env.status_of("good@x.com") is AccessStatus.QUEUED
    await env.processor.run_cycle()
    assert await env.status_of("good@x.com") is AccessStatus.ACTIVE


async def test_user_with_repeated_unknown_outcomes_does_not_block_the_line(env):
    await env.queue("bad@x.com", "good@x.com")
    env.spotify.errors["bad@x.com"] = SpotifyOutcomeUnknownError()
    await env.run_cycles(3)
    assert await env.status_of("good@x.com") is AccessStatus.ACTIVE
    assert await env.status_of("bad@x.com") is AccessStatus.QUEUED
    assert await env.position("bad@x.com") == 1


@pytest.mark.parametrize("confirmed_by", ["response", "list"])
async def test_user_deferred_for_unknown_outcomes_recovers_and_is_forgotten(
    env, confirmed_by
):
    await env.queue("a@x.com")
    env.spotify.errors["a@x.com"] = SpotifyOutcomeUnknownError()
    await env.run_cycles(3)
    if confirmed_by == "response":
        env.spotify.errors.clear()
    else:
        env.spotify.applies_before_error = True
    await env.run_cycles(1)
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED
    await env.run_cycles(2)
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert await env.onboarded_emails() == ["a@x.com"]

    env.spotify.now += timedelta(hours=24)
    await env.run_cycles(1)
    assert await env.status_of("a@x.com") is AccessStatus.EXPIRED

    await queue_user(env.repo, "a@x.com", env.spotify.now)
    env.spotify.applies_before_error = False
    env.spotify.errors["a@x.com"] = SpotifyOutcomeUnknownError()
    await env.run_cycles(1)
    env.spotify.errors.clear()
    await env.run_cycles(1)
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE


@pytest.mark.parametrize(
    "error", [SpotifyUnavailableError(), SpotifyOutcomeUnknownError()]
)
async def test_failed_addition_stops_filling(env, error):
    await env.queue("a@x.com", "b@x.com")
    env.spotify.errors["a@x.com"] = error
    await env.processor.run_cycle()
    assert await env.status_of("b@x.com") is AccessStatus.QUEUED
    assert env.spotify.users == {}


async def test_long_outage_keeps_everyone_in_order(env):
    await env.queue("a@x.com", "b@x.com")
    env.spotify.errors = {e: SpotifyUnavailableError() for e in ["a@x.com", "b@x.com"]}
    for _ in range(20):
        await env.processor.run_cycle()
    assert await env.position("a@x.com") == 1
    assert await env.position("b@x.com") == 2


async def test_slot_taken_in_the_dashboard_after_the_list(env):
    await env.queue("a@x.com")
    env.spotify.limit = 0
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED


async def test_filling_stops_at_the_daily_limit(env):
    await env.queue("a@x.com", "b@x.com", "c@x.com")
    env.processor = env.new_processor(daily_add_limit=2)
    assert await env.processor.run_cycle() == POLL_INTERVAL
    assert list(env.spotify.users) == ["a@x.com", "b@x.com"]
    assert await env.status_of("c@x.com") is AccessStatus.QUEUED


async def test_expired_user_is_evicted_and_the_next_is_admitted(env):
    env.spotify.add_existing("old@x.com", created_at=NOW - timedelta(hours=25))
    await env.queue("new@x.com")
    env.processor = env.new_processor(user_limit=1)
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.EXPIRED
    assert await env.status_of("new@x.com") is AccessStatus.ACTIVE
    assert env.ended_sessions == ["old@x.com"]


async def test_failed_removal_keeps_its_slot_and_spares_the_others(env):
    env.spotify.add_existing("stuck@x.com", created_at=NOW - timedelta(hours=26))
    env.spotify.add_existing("old@x.com", created_at=NOW - timedelta(hours=25))
    env.spotify.removal_errors["stuck@x.com"] = SpotifyUserManagementError()
    await env.queue("a@x.com", "b@x.com")
    env.processor = env.new_processor(user_limit=2)
    await env.processor.run_cycle()
    assert await env.status_of("stuck@x.com") is AccessStatus.ACTIVE
    assert await env.status_of("old@x.com") is AccessStatus.EXPIRED
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert await env.status_of("b@x.com") is AccessStatus.QUEUED
    assert env.ended_sessions == ["old@x.com"]


async def test_eviction_retries_when_ending_sessions_fails(env):
    env.spotify.add_existing("old@x.com", created_at=NOW - timedelta(hours=25))
    env.fail_ending_sessions = True
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.ACTIVE
    env.fail_ending_sessions = False
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.EXPIRED


async def test_removed_user_stays_active_until_their_sessions_end(env):
    env.spotify.add_existing("old@x.com", created_at=NOW - timedelta(hours=25))
    env.fail_ending_sessions = True
    for _ in range(4):
        await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.ACTIVE
    env.fail_ending_sessions = False
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.EXPIRED
    assert env.ended_sessions == ["old@x.com"]


async def test_active_user_missing_once_is_kept(env):
    env.spotify.add_existing("a@x.com", created_at=NOW)
    await env.processor.run_cycle()
    env.spotify.users.clear()
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.EXPIRED


async def test_reappearing_user_is_no_longer_counted_as_missing(env):
    user = env.spotify.add_existing("a@x.com", created_at=NOW)
    await env.processor.run_cycle()
    for _ in range(2):
        env.spotify.users.clear()
        await env.processor.run_cycle()
        env.spotify.users["a@x.com"] = user
        await env.processor.run_cycle()
    env.spotify.users.clear()
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE


async def test_queued_user_found_on_spotify_is_onboarded_once(env):
    await env.queue("a@x.com")
    env.spotify.add_existing("a@x.com", created_at=NOW)
    await env.processor.run_cycle()
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert await env.onboarded_emails() == ["a@x.com"]


@pytest.mark.parametrize("status", ["pending", "failed", "expired"])
async def test_user_found_on_spotify_becomes_active_without_an_email(env, status):
    await env.request("a@x.com")
    await set_row(env.sessions, "a@x.com", status=AccessStatus(status))
    env.spotify.add_existing("a@x.com", created_at=NOW + timedelta(minutes=1))
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert await env.onboarded_emails() == []


async def test_leftover_access_is_removed_without_losing_the_new_request(env):
    env.spotify.add_existing("a@x.com", created_at=NOW - timedelta(hours=1))
    await env.request("a@x.com")
    await env.processor.run_cycle()
    assert "a@x.com" not in env.spotify.users
    assert await env.status_of("a@x.com") is AccessStatus.PENDING


@pytest.mark.parametrize("leftover_age", [timedelta(hours=1), timedelta(hours=25)])
async def test_queued_user_waits_until_their_leftover_access_is_removed(
    env, leftover_age
):
    env.spotify.add_existing("a@x.com", created_at=NOW - leftover_age)
    env.spotify.removal_errors["a@x.com"] = SpotifyUserManagementError()
    await env.queue("a@x.com", "b@x.com")
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED
    assert await env.status_of("b@x.com") is AccessStatus.ACTIVE

    env.spotify.removal_errors.clear()
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert env.spotify.users["a@x.com"].created_at == NOW
    assert await env.onboarded_emails() == ["b@x.com", "a@x.com"]


async def test_email_listed_twice_takes_two_slots_and_keeps_the_newer_access(env):
    env.spotify.add_existing("A@x.com", created_at=NOW - timedelta(hours=25))
    env.spotify.add_existing("a@x.com", created_at=NOW - timedelta(hours=1))
    env.spotify.removal_errors["A@x.com"] = SpotifyUserManagementError()
    await env.queue("b@x.com")
    env.processor = env.new_processor(user_limit=2)
    await env.processor.run_cycle()
    assert await env.status_of("b@x.com") is AccessStatus.QUEUED

    env.spotify.removal_errors.clear()
    await env.processor.run_cycle()
    assert list(env.spotify.users) == ["a@x.com", "b@x.com"]
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert env.ended_sessions == []


async def test_failed_list_changes_nothing(env):
    await env.queue("a@x.com")
    env.spotify.list_error = SpotifyUserManagementError()
    with pytest.raises(SpotifyUserManagementError):
        await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED
