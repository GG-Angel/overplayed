from typing import Annotated
from urllib.parse import urlencode, urljoin

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import RedirectResponse
from loguru import logger
from pydantic import EmailStr

from src.core.config import AppConfig
from src.core.limiter import limiter
from src.core.problems import (
    AccessNotRequestedError,
    TurnstileFailedError,
    UnknownSpotifyUserError,
    eh,
)
from src.routes.schemas import (
    AccessStatusResponse,
    ActiveUserStatusResponse,
    ConfirmationPendingResponse,
    QueuedUserStatusResponse,
    QueueOverviewResponse,
)
from src.services.queue import QueueService
from src.services.queue.dependencies import get_queue_service, get_turnstile_verifier
from src.services.queue.errors import InvalidTokenError, UnknownUserError
from src.services.queue.models import AccessRequest
from src.services.turnstile import TurnstileVerifier
from src.state import get_app_config

router = APIRouter()


def access_redirect(app: AppConfig, **params: str) -> RedirectResponse:
    """Redirect to the frontend access page with the given query parameters."""
    return RedirectResponse(
        url=urljoin(str(app.frontend_url), f"/access?{urlencode(params)}")
    )


@router.get("/overview")
@limiter.limit("60/minute")
async def get_queue_overview(
    request: Request,
    service: Annotated[QueueService, Depends(get_queue_service)],
) -> QueueOverviewResponse:
    overview = await service.get_queue_overview()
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
)
@limiter.limit("60/minute")
async def get_access_status(
    request: Request,
    email: EmailStr,
    service: Annotated[QueueService, Depends(get_queue_service)],
) -> AccessStatusResponse:
    user_status = await service.get_user_status(email)
    if user_status is None:
        raise AccessNotRequestedError(f"{email} has not been registered.")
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


@router.post(
    "/requests",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        400: eh.generate_swagger_response(UnknownSpotifyUserError),
        403: eh.generate_swagger_response(TurnstileFailedError),
    },
)
@limiter.limit("5/hour")
async def request_access(
    request: Request,
    form: AccessRequest,
    service: Annotated[QueueService, Depends(get_queue_service)],
    turnstile: Annotated[TurnstileVerifier, Depends(get_turnstile_verifier)],
) -> None:
    await turnstile.validate_request(request, form)
    try:
        await service.register_user(form.email)
    except UnknownUserError as e:
        raise UnknownSpotifyUserError(
            f"Spotify user with email {form.email} does not exist."
        ) from e


@router.get(
    "/verifications/{token}",
    response_class=RedirectResponse,
    status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    response_description="Redirect to the access page.",
)
@limiter.limit("5/hour")
async def verify_email(
    request: Request,
    token: str,
    service: Annotated[QueueService, Depends(get_queue_service)],
    app: Annotated[AppConfig, Depends(get_app_config)],
) -> RedirectResponse:
    """Verify a one-time token and enqueue the user if valid."""
    try:
        email = await service.verify_and_enqueue_user(token)
    except InvalidTokenError as e:
        logger.info(f"Rejected verification token: {e}")
        return access_redirect(app, error="invalid_token")
    except UnknownUserError as e:
        logger.info(f"Rejected verified user: {e}")
        return access_redirect(app, error="unknown_user")
    except Exception as e:
        logger.error(f"Failed to verify token: {e}")
        return access_redirect(app, error="verification_failed")
    return access_redirect(app, email=email)
