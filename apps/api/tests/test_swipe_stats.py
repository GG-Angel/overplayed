from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from src.database.schemas import SwipeSession, User
from src.database.service import (
    ArtistCuts,
    DatabaseService,
    DecadeCuts,
    GlobalSwipeAggregates,
    PlaylistAggregates,
    UserSwipeAggregates,
)
from tests.helpers import build_swiped_track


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


async def record_tracks(db, user_id, *tracks, **values):
    await record(
        db,
        user_id,
        swiped=len(tracks),
        cut=sum(track.was_cut for track in tracks),
        swiped_tracks=list(tracks),
        **values,
    )


async def test_stats_are_zero_without_swipes(db):
    assert await db.get_global_swipe_stats() == GlobalSwipeAggregates(0, 0, 0, 0)
    assert await db.get_user_swipe_stats("alice") == UserSwipeAggregates(
        0, 0, 0, 0, [], [], [], []
    )
    assert await db.get_swipe_leaderboard() == []


async def test_stats_add_up_sessions(db):
    await record(db, "alice", playlist_id="first", swiped=10, cut=1)
    await record(db, "alice", playlist_id="first", swiped=20, cut=2)
    await record(db, "alice", playlist_id="second", swiped=30, cut=3)
    await record(db, "bob", swiped=40, cut=4)

    assert await db.get_global_swipe_stats() == GlobalSwipeAggregates(
        total_sessions=4, total_users=2, total_swipes=100, total_cuts=10
    )
    stats = await db.get_user_swipe_stats("alice")
    assert (stats.num_swipes, stats.num_cuts, stats.num_modified) == (60, 6, 2)


async def test_time_saved_adds_up_the_cut_tracks_of_the_user(db):
    await record_tracks(
        db,
        "alice",
        build_swiped_track(duration_ms=1000),
        build_swiped_track(duration_ms=2000),
        build_swiped_track(duration_ms=4000, was_cut=False),
    )
    await record_tracks(db, "bob", build_swiped_track(duration_ms=8000))

    stats = await db.get_user_swipe_stats("alice")

    assert stats.time_saved_ms == 3000


async def test_top_cut_artists_are_the_ten_the_user_cut_most(db):
    await record_tracks(
        db,
        "alice",
        *(build_swiped_track(artist=artist) for artist in "KJIHGFEDCBAFF"),
        build_swiped_track(artist="E"),
        build_swiped_track(artist="A", was_cut=False),
        build_swiped_track(artist="A", was_cut=False),
    )
    await record_tracks(db, "bob", build_swiped_track(artist="D"))

    stats = await db.get_user_swipe_stats("alice")

    assert stats.top_cut_artists == [
        ArtistCuts("F", 3),
        ArtistCuts("E", 2),
        *(ArtistCuts(artist, 1) for artist in "ABCDGHIJ"),
    ]


async def test_decades_count_the_cuts_with_a_release_year(db):
    await record_tracks(
        db,
        "alice",
        build_swiped_track(release_year=2019),
        build_swiped_track(release_year=2010),
        build_swiped_track(release_year=1989),
        build_swiped_track(release_year=2010, was_cut=False),
        build_swiped_track(release_year=1999, was_cut=False),
        build_swiped_track(release_year=None),
    )
    await record_tracks(db, "bob", build_swiped_track(release_year=1985))

    stats = await db.get_user_swipe_stats("alice")

    assert stats.decades == [
        DecadeCuts(decade=1980, num_cuts=1),
        DecadeCuts(decade=2010, num_cuts=2),
    ]


async def test_recent_cuts_are_the_latest_60_of_the_user(db):
    now = datetime.now(UTC)
    await record_tracks(
        db,
        "alice",
        *(build_swiped_track(name=f"new {number}") for number in range(59)),
        build_swiped_track(name="kept", was_cut=False),
        created_at=now,
    )
    await record_tracks(
        db,
        "alice",
        build_swiped_track(name="too old"),
        build_swiped_track(name="old"),
        created_at=now - timedelta(days=1),
    )
    await record_tracks(db, "bob", build_swiped_track(name="of another user"))

    stats = await db.get_user_swipe_stats("alice")

    assert [track.name for track in stats.recent_cuts] == [
        *(f"new {number}" for number in reversed(range(59))),
        "old",
    ]


async def test_playlists_add_up_their_sessions_most_cuts_then_latest_first(db):
    now = datetime.now(UTC)
    yesterday = now - timedelta(days=1)
    await record(
        db, "alice", playlist_id="first", swiped=10, cut=1, created_at=yesterday
    )
    await record(
        db, "alice", playlist_id="third", swiped=5, cut=2, created_at=yesterday
    )
    await record(db, "alice", playlist_id="second", swiped=20, cut=2, created_at=now)
    await record(
        db,
        "alice",
        playlist_id="first",
        swiped=30,
        cut=3,
        created_at=now - timedelta(days=2),
    )
    await record(db, "bob", playlist_id="first", swiped=40, cut=4)

    stats = await db.get_user_swipe_stats("alice")

    assert stats.playlists == [
        PlaylistAggregates("first", 40, 4, yesterday),
        PlaylistAggregates("second", 20, 2, now),
        PlaylistAggregates("third", 5, 2, yesterday),
    ]


async def test_leaderboard_ranks_users_by_cuts(db):
    await record(db, "alice", swiped=50, cut=5)
    await record(db, "bob", swiped=10, cut=4)
    await record(db, "bob", swiped=10, cut=4)

    [first, second] = await db.get_swipe_leaderboard()

    assert (first.user.id, first.total_swipes, first.total_cuts) == ("bob", 20, 8)
    assert (second.user.id, second.total_swipes, second.total_cuts) == ("alice", 50, 5)


async def test_leaderboard_counts_swipes_of_any_age(db):
    now = datetime.now(UTC)
    await record(db, "alice", swiped=1, cut=1, created_at=now)
    await record(db, "alice", swiped=1, cut=1, created_at=now - timedelta(days=365))

    [entry] = await db.get_swipe_leaderboard()

    assert entry.total_cuts == 2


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
