from typing import Annotated

from fastapi import APIRouter, Depends

from src.core.problems import SessionExpiredError, eh
from src.database.service import DatabaseService, get_database_service
from src.routes.dependencies import rate_limit
from src.routes.schemas import (
    GlobalSwipeMetricsResponse,
    UserSwipeMetricsResponse,
)
from src.services.spotify.dependencies import get_spotify_service
from src.services.spotify.service import SpotifyService

router = APIRouter()


@router.get("", dependencies=[rate_limit("120/minute")])
async def get_global_swipe_stats(
    db: Annotated[DatabaseService, Depends(get_database_service)],
) -> GlobalSwipeMetricsResponse:
    return GlobalSwipeMetricsResponse.from_aggregates(await db.get_global_swipe_stats())


@router.get(
    "/me",
    responses={401: eh.generate_swagger_response(SessionExpiredError)},
    dependencies=[rate_limit("120/minute")],
)
async def get_user_swipe_stats(
    db: Annotated[DatabaseService, Depends(get_database_service)],
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> UserSwipeMetricsResponse:
    return UserSwipeMetricsResponse.from_aggregates(
        await db.get_user_swipe_stats(user_id=spotify.user_id)
    )
