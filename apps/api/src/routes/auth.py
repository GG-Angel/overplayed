import asyncio
from typing import Annotated, Any, cast
from urllib.parse import urljoin, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, Response, status
from fastapi.responses import RedirectResponse
from loguru import logger
from pydantic import HttpUrl
from spotipy import Spotify, SpotifyOAuth

from src.core.config import AppConfig, SpotifyConfig
from src.core.problems import (
    InvalidRedirectError,
    LogoutFailedError,
    SessionExpiredError,
    eh,
)
from src.routes.dependencies import rate_limit
from src.services.spotify.cache import SpotifyCache
from src.services.spotify.dependencies import (
    get_session_id,
    get_spotify_cache,
    get_spotify_service,
)
from src.services.spotify.models import CurrentUser, TokenInfo
from src.services.spotify.service import SpotifyService
from src.services.spotify.utils import build_session_info
from src.state import get_app_config, get_oauth, get_spotify_config

router = APIRouter()


@router.get(
    "/login",
    response_class=RedirectResponse,
    status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    response_description="Redirect to Spotify.",
    responses={400: eh.generate_swagger_response(InvalidRedirectError)},
    dependencies=[rate_limit("15/minute")],
)
def login(
    oauth: Annotated[SpotifyOAuth, Depends(get_oauth)],
    redirect_to: str = "/",
) -> RedirectResponse:
    """Redirects to the Spotify OAuth page for this application."""
    if not _is_valid_redirect_path(redirect_to):
        raise InvalidRedirectError()
    return RedirectResponse(url=oauth.get_authorize_url(state=redirect_to))


@router.get(
    "/callback",
    response_class=RedirectResponse,
    status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    response_description="Redirect to the frontend.",
    dependencies=[rate_limit("15/minute")],
)
async def oauth_callback(
    oauth: Annotated[SpotifyOAuth, Depends(get_oauth)],
    cache: Annotated[SpotifyCache, Depends(get_spotify_cache)],
    app: Annotated[AppConfig, Depends(get_app_config)],
    spotify_config: Annotated[SpotifyConfig, Depends(get_spotify_config)],
    code: str | None = None,
    error: str | None = None,
    state: str | None = None,
) -> RedirectResponse:
    """Exchanges the OAuth code for an access token and starts a new session."""

    def redirect_error() -> RedirectResponse:
        return RedirectResponse(
            urljoin(str(app.frontend_url), "/access?error=no_access")
        )

    redirect_to = state or "/"
    if error or not code or not _is_valid_redirect_path(redirect_to):
        return redirect_error()

    try:
        token_info = TokenInfo(**oauth.get_access_token(code, check_cache=False))
        spotify = Spotify(auth=token_info.access_token)
        user_data = cast(dict[str, Any], await asyncio.to_thread(spotify.current_user))
        user = CurrentUser(**user_data)
        session_info = build_session_info(user, token_info)
        session_id = await cache.create_session(session_info)
    except Exception as e:
        logger.error(f"Failed to log in user: {e!r}")
        return redirect_error()

    response = RedirectResponse(url=_build_redirect_url(app.frontend_url, redirect_to))
    response.set_cookie(
        key="session_id",
        value=session_id,
        httponly=True,
        samesite="lax",
        max_age=spotify_config.session_ttl,
        secure=not app.debug,
    )
    logger.info(f"Authorized user: {user.display_name}")
    return response


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        401: eh.generate_swagger_response(SessionExpiredError),
        500: eh.generate_swagger_response(LogoutFailedError),
    },
    dependencies=[rate_limit("15/minute")],
)
async def logout(
    response: Response,
    session_id: Annotated[str, Depends(get_session_id)],
    cache: Annotated[SpotifyCache, Depends(get_spotify_cache)],
    service: Annotated[SpotifyService, Depends(get_spotify_service)],
    app: Annotated[AppConfig, Depends(get_app_config)],
) -> None:
    """Revoke the session token and delete the cookie on the client."""
    try:
        user = await service.get_current_user()
        await cache.end_session(
            session_id=session_id, user_id=user.id, email=user.email
        )
    except Exception as e:
        logger.error(f"Failed to log out user: {e}")
        raise LogoutFailedError() from e

    response.delete_cookie(
        key="session_id",
        httponly=True,
        samesite="lax",
        secure=not app.debug,
    )


def _is_valid_redirect_path(path: str) -> bool:
    """Checks if the path is a valid relative path."""
    parsed = urlsplit(path)
    return (
        not parsed.scheme
        and not parsed.netloc
        and parsed.path.startswith("/")
        and not parsed.path.startswith("//")
    )


def _build_redirect_url(url: HttpUrl, path: str) -> str:
    """Builds a redirect URL confined to the frontend's origin."""
    parsed_url = urlsplit(str(url))
    parsed_path = urlsplit(path)
    return urlunsplit((parsed_url.scheme, parsed_url.netloc, parsed_path.path, "", ""))
