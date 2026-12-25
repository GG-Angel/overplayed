from typing import Annotated

from fastapi import APIRouter, Depends, Request

from src.core.limiter import limiter
from src.core.problems import SessionExpiredError, eh
from src.database.service import DatabaseService, get_database_service
from src.routes.schemas import (
    CurrentUserResponse,
    LeaderboardResponse,
)
from src.services.spotify.dependencies import get_spotify_service
from src.services.spotify.models import CurrentUser
from src.services.spotify.service import SpotifyService

router = APIRouter()


@router.get(
    "/me",
    response_model=CurrentUserResponse,
    responses={401: eh.generate_swagger_response(SessionExpiredError)},
)
@limiter.limit("30/minute")
async def get_current_user(
    request: Request,
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> CurrentUser:
    return await spotify.get_current_user()


@router.get("/leaderboard")
@limiter.limit("30/minute")
async def get_swipe_leaderboard(
    request: Request,
    db: Annotated[DatabaseService, Depends(get_database_service)],
) -> list[LeaderboardResponse]:
    entries = await db.get_swipe_leaderboard()
    return [LeaderboardResponse.from_entry(entry) for entry in entries]
