from uuid import UUID, uuid4

from src.database.schemas import SwipeSession, User
from src.database.service import DatabaseService


async def test_records_sessions_that_share_a_snapshot(db_sessionmaker):
    await _record(db_sessionmaker, user_id="alice", submission_id=uuid4())
    await _record(db_sessionmaker, user_id="bob", submission_id=uuid4())

    assert await _count_sessions(db_sessionmaker) == 2


async def test_records_a_submission_once(db_sessionmaker):
    submission_id = uuid4()

    await _record(db_sessionmaker, user_id="alice", submission_id=submission_id)
    await _record(db_sessionmaker, user_id="alice", submission_id=submission_id)

    assert await _count_sessions(db_sessionmaker) == 1


async def _record(db_sessionmaker, *, user_id: str, submission_id: UUID) -> None:
    async with db_sessionmaker() as db_session:
        db = DatabaseService(db_session)
        await db.upsert_user(User(id=user_id, spotify_url="https://open.spotify.com"))
        await db.record_swipe_session(
            SwipeSession(
                submission_id=submission_id,
                user_id=user_id,
                playlist_id="liked-songs",
                snapshot_id="snapshot",
                total_tracks=10,
                tracks_swiped=5,
                tracks_cut=1,
            )
        )


async def _count_sessions(db_sessionmaker) -> int:
    async with db_sessionmaker() as db_session:
        stats = await DatabaseService(db_session).get_global_swipe_stats()
        return stats.total_sessions
