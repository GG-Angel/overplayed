from typing import Annotated
from urllib.parse import urlencode, urljoin

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import RedirectResponse
from limits import RateLimitItemPerHour
from loguru import logger
from pydantic import EmailStr

from src.core.config import AppConfig
from src.core.limiter import RateLimiter
from src.core.problems import (
    AccessNotRequestedError,
    RateLimitedError,
    TurnstileFailedError,
    UnknownSpotifyUserError,
    eh,
)
from src.routes.dependencies import rate_limit
from src.routes.schemas import (
    AccessEndedResponse,
    AccessStatusResponse,
    ActiveUserStatusResponse,
    ConfirmationFailedResponse,
    ConfirmationPendingResponse,
    QueuedUserStatusResponse,
    QueueOverviewResponse,
)
from src.services.queue import QueueService
from src.services.queue.dependencies import get_queue_service, get_turnstile_verifier
from src.services.queue.errors import InvalidTokenError, UnknownUserError
from src.services.queue.models import AccessRequest, QueueUserStatus
from src.services.turnstile import TurnstileVerifier
from src.state import get_app_config, get_rate_limiter

_VERIFICATION_LIMIT = RateLimitItemPerHour(5)

router = APIRouter()


@router.get("/overview", dependencies=[rate_limit("60/minute")])
async def get_queue_overview(
    queue_service: Annotated[QueueService, Depends(get_queue_service)],
) -> QueueOverviewResponse:
    overview = await queue_service.get_queue_overview()

    return QueueOverviewResponse(
        total_slots=overview.user_limit,
        filled_slots=overview.filled_slots,
        open_slots=overview.open_slots,
        num_waiting=overview.num_waiting,
        next_available_time=overview.next_available_time,
    )


@router.get(
    "/users/{email}",
    responses={404: eh.generate_swagger_response(AccessNotRequestedError)},
    dependencies=[rate_limit("60/minute")],
)
async def get_access_status(
    email: EmailStr,
    queue_service: Annotated[QueueService, Depends(get_queue_service)],
) -> AccessStatusResponse:
    user_status = await queue_service.get_user_status(email)
    if user_status is None:
        raise AccessNotRequestedError(f"{email} has not been registered.")

    return _build_status_response(email, user_status)


@router.post(
    "/requests",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        400: eh.generate_swagger_response(UnknownSpotifyUserError),
        403: eh.generate_swagger_response(TurnstileFailedError),
    },
    dependencies=[
        rate_limit(
            "5/hour",
            error_message="You've sent too many requests. Please try again in an hour.",
        )
    ],
)
async def request_access(
    request: Request,
    access_request: AccessRequest,
    queue_service: Annotated[QueueService, Depends(get_queue_service)],
    turnstile_verifier: Annotated[TurnstileVerifier, Depends(get_turnstile_verifier)],
) -> None:
    await turnstile_verifier.validate_request(request, access_request)

    try:
        await queue_service.request_access(access_request.email)
    except UnknownUserError as e:
        raise UnknownSpotifyUserError(
            f"Spotify user with email {access_request.email} does not exist."
        ) from e


@router.get(
    "/verifications/{token}",
    response_class=RedirectResponse,
    status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    response_description="Redirect to the access page.",
)
async def verify_email(
    request: Request,
    token: str,
    queue_service: Annotated[QueueService, Depends(get_queue_service)],
    app_config: Annotated[AppConfig, Depends(get_app_config)],
    rate_limiter: Annotated[RateLimiter, Depends(get_rate_limiter)],
) -> RedirectResponse:
    """Verify a one-time token and enqueue the user if valid."""
    try:
        await rate_limiter.check(request, _VERIFICATION_LIMIT)
        email = await queue_service.verify_access(token)
    except RateLimitedError:
        return _redirect_to_access_page(app_config, error="rate_limited")
    except InvalidTokenError as e:
        logger.info(f"Rejected verification token: {e}")
        return _redirect_to_access_page(app_config, error="invalid_token")
    except Exception as e:
        logger.error(f"Failed to verify token: {e}")
        return _redirect_to_access_page(app_config, error="verification_failed")

    return _redirect_to_access_page(app_config, email=email)


def _build_status_response(
    email: str, user_status: QueueUserStatus
) -> AccessStatusResponse:
    match user_status.status:
        case "active":
            return ActiveUserStatusResponse(
                email=email, estimated_end_time=user_status.end_time
            )
        case "in_queue":
            return QueuedUserStatusResponse(
                email=email,
                position_in_queue=user_status.position,
                estimated_start_time=user_status.start_time,
            )
        case "confirmation_pending":
            return ConfirmationPendingResponse(email=email)
        case "confirmation_failed":
            return ConfirmationFailedResponse(email=email)
        case "access_ended":
            return AccessEndedResponse(email=email)


def _redirect_to_access_page(
    app_config: AppConfig, **query_params: str
) -> RedirectResponse:
    """Redirect to the frontend access page with the given query parameters."""
    path = f"/access?{urlencode(query_params)}"
    return RedirectResponse(url=urljoin(str(app_config.frontend_url), path))
