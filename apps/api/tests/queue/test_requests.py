import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.exc import StatementError

from src.database.schemas import (
    AccessStatus,
    EmailJobStatus,
    EmailKind,
    UserAdditionRow,
)
from src.services.queue.requests import (
    EMAIL_CHANNEL,
    QUEUE_CHANNEL,
    AccessRequestRepository,
    QueueSnapshot,
)
from tests.queue.helpers import all_jobs, set_row

NOW = datetime(2026, 1, 1, 12, tzinfo=UTC)


@pytest.fixture
def repo(sessions):
    return AccessRequestRepository(sessions)


async def request(repo, email, token, now=NOW):
    return await repo.request_access(
        email,
        token=token,
        variables={"email": email, "verification_url": token},
        now=now,
    )


async def test_request_saves_one_pending_row_and_one_job(repo, sessions):
    results = await asyncio.gather(
        request(repo, "User@X.com", "t1"), request(repo, "user@x.com", "t2")
    )
    assert sorted(results) == [False, True]
    assert (await repo.get("USER@x.com")).status is AccessStatus.PENDING
    assert len(await all_jobs(sessions)) == 1


async def test_request_saves_a_due_verification_job(repo, sessions):
    await request(repo, "a@x.com", "t1")
    row = await repo.get("a@x.com")
    [job] = await all_jobs(sessions)
    assert row.requested_at == NOW
    assert row.token_expires_at is None
    assert job.access_request_id == row.id
    assert job.kind is EmailKind.VERIFICATION
    assert job.status is EmailJobStatus.PENDING
    assert job.variables == {"email": "a@x.com", "verification_url": "t1"}
    assert job.next_attempt_at == job.created_at == NOW


async def test_request_is_not_saved_without_its_job(repo):
    with pytest.raises(StatementError):
        await repo.request_access(
            "a@x.com", token="t1", variables={"email": object()}, now=NOW
        )
    assert await repo.get("a@x.com") is None


@pytest.mark.parametrize("status", ["expired", "failed"])
async def test_finished_request_starts_over_on_the_same_row(repo, sessions, status):
    await request(repo, "a@x.com", "t1")
    original_id = (await repo.get("a@x.com")).id
    await set_row(
        sessions,
        "a@x.com",
        status=AccessStatus(status),
        token_expires_at=NOW,
        queued_at=NOW,
        next_attempt_at=NOW,
        activated_at=NOW,
    )
    later = NOW + timedelta(days=2)

    assert await request(repo, "A@x.com", "t2", now=later) is True

    row = await repo.get("a@x.com")
    assert (row.id, row.status, row.token) == (original_id, AccessStatus.PENDING, "t2")
    assert row.requested_at == later
    assert row.token_expires_at is None
    assert row.queued_at is None
    assert row.next_attempt_at is None
    assert row.activated_at is None


async def test_simultaneous_clicks_queue_once_and_both_succeed(repo):
    await request(repo, "a@x.com", "t1")
    emails = await asyncio.gather(
        repo.verify("t1", now=NOW), repo.verify("t1", now=NOW + timedelta(seconds=1))
    )
    assert emails == ["a@x.com", "a@x.com"]
    assert (await repo.snapshot(now=NOW)).waiting == 1


async def test_expired_link_is_rejected_and_can_be_requested_again(repo, sessions):
    await request(repo, "a@x.com", "t1")
    await set_row(sessions, "a@x.com", token_expires_at=NOW)
    assert await repo.verify("t1", now=NOW) is None
    assert await request(repo, "a@x.com", "t2") is True
    assert await repo.verify("t2", now=NOW) == "a@x.com"


async def test_old_link_does_not_affect_a_newer_request(repo, sessions):
    await request(repo, "a@x.com", "old")
    await set_row(sessions, "a@x.com", status=AccessStatus.EXPIRED)
    await request(repo, "a@x.com", "new")
    assert await repo.verify("old", now=NOW) is None
    assert (await repo.get("a@x.com")).status is AccessStatus.PENDING


@pytest.mark.parametrize("status", ["queued", "activating", "active"])
async def test_request_does_not_change_a_live_request(repo, sessions, status):
    await request(repo, "a@x.com", "t1")
    await set_row(sessions, "a@x.com", status=AccessStatus(status))
    assert await request(repo, "a@x.com", "t2") is False
    assert (await repo.get("a@x.com")).token == "t1"


async def test_position_puts_the_activating_user_first(repo, sessions):
    for offset, name in enumerate(["a", "b", "c"]):
        await request(repo, f"{name}@x.com", name)
        await repo.verify(name, now=NOW + timedelta(seconds=offset))
    await set_row(sessions, "a@x.com", status=AccessStatus.ACTIVATING)
    assert await repo.position(await repo.get("a@x.com")) == 1
    assert await repo.position(await repo.get("c@x.com")) == 3


async def test_position_puts_a_later_activating_user_ahead(repo, sessions):
    for offset, name in enumerate(["a", "b"]):
        await request(repo, f"{name}@x.com", name)
        await repo.verify(name, now=NOW + timedelta(seconds=offset))
    await set_row(sessions, "b@x.com", status=AccessStatus.ACTIVATING)
    assert await repo.position(await repo.get("b@x.com")) == 1
    assert await repo.position(await repo.get("a@x.com")) == 2


async def test_position_does_not_count_a_request_claimed_after_it_was_read(
    repo, sessions
):
    await request(repo, "a@x.com", "t1")
    await repo.verify("t1", now=NOW)
    row = await repo.get("a@x.com")
    await set_row(sessions, "a@x.com", status=AccessStatus.ACTIVATING)
    assert await repo.position(row) == 1


async def test_snapshot_reports_slots_line_and_last_day_of_additions(repo, sessions):
    for name in ["active", "queued", "activating", "pending"]:
        await request(repo, f"{name}@x.com", name)
    await set_row(
        sessions, "active@x.com", status=AccessStatus.ACTIVE, activated_at=NOW
    )
    await set_row(sessions, "queued@x.com", status=AccessStatus.QUEUED)
    await set_row(sessions, "activating@x.com", status=AccessStatus.ACTIVATING)
    day = timedelta(hours=24)
    recent = [NOW - day + timedelta(seconds=1), NOW - timedelta(hours=1)]
    async with sessions.begin() as session:
        session.add_all(
            UserAdditionRow(email="a@x.com", added_at=added_at)
            for added_at in [recent[1], NOW - day, recent[0]]
        )

    assert await repo.snapshot(now=NOW) == QueueSnapshot(
        active_since=[NOW], waiting=2, recent_additions=recent
    )


async def test_only_changes_notify_the_worker(repo, sessions):
    received: asyncio.Queue[str] = asyncio.Queue()

    def listener(_connection, _pid, channel, _payload):
        received.put_nowait(channel)

    async with sessions.kw["bind"].connect() as connection:
        driver = (await connection.get_raw_connection()).driver_connection
        for channel in (EMAIL_CHANNEL, QUEUE_CHANNEL):
            await driver.add_listener(channel, listener)

        await request(repo, "a@x.com", "t1")
        await request(repo, "a@x.com", "t2")
        await repo.verify("t1", now=NOW)
        await repo.verify("t1", now=NOW)
        await request(repo, "b@x.com", "t3")

        async with asyncio.timeout(5):
            channels = [await received.get() for _ in range(3)]

    assert channels == [EMAIL_CHANNEL, QUEUE_CHANNEL, EMAIL_CHANNEL]
    assert received.empty()
