import asyncio
from datetime import timedelta

import pytest
from sqlalchemy import false, text
from sqlalchemy.dialects.postgresql import insert

from src.database.schemas import (
    AccessRequestRow,
    AccessStatus,
    EmailJobStatus,
    EmailKind,
)
from src.services.queue.requests import EMAIL_CHANNEL
from tests.queue.helpers import (
    NOW,
    build_spotify_user,
    collect_notifications,
    get_email_jobs,
    queue_user,
    update_request,
)

LATER = NOW + timedelta(hours=1)


async def claim_next(
    repo, *, emails_on_spotify=(), user_limit=5, daily_add_limit=5, now=LATER
):
    return await repo.claim_next(
        emails_on_spotify=emails_on_spotify,
        user_limit=user_limit,
        daily_add_limit=daily_add_limit,
        now=now,
    )


async def test_claim_takes_users_in_order_until_slots_are_reserved(repo):
    for offset, email in enumerate(["a@x.com", "b@x.com", "c@x.com"]):
        await queue_user(repo, email, NOW + timedelta(seconds=offset))

    claims = [
        await claim_next(repo, emails_on_spotify=["other@x.com"], user_limit=3)
        for _ in range(3)
    ]
    assert [claim and claim.email for claim in claims] == ["a@x.com", "b@x.com", None]


async def test_claim_waits_for_a_user_locked_by_a_duplicate_request(
    repo, db_sessionmaker
):
    await queue_user(repo, "a@x.com", NOW)
    await queue_user(repo, "b@x.com", NOW + timedelta(seconds=1))
    rejected_duplicate = (
        insert(AccessRequestRow)
        .values(email="a@x.com", status=AccessStatus.PENDING, requested_at=LATER)
        .on_conflict_do_update(
            index_elements=[AccessRequestRow.email],
            set_={"requested_at": LATER},
            where=false(),
        )
    )
    lock_waits = text("SELECT count(*) FROM pg_locks WHERE NOT granted")

    async with db_sessionmaker() as duplicate, db_sessionmaker() as observer:
        await duplicate.execute(rejected_duplicate)
        claim = asyncio.create_task(claim_next(repo, user_limit=1))
        async with asyncio.timeout(5):
            while not claim.done() and not await observer.scalar(lock_waits):
                await asyncio.sleep(0.01)
        assert not claim.done()
        await duplicate.rollback()

    assert (await claim).email == "a@x.com"


async def test_claim_counts_a_listed_active_user_once(repo):
    await repo.adopt(build_spotify_user("a@x.com"))
    await queue_user(repo, "b@x.com", NOW)
    assert await claim_next(repo, emails_on_spotify=["A@x.com"], user_limit=2)


async def test_claim_counts_every_listed_entry(repo):
    await queue_user(repo, "b@x.com", NOW)
    claimed = await claim_next(
        repo, emails_on_spotify=["a@x.com", "A@x.com"], user_limit=2
    )
    assert claimed is None


async def test_claim_counts_reserved_slots_toward_the_daily_limit(repo):
    await queue_user(repo, "a@x.com", NOW)
    await queue_user(repo, "b@x.com", NOW + timedelta(seconds=1))

    assert await claim_next(repo, daily_add_limit=1)
    assert await claim_next(repo, daily_add_limit=1) is None


async def test_requeue_keeps_place_and_deferral_lets_others_pass(repo):
    await queue_user(repo, "a@x.com", NOW)
    await queue_user(repo, "b@x.com", NOW + timedelta(seconds=1))
    await claim_next(repo, user_limit=1)
    await repo.requeue("a@x.com", next_attempt_at=LATER + timedelta(minutes=10))

    assert await repo.get_position_in_line(await repo.get_by_email("a@x.com")) == 1

    claimed = await claim_next(repo, user_limit=1)

    assert claimed.email == "b@x.com"
    assert claimed.status is AccessStatus.ACTIVATING


async def test_requeue_without_a_time_clears_the_deferral(repo, db_sessionmaker):
    await queue_user(repo, "a@x.com", NOW)
    await update_request(
        db_sessionmaker,
        "a@x.com",
        status=AccessStatus.ACTIVATING,
        next_attempt_at=LATER,
    )
    await repo.requeue("A@x.com")
    request = await repo.get_by_email("a@x.com")

    assert (request.status, request.next_attempt_at) == (AccessStatus.QUEUED, None)
    assert request.queued_at == NOW


