from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends
from loguru import logger
from sqlalchemy import distinct, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.database.schemas import SwipedTrack, SwipeSession, User


@dataclass
class GlobalSwipeAggregates:
    total_sessions: int
    total_users: int
    total_swipes: int
    total_cuts: int


@dataclass
class ArtistCuts:
    name: str
    num_cuts: int


@dataclass
class DecadeAggregates:
    decade: int
    num_swipes: int
    num_cuts: int


@dataclass
class PlaylistAggregates:
    playlist_id: str
    num_swipes: int
    num_cuts: int
    last_swiped_at: datetime


@dataclass
class UserSwipeAggregates:
    num_swipes: int
    num_cuts: int
    num_modified: int
    time_saved_ms: int
    top_cut_artists: list[ArtistCuts]
    decades: list[DecadeAggregates]
    recent_cuts: list[SwipedTrack]
    playlists: list[PlaylistAggregates]


@dataclass
class LeaderboardEntry:
    user: User
    total_swipes: int
    total_cuts: int


class DatabaseService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def upsert_user(self, user: User) -> None:
        await self.db.merge(user)
        await self.db.commit()
        logger.info(f"Upserted user {user.id}")

    async def record_swipe_session(self, session: SwipeSession) -> None:
        try:
            self.db.add(session)
            await self.db.commit()
            logger.info(
                f"Recorded swipe session for user {session.user_id} "
                f"with {session.tracks_swiped} swipes"
            )
        except IntegrityError:
            logger.warning(
                f"Ignoring swipe session record for user {session.user_id} "
                "due to integrity error"
            )

    async def get_global_swipe_stats(self) -> GlobalSwipeAggregates:
        result = await self.db.execute(
            select(
                func.count(SwipeSession.id),
                func.count(distinct(SwipeSession.user_id)),
                func.coalesce(func.sum(SwipeSession.tracks_swiped), 0),
                func.coalesce(func.sum(SwipeSession.tracks_cut), 0),
            )
        )
        total_sessions, total_users, total_swipes, total_cuts = result.one()
        return GlobalSwipeAggregates(
            total_sessions=total_sessions,
            total_users=total_users,
            total_swipes=total_swipes,
            total_cuts=total_cuts,
        )

    async def get_user_swipe_stats(self, user_id: str) -> UserSwipeAggregates:
        result = await self.db.execute(
            select(
                func.coalesce(func.sum(SwipeSession.tracks_swiped), 0),
                func.coalesce(func.sum(SwipeSession.tracks_cut), 0),
                func.count(distinct(SwipeSession.playlist_id)),
            ).where(SwipeSession.user_id == user_id)
        )
        num_swipes, num_cuts, num_modified = result.one()
        return UserSwipeAggregates(
            num_swipes=num_swipes,
            num_cuts=num_cuts,
            num_modified=num_modified,
            time_saved_ms=await self._get_time_saved_ms(user_id),
            top_cut_artists=await self._get_top_cut_artists(user_id),
            decades=await self._get_decade_stats(user_id),
            recent_cuts=await self._get_recent_cuts(user_id),
            playlists=await self._get_playlist_stats(user_id),
        )

    async def _get_time_saved_ms(self, user_id: str) -> int:
        result = await self.db.execute(
            select(func.coalesce(func.sum(SwipedTrack.duration_ms), 0))
            .join(SwipeSession)
            .where(SwipeSession.user_id == user_id, SwipedTrack.was_cut)
        )
        return result.scalar_one()

    async def _get_top_cut_artists(self, user_id: str) -> list[ArtistCuts]:
        num_cuts = func.count(SwipedTrack.id)
        result = await self.db.execute(
            select(SwipedTrack.artist, num_cuts)
            .join(SwipeSession)
            .where(SwipeSession.user_id == user_id, SwipedTrack.was_cut)
            .group_by(SwipedTrack.artist)
            .order_by(num_cuts.desc(), SwipedTrack.artist)
            .limit(10)
        )
        return [ArtistCuts(name=name, num_cuts=cuts) for name, cuts in result.all()]

    async def _get_decade_stats(self, user_id: str) -> list[DecadeAggregates]:
        decade = (SwipedTrack.release_year // 10 * 10).label("decade")
        result = await self.db.execute(
            select(
                decade,
                func.count(SwipedTrack.id),
                func.count(SwipedTrack.id).filter(SwipedTrack.was_cut),
            )
            .join(SwipeSession)
            .where(
                SwipeSession.user_id == user_id,
                SwipedTrack.release_year.is_not(None),
            )
            .group_by(decade)
            .order_by(decade)
        )
        return [
            DecadeAggregates(decade=year, num_swipes=swipes, num_cuts=cuts)
            for year, swipes, cuts in result.all()
        ]

    async def _get_recent_cuts(self, user_id: str) -> list[SwipedTrack]:
        result = await self.db.scalars(
            select(SwipedTrack)
            .join(SwipeSession)
            .where(SwipeSession.user_id == user_id, SwipedTrack.was_cut)
            .order_by(SwipeSession.created_at.desc(), SwipedTrack.id.desc())
            .limit(60)
        )
        return list(result)

    async def _get_playlist_stats(self, user_id: str) -> list[PlaylistAggregates]:
        num_cuts = func.sum(SwipeSession.tracks_cut)
        last_swiped_at = func.max(SwipeSession.created_at)
        result = await self.db.execute(
            select(
                SwipeSession.playlist_id,
                func.sum(SwipeSession.tracks_swiped),
                num_cuts,
                last_swiped_at,
            )
            .where(SwipeSession.user_id == user_id)
            .group_by(SwipeSession.playlist_id)
            .order_by(num_cuts.desc(), last_swiped_at.desc())
        )
        return [
            PlaylistAggregates(
                playlist_id=playlist_id,
                num_swipes=swipes,
                num_cuts=cuts,
                last_swiped_at=swiped_at,
            )
            for playlist_id, swipes, cuts, swiped_at in result.all()
        ]

    async def get_swipe_leaderboard(
        self, offset: int = 0, limit: int = 10, since: timedelta = timedelta(days=30)
    ) -> list[LeaderboardEntry]:
        total_swipes = func.coalesce(func.sum(SwipeSession.tracks_swiped), 0)
        total_cuts = func.coalesce(func.sum(SwipeSession.tracks_cut), 0)
        result = await self.db.execute(
            select(User, total_swipes, total_cuts)
            .join(SwipeSession, User.id == SwipeSession.user_id)
            .where(SwipeSession.created_at >= datetime.now(UTC) - since)
            .group_by(User.id)
            .order_by(total_cuts.desc())
            .offset(offset)
            .limit(limit)
        )
        return [
            LeaderboardEntry(user=user, total_swipes=swipes, total_cuts=cuts)
            for user, swipes, cuts in result.all()
        ]


def get_database_service(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DatabaseService:
    return DatabaseService(db=db)
