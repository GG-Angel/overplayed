import asyncio
from typing import Annotated, Any, cast

from fastapi import Depends, Path, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from requests import Session
from requests.adapters import HTTPAdapter
from spotipy import Spotify, SpotifyException
from urllib3 import Retry

from src.cache.client import RedisClient, get_redis_client
from src.core.config import SpotifyConfig
from src.core.problems import SessionExpiredError
from src.services.spotify.cache import SpotifyCache
from src.services.spotify.client import SpotifyClient
from src.services.spotify.models import CurrentUser, Playlist, PlaylistIdRegex
from src.services.spotify.service import SpotifyService
from src.state import State, get_spotify_config, get_state

spotify_access_token = HTTPBearer(auto_error=False, scheme_name="SpotifyAccessToken")


def get_access_token(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Security(spotify_access_token)
    ],
) -> str:
    if not credentials:
        raise SessionExpiredError()
    return credentials.credentials


def get_spotify_cache(
    redis: Annotated[RedisClient, Depends(get_redis_client)],
    spotify: Annotated[SpotifyConfig, Depends(get_spotify_config)],
) -> SpotifyCache:
    return SpotifyCache(
        redis=redis,
        ttl_identities=spotify.identity_ttl,
        ttl_users=spotify.user_ttl,
        ttl_playlists=spotify.playlists_ttl,
        ttl_playlist_tracks=spotify.playlist_tracks_ttl,
        ttl_backup_playlists=spotify.backup_playlists_ttl,
    )


async def get_spotify_service(
    access_token: Annotated[str, Depends(get_access_token)],
    state: Annotated[State, Depends(get_state)],
    cache: Annotated[SpotifyCache, Depends(get_spotify_cache)],
    config: Annotated[SpotifyConfig, Depends(get_spotify_config)],
) -> SpotifyService:
    spotify = Spotify(
        auth=access_token, requests_session=_build_session_without_rate_limit_waits()
    )
    user_id = await _identify_user(spotify, access_token, cache)

    return SpotifyService(
        spotify=SpotifyClient(
            spotify=spotify,
            user_id=user_id,
            playlist_limit=config.playlist_limit,
            playlist_tracks_limit=config.playlist_tracks_limit,
            get_saved_tracks_limit=config.get_saved_tracks_limit,
            edit_saved_tracks_limit=config.edit_saved_tracks_limit,
            max_pagination_offset=config.max_pagination_offset,
        ),
        cache=cache,
        user_id=user_id,
        background_tasks=state.background_tasks,
        track_streams=state.track_streams,
    )


async def get_user_playlist(
    playlist_id: Annotated[str, Path(pattern=PlaylistIdRegex)],
    spotify: Annotated[SpotifyService, Depends(get_spotify_service)],
) -> Playlist:
    return await spotify.get_playlist(playlist_id)


def _build_session_without_rate_limit_waits() -> Session:
    retry = Retry(
        total=3,
        read=False,
        backoff_factor=0.3,
        status_forcelist=(500, 502, 503, 504),
        respect_retry_after_header=False,
        raise_on_status=False,
    )
    adapter = HTTPAdapter(max_retries=retry)
    session = Session()
    session.mount("http://", adapter)
    session.mount("https://", adapter)
    return session


async def _identify_user(
    spotify: Spotify, access_token: str, cache: SpotifyCache
) -> str:
    if user_id := await cache.get_user_id(access_token):
        return user_id

    try:
        user_data = cast(dict[str, Any], await asyncio.to_thread(spotify.me))
    except SpotifyException as e:
        if e.http_status in (401, 403):
            raise SessionExpiredError() from e
        raise

    user = CurrentUser.model_validate(user_data)
    await cache.set_user(user)
    await cache.set_user_id(access_token, user.id)
    return user.id
