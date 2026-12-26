from collections.abc import AsyncIterable
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Path
from fastapi.responses import JSONResponse, StreamingResponse

from src.core.problems import (
    InvalidSwipesError,
    PlaylistNotFoundError,
    SessionExpiredError,
    eh,
)
from src.routes.dependencies import rate_limit
from src.routes.schemas import (
    PlaylistResponse,
    SwipesResponse,
    TrackResponse,
)
from src.services.spotify.dependencies import get_spotify_service, get_user_playlist
from src.services.spotify.models import Playlist, PlaylistIdRegex
from src.services.spotify.service import SpotifyService
from src.services.swipe.dependencies import get_swipe_service
from src.services.swipe.models import SwipesForm
from src.services.swipe.service import SwipeService

router = APIRouter()


class NDJSONResponse(StreamingResponse, JSONResponse):
    media_type = "application/x-ndjson"


@router.get(
    "",
    response_model=list[PlaylistResponse],
    responses={401: eh.generate_swagger_response(SessionExpiredError)},
    dependencies=[rate_limit("30/minute")],
)
async def list_playlists(
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> list[Playlist]:
    return await spotify.get_user_playlists()


@router.get(
    "/{playlist_id}",
    response_model=PlaylistResponse,
    responses={
        401: eh.generate_swagger_response(SessionExpiredError),
        404: eh.generate_swagger_response(PlaylistNotFoundError),
    },
    dependencies=[rate_limit("60/minute")],
)
async def get_playlist(
    playlist_id: Annotated[str, Path(pattern=PlaylistIdRegex)],
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> Playlist:
    return await spotify.get_playlist(playlist_id)


@router.get(
    "/{playlist_id}/tracks",
    response_class=NDJSONResponse,
    responses={
        200: {"model": TrackResponse, "description": "One track per line."},
        401: eh.generate_swagger_response(SessionExpiredError),
        404: eh.generate_swagger_response(PlaylistNotFoundError),
    },
    dependencies=[rate_limit("30/minute")],
)
async def stream_playlist_tracks(
    playlist: Annotated[Playlist, Depends(get_user_playlist)],
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> AsyncIterable[str]:
    async for track in spotify.get_playlist_tracks(playlist.id):
        yield TrackResponse.model_validate(track).model_dump_json() + "\n"


@router.post(
    "/{playlist_id}/swipes",
    responses={
        400: eh.generate_swagger_response(InvalidSwipesError),
        401: eh.generate_swagger_response(SessionExpiredError),
        404: eh.generate_swagger_response(PlaylistNotFoundError),
    },
    dependencies=[rate_limit("10/minute")],
)
async def submit_swipes(
    background_tasks: BackgroundTasks,
    playlist_id: Annotated[str, Path(pattern=PlaylistIdRegex)],
    form: SwipesForm,
    swipe: Annotated[SwipeService, Depends(get_swipe_service)],
) -> SwipesResponse:
    backup = await swipe.apply_swipes(playlist_id, form, background_tasks)
    return SwipesResponse(
        backup_playlist=PlaylistResponse.model_validate(backup) if backup else None
    )
