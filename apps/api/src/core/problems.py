from typing import cast

from fastapi import Request
from fastapi_problem.error import (
    BadRequestProblem,
    ForbiddenProblem,
    NotFoundProblem,
    Problem,
    StatusProblem,
    UnauthorisedProblem,
)
from fastapi_problem.handler import (
    ExceptionHandler,
    Handler,
    StripExtrasPostHook,
    new_exception_handler,
)
from spotipy import SpotifyException


class InvalidSwipesError(BadRequestProblem):
    title = "More tracks were cut than swiped."


class UnknownSpotifyUserError(BadRequestProblem):
    title = "No Spotify account uses this email."


class SessionExpiredError(UnauthorisedProblem):
    title = "Missing or expired session."


class TurnstileFailedError(ForbiddenProblem):
    title = "Turnstile verification failed."


class PlaylistNotFoundError(NotFoundProblem):
    title = "Playlist not found or not owned by the user."


class AccessNotRequestedError(NotFoundProblem):
    title = "Email has not requested access."


class RateLimitedError(StatusProblem):
    status = 429
    title = "Rate limit exceeded."


class SpotifyRateLimitedError(StatusProblem):
    status = 503
    title = "Spotify is limiting our requests."


def _convert_spotify_rate_limit(
    _eh: ExceptionHandler, _request: Request, error: SpotifyException
) -> Problem | None:
    return SpotifyRateLimitedError() if error.http_status == 429 else None


eh = new_exception_handler(
    handlers={SpotifyException: cast(Handler, _convert_spotify_rate_limit)},
    post_hooks=[
        StripExtrasPostHook(
            mandatory_fields=["type", "title", "status"],
            include=["type:unhandled-exception"],
            enabled=True,
        )
    ],
)
