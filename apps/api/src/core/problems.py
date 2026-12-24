from fastapi_problem.error import (
    BadRequestProblem,
    ForbiddenProblem,
    NotFoundProblem,
    ServerProblem,
    StatusProblem,
    UnauthorisedProblem,
)
from fastapi_problem.handler import StripExtrasPostHook, new_exception_handler

from src.settings import settings


class InvalidRedirectError(BadRequestProblem):
    title = "Redirect path is not relative."


class InvalidSwipesError(BadRequestProblem):
    title = "Swipe counts do not fit the playlist."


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


class LogoutFailedError(ServerProblem):
    title = "Session could not be ended."


eh = new_exception_handler(
    unhandled_wrappers={"429": RateLimitedError},
    post_hooks=[
        StripExtrasPostHook(
            mandatory_fields=["type", "title", "status"],
            include=["type:unhandled-exception"],
            enabled=not settings.app_debug,
        )
    ],
)
