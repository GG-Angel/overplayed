import heapq
import secrets
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Protocol
from urllib.parse import urljoin

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import AppConfig, QueueConfig
from src.database.schemas import AccessRequestRow, AccessStatus
from src.services.queue.errors import InvalidTokenError, UnknownUserError
from src.services.queue.models import (
    ActiveUserStatus,
    ConfirmationFailedStatus,
    EndedUserStatus,
    PendingUserStatus,
    QueuedUserStatus,
    QueueOverview,
    QueueUserStatus,
)
from src.services.queue.requests import (
    ADDITION_WINDOW,
    AccessRequestRepository,
    QueueSnapshot,
)


class UserValidator(Protocol):
    """Structural interface for checking that a Spotify user exists."""

    async def user_exists(self, email: str) -> bool: ...


class QueueService:
    """Service for requesting access and following a request through the queue."""

    def __init__(
        self,
        requests: AccessRequestRepository,
        user_validator: UserValidator,
        *,
        user_limit: int,
        daily_add_limit: int,
        access_duration: timedelta,
        verification_url_template: str,
        token_factory: Callable[[], str],
        now_factory: Callable[[], datetime],
    ):
        self._requests = requests
        self._user_validator = user_validator
        self._user_limit = user_limit
        self._daily_add_limit = daily_add_limit
        self._access_duration = access_duration
        self._verification_url_template = verification_url_template
        self._token_factory = token_factory
        self._now_factory = now_factory

    async def request_access(self, email: str) -> None:
        """Save a request and its verification email, unless one is already live."""
        email = email.lower()
        if not await self._user_validator.user_exists(email):
            raise UnknownUserError(f"{email} does not exist.")

        token = self._token_factory()
        await self._requests.request_access(
            email,
            token=token,
            email_variables={
                "email": email,
                "verification_url": self._verification_url_template.format(token=token),
            },
            now=self._now_factory(),
        )

    async def verify_access(self, token: str) -> str:
        """Queue the user behind a verification link and return their email."""
        email = await self._requests.queue_by_token(token, now=self._now_factory())
        if email is None:
            raise InvalidTokenError("Invalid or expired token.")
        return email

    async def get_user_status(self, email: str) -> QueueUserStatus | None:
        """Get the status of a user, or None if they never requested access."""
        request = await self._requests.get_by_email(email)
        if request is None:
            return None

        match request.status:
            case AccessStatus.PENDING if not self._is_link_expired(request):
                return PendingUserStatus()
            case AccessStatus.PENDING | AccessStatus.FAILED:
                return ConfirmationFailedStatus()
            case AccessStatus.QUEUED | AccessStatus.ACTIVATING:
                return await self._get_queued_status(request)
            case AccessStatus.ACTIVE if request.activated_at is not None:
                return ActiveUserStatus(
                    end_time=request.activated_at + self._access_duration
                )
            case AccessStatus.EXPIRED:
                return EndedUserStatus()
            case _:
                return None

    async def get_queue_overview(self) -> QueueOverview:
        """Get how full the queue is and when the next slot opens."""
        now = self._now_factory()
        snapshot = await self._requests.get_snapshot(now=now)

        overview = QueueOverview(
            num_active=len(snapshot.active_since),
            num_queued=snapshot.num_in_line,
            user_limit=self._user_limit,
            additions_left=max(
                0, self._daily_add_limit - len(snapshot.recent_addition_times)
            ),
            next_available_time=None,
        )

        if overview.open_slots == 0:
            overview.next_available_time = self._estimate_start_time(
                snapshot, overview.num_queued + 1, now=now
            )

        return overview

    async def _get_queued_status(self, request: AccessRequestRow) -> QueuedUserStatus:
        now = self._now_factory()
        position = await self._requests.get_position_in_line(request)
        snapshot = await self._requests.get_snapshot(now=now)
        start_time = self._estimate_start_time(snapshot, position, now=now)

        return QueuedUserStatus(
            position=position,
            start_time=start_time if start_time > now else None,
        )

    def _is_link_expired(self, request: AccessRequestRow) -> bool:
        return (
            request.token_expires_at is not None
            and request.token_expires_at <= self._now_factory()
        )

    def _estimate_start_time(
        self, snapshot: QueueSnapshot, position: int, *, now: datetime
    ) -> datetime:
        """Estimate when the user at a position gets a slot, within both limits."""
        end_times = sorted(
            since + self._access_duration for since in snapshot.active_since
        )
        slot_end_times = end_times[-self._user_limit :]
        num_free_slots = self._user_limit - len(slot_end_times)

        slot_opening_times = [now] * num_free_slots + slot_end_times
        heapq.heapify(slot_opening_times)
        addition_times = list(snapshot.recent_addition_times)

        start_time = now
        for _ in range(position):
            start_time = max(heapq.heappop(slot_opening_times), now)

            if len(addition_times) >= self._daily_add_limit:
                daily_limit_frees_at = (
                    addition_times[-self._daily_add_limit] + ADDITION_WINDOW
                )
                start_time = max(start_time, daily_limit_frees_at)

            heapq.heappush(slot_opening_times, start_time + self._access_duration)
            addition_times.append(start_time)

        return start_time


def build_queue_service(
    db_sessionmaker: async_sessionmaker[AsyncSession],
    user_validator: UserValidator,
    queue_config: QueueConfig,
    app_config: AppConfig,
) -> QueueService:
    """Build a QueueService wired to Postgres and its config."""
    return QueueService(
        AccessRequestRepository(db_sessionmaker),
        user_validator,
        user_limit=queue_config.user_limit,
        daily_add_limit=queue_config.daily_add_limit,
        access_duration=timedelta(seconds=queue_config.user_ttl),
        verification_url_template=urljoin(
            str(app_config.frontend_url), "/api/queue/verifications/{token}"
        ),
        token_factory=lambda: secrets.token_urlsafe(32),
        now_factory=lambda: datetime.now(UTC),
    )
