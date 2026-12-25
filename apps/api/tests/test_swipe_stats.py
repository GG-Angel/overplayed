from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from src.database.schemas import SwipeSession, User
from src.database.service import (
    DatabaseService,
    GlobalSwipeAggregates,
    UserSwipeAggregates,
)


@pytest.fixture
async def db(db_sessionmaker):
    async with db_sessionmaker() as db_session:
        db = DatabaseService(db_session)
        for user_id in ("alice", "bob"):
            await db.upsert_user(
                User(id=user_id, spotify_url="https://open.spotify.com")
            )
        yield db


async def record(db, user_id, *, playlist_id="playlist", swiped, cut, **values):
    await db.record_swipe_session(
        SwipeSession(
            submission_id=uuid4(),
            user_id=user_id,
            playlist_id=playlist_id,
            snapshot_id="snapshot",
            total_tracks=100,
            tracks_swiped=swiped,
            tracks_cut=cut,
            **values,
        )
    )


async def test_stats_are_zero_without_swipes(db):
    assert await db.get_global_swipe_stats() == GlobalSwipeAggregates(0, 0, 0, 0)
    assert await db.get_user_swipe_stats("alice") == UserSwipeAggregates(0, 0, 0)
    assert await db.get_swipe_leaderboard() == []


async def test_stats_add_up_sessions(db):
    await record(db, "alice", playlist_id="first", swiped=10, cut=1)
    await record(db, "alice", playlist_id="first", swiped=20, cut=2)
    await record(db, "alice", playlist_id="second", swiped=30, cut=3)
    await record(db, "bob", swiped=40, cut=4)

    assert await db.get_global_swipe_stats() == GlobalSwipeAggregates(
        total_sessions=4, total_users=2, total_swipes=100, total_cuts=10
    )
    assert await db.get_user_swipe_stats("alice") == UserSwipeAggregates(
        num_swipes=60, num_cuts=6, num_modified=2
    )


async def test_leaderboard_ranks_users_by_cuts(db):
    await record(db, "alice", swiped=50, cut=5)
    await record(db, "bob", swiped=10, cut=4)
    await record(db, "bob", swiped=10, cut=4)

    [first, second] = await db.get_swipe_leaderboard()

    assert (first.user.id, first.total_swipes, first.total_cuts) == ("bob", 20, 8)
    assert (second.user.id, second.total_swipes, second.total_cuts) == ("alice", 50, 5)


async def test_leaderboard_ignores_swipes_older_than_30_days(db):
    now = datetime.now(UTC)
    await record(db, "alice", swiped=1, cut=1, created_at=now - timedelta(days=29))
    await record(db, "bob", swiped=1, cut=1, created_at=now - timedelta(days=31))

    [entry] = await db.get_swipe_leaderboard()

    assert entry.user.id == "alice"


async def test_leaderboard_can_be_read_in_pages(db):
    await record(db, "alice", swiped=2, cut=2)
    await record(db, "bob", swiped=1, cut=1)

    [entry] = await db.get_swipe_leaderboard(offset=1, limit=1)

    assert entry.user.id == "bob"


async def test_sessions_are_dated_when_they_are_recorded(db):
    before = datetime.now(UTC)
    await record(db, "alice", swiped=1, cut=1)

    created_at = await db.db.scalar(select(SwipeSession.created_at))

    assert before <= created_at <= datetime.now(UTC)