@pytest.mark.parametrize("status", ["queued", "active"])
async def test_requeue_only_changes_activating_requests(repo, db_sessionmaker, status):
    await queue_user(repo, "a@x.com", NOW)
    await update_request(db_sessionmaker, "a@x.com", status=AccessStatus(status))
    await repo.requeue("a@x.com")

    assert (await repo.get_by_email("a@x.com")).status == status


@pytest.mark.parametrize("status", ["queued", "activating"])
async def test_expire_only_changes_active_requests(repo, db_sessionmaker, status):
    await queue_user(repo, "a@x.com", NOW)
    await update_request(db_sessionmaker, "a@x.com", status=AccessStatus(status))
    await repo.expire("a@x.com")

    assert (await repo.get_by_email("a@x.com")).status == status


async def test_activation_saves_exactly_one_email(repo, db_sessionmaker):
    await queue_user(repo, "a@x.com", NOW)
    await claim_next(repo, user_limit=1)
    user = build_spotify_user("A@x.com")
    activation = {
        "from_status": AccessStatus.ACTIVATING,
        "send_onboarded_email": True,
        "now": LATER,
    }
    await repo.activate(user, **activation)
    await repo.activate(user, **activation)
    [_, job] = await get_email_jobs(db_sessionmaker)

    assert job.kind is EmailKind.ONBOARDED
    assert job.status is EmailJobStatus.PENDING
    assert job.variables == {"email": "a@x.com"}
    assert job.next_attempt_at == job.created_at == LATER
    assert (await repo.get_by_email("a@x.com")).activated_at == NOW
    assert (await repo.get_snapshot(now=LATER)).recent_addition_times == [NOW]


async def test_activation_without_notice_saves_no_email(repo, db_sessionmaker):
    await queue_user(repo, "a@x.com", NOW)
    await repo.activate(
        build_spotify_user("a@x.com"),
        from_status=AccessStatus.QUEUED,
        send_onboarded_email=False,
        now=LATER,
    )
    assert [job.kind for job in await get_email_jobs(db_sessionmaker)] == [
        EmailKind.VERIFICATION
    ]


async def test_activation_notifies_the_email_worker(repo, db_sessionmaker):
    await queue_user(repo, "a@x.com", NOW)

    async with collect_notifications(
        db_sessionmaker, EMAIL_CHANNEL
    ) as notified_channels:
        await repo.activate(
            build_spotify_user("a@x.com"),
            from_status=AccessStatus.QUEUED,
            send_onboarded_email=True,
            now=LATER,
        )
        async with asyncio.timeout(5):
            assert await notified_channels.get() == EMAIL_CHANNEL


async def test_adopt_leaves_an_existing_request_alone(repo):
    await queue_user(repo, "a@x.com", NOW)
    await repo.adopt(build_spotify_user("A@x.com"))

    assert (await repo.get_by_email("a@x.com")).status is AccessStatus.QUEUED
    assert (await repo.get_snapshot(now=NOW)).recent_addition_times == []


async def test_get_by_emails_also_returns_requests_holding_a_slot(
    repo, db_sessionmaker
):
    for name in ["named", "activating", "active", "queued"]:
        await queue_user(repo, f"{name}@x.com", NOW)

    await update_request(
        db_sessionmaker, "activating@x.com", status=AccessStatus.ACTIVATING
    )
    await update_request(db_sessionmaker, "active@x.com", status=AccessStatus.ACTIVE)
    requests = await repo.get_by_emails_or_holding_slot(
        ["Named@x.com", "unknown@x.com"]
    )

    assert sorted(request.email for request in requests) == [
        "activating@x.com",
        "active@x.com",
        "named@x.com",
    ]


def test_spotify_email_is_lowercased_and_not_validated():
    assert build_spotify_user("Not An Email").email == "not an email"


async def test_daily_limit_counts_users_who_already_left(repo):
    for name in ["a", "b"]:
        await repo.adopt(build_spotify_user(f"{name}@x.com", created_at=NOW))
        await repo.expire(f"{name}@x.com")

    await queue_user(repo, "c@x.com", NOW)

    within_a_day = NOW + timedelta(hours=23)
    a_day_later = NOW + timedelta(hours=24)

    assert await claim_next(repo, daily_add_limit=2, now=within_a_day) is None
    assert await claim_next(repo, daily_add_limit=2, now=a_day_later)
