import asyncio
from time import time
from typing import Annotated, Any, cast

from fastapi import Depends, Path, Security
from fastapi.security import APIKeyCookie
from pydantic import SecretBytes
from spotipy import Spotify, SpotifyOAuth

from src.cache.client import RedisClient, get_redis_client
from src.core.config import SpotifyConfig
from src.core.problems import SessionExpiredError
from src.services.spotify.cache import SpotifyCache, build_spotify_cache
from src.services.spotify.client import SpotifyClient
from src.services.spotify.models import (
    CurrentUser,
    Playlist,
    PlaylistIdRegex,
    SessionInfo,
    TokenInfo,
)
from src.services.spotify.service import SpotifyService
from src.services.spotify.utils import build_session_info
from src.state import (
    State,
    get_encryption_key,
    get_oauth,
    get_spotify_config,
    get_state,
)

TOKEN_EXPIRY_BUFFER = 120

session_cookie = APIKeyCookie(
    name="session_id",
    scheme_name="SessionCookie",
    description="Session cookie.",
    auto_error=False,
)


def get_session_id(session_id: Annotated[str | None, Security(session_cookie)]) -> str:
    if not session_id:
        raise SessionExpiredError()
    return session_id


def get_spotify_cache(
    redis: Annotated[RedisClient, Depends(get_redis_client)],
    spotify: Annotated[SpotifyConfig, Depends(get_spotify_config)],
    encryption_key: Annotated[SecretBytes, Depends(get_encryption_key)],
) -> SpotifyCache:
    return build_spotify_cache(redis, spotify, encryption_key)


async def get_spotify_service(
    session_id: Annotated[str, Depends(get_session_id)],
    state: Annotated[State, Depends(get_state)],
    oauth: Annotated[SpotifyOAuth, Depends(get_oauth)],
    cache: Annotated[SpotifyCache, Depends(get_spotify_cache)],
    config: Annotated[SpotifyConfig, Depends(get_spotify_config)],
) -> SpotifyService:
    if not (session_info := await cache.get_session(session_id)):
        raise SessionExpiredError()

    if _is_token_expired(session_info.expires_at):
        new_token_info = await _refresh_token(oauth, session_info)
        spotify = Spotify(auth=new_token_info.access_token)
        user_data = cast(dict[str, Any], await asyncio.to_thread(spotify.current_user))
        user = CurrentUser(**user_data)
        session_info = build_session_info(user, new_token_info)
        await cache.set_session(session_id, session_info)
    else:
        spotify = Spotify(auth=session_info.access_token)

    return SpotifyService(
        spotify=SpotifyClient(
            spotify=spotify,
            user_id=session_info.user_id,
            playlist_limit=config.playlist_limit,
            playlist_tracks_limit=config.playlist_tracks_limit,
            get_saved_tracks_limit=config.get_saved_tracks_limit,
            edit_saved_tracks_limit=config.edit_saved_tracks_limit,
            max_pagination_offset=config.max_pagination_offset,
        ),
        cache=cache,
        user_id=session_info.user_id,
        background_tasks=state.background_tasks,
        track_streams=state.track_streams,
    )


async def get_user_playlist(
    playlist_id: Annotated[str, Path(pattern=PlaylistIdRegex)],
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> Playlist:
    return await spotify.get_playlist(playlist_id)


def _is_token_expired(expires_at: int) -> bool:
    return expires_at - int(time()) < TOKEN_EXPIRY_BUFFER


async def _refresh_token(oauth: SpotifyOAuth, token: SessionInfo) -> TokenInfo:
    refreshed = await asyncio.to_thread(oauth.refresh_access_token, token.refresh_token)
    return TokenInfo(**refreshed)
