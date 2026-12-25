from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Protocol

from loguru import logger

from src.database.schemas import AccessRequestRow, AccessStatus
from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
    SpotifyUnavailableError,
    SpotifyUnrecognizedError,
)
from src.services.queue.requests import IN_LINE_STATUSES, AccessRequestRepository
from src.services.queue.spotify.models import SpotifyUser

_UNFULFILLED_STATUSES = (
    AccessStatus.PENDING,
    AccessStatus.QUEUED,
    AccessStatus.FAILED,
)


class SpotifyUserDirectory(Protocol):
    """Structural interface for the users of the Spotify app."""

    async def list_users(self) -> list[SpotifyUser]: ...

    async def add_user(self, email: str) -> SpotifyUser: ...

    async def remove_user(self, user_id: str) -> None: ...


class SessionTerminator(Protocol):
    """Structural interface for ending a user's sessions."""

    async def end_all_sessions(self, email: str) -> None: ...


class QueueProcessor:
    """Keeps access requests and the users of the Spotify app in step."""

    def __init__(
        self,
        requests: AccessRequestRepository,
        spotify: SpotifyUserDirectory,
        session_terminator: SessionTerminator,
        *,
        user_limit: int,
        daily_add_limit: int,
        access_duration: timedelta,
        poll_interval: float,
        recheck_delay: float,
        now_factory: Callable[[], datetime],
    ):
        self._requests = requests
        self._spotify = spotify
        self._session_terminator = session_terminator
        self._user_limit = user_limit
        self._daily_add_limit = daily_add_limit
        self._access_duration = access_duration
        self._poll_interval = poll_interval
        self._recheck_delay = recheck_delay
        self._unrecognized_error_deferral = timedelta(seconds=2 * poll_interval)
        self._now_factory = now_factory

    async def run_cycle(self) -> float:
        """Reconcile, evict and fill once. Returns the seconds until the next cycle."""
        users_on_spotify = await self._spotify.list_users()
        now = self._now_factory()
        logger.info(
            f"Running the queue with {len(users_on_spotify)} of "
            f"{self._user_limit} slots taken"
        )

        emails_on_spotify = {user.email for user in users_on_spotify}
        requests = await self._requests.get_by_emails_or_holding_slot(emails_on_spotify)
        requests_by_email = {request.email: request for request in requests}
        requests_missing_from_spotify = [
            request for request in requests if request.email not in emails_on_spotify
        ]

        await self._reconcile_users_on_spotify(users_on_spotify, requests_by_email)
        await self._reconcile_missing_from_spotify(requests_missing_from_spotify)
        await self._evict_overdue_users(users_on_spotify, now=now)
        return await self._fill_open_slots(users_on_spotify, now=now)

    async def _reconcile_users_on_spotify(
        self,
        users_on_spotify: list[SpotifyUser],
        requests_by_email: dict[str, AccessRequestRow],
    ) -> None:
        """Record who has access, and remove access left over from before a request."""
        for user in users_on_spotify.copy():
            request = requests_by_email.get(user.email)

            if request is None:
                await self._requests.adopt(user)
            elif _is_leftover_access(user, request):
                await self._remove_from_spotify(user, users_on_spotify)
            elif request.status != AccessStatus.ACTIVE:
                await self._requests.activate(
                    user,
                    from_status=request.status,
                    send_onboarded_email=request.status in IN_LINE_STATUSES,
                    now=self._now_factory(),
                )

    async def _reconcile_missing_from_spotify(
        self, requests: list[AccessRequestRow]
    ) -> None:
        """Requeue additions that never happened, and end access that is gone."""
        for request in requests:
            if request.status == AccessStatus.ACTIVATING:
                await self._requests.requeue(request.email)
            else:
                await self._end_access(request.email)

    async def _evict_overdue_users(
        self, users_on_spotify: list[SpotifyUser], *, now: datetime
    ) -> None:
        """Remove users whose time is over from Spotify, then end their access."""
        overdue_users = [
            user
            for user in users_on_spotify
            if user.created_at + self._access_duration <= now
        ]

        for user in overdue_users:
            if await self._remove_from_spotify(user, users_on_spotify):
                await self._end_access(user.email)

    async def _fill_open_slots(
        self, users_on_spotify: list[SpotifyUser], *, now: datetime
    ) -> float:
        """Add users from the queue until no slot is free or Spotify stops us.

        Returns the seconds until the next cycle.
        """
        emails_on_spotify = [user.email for user in users_on_spotify]
        num_unrecognized_errors = 0

        while num_unrecognized_errors < self._user_limit:
            request = await self._requests.claim_next(
                emails_on_spotify=emails_on_spotify,
                user_limit=self._user_limit,
                daily_add_limit=self._daily_add_limit,
                now=now,
            )
            if request is None:
                break

            try:
                user = await self._spotify.add_user(request.email)
            except SpotifyUnavailableError:
                logger.exception("Spotify is not accepting users, requeueing")
                await self._requests.requeue(request.email)
                break
            except SpotifyUnrecognizedError as e:
                logger.warning(f"Failed to add user {request.email}, deferring: {e}")
                await self._requests.requeue(
                    request.email,
                    next_attempt_at=now + self._unrecognized_error_deferral,
                )
                num_unrecognized_errors += 1
                continue
            except SpotifyOutcomeUnknownError:
                logger.exception(f"Unknown whether {request.email} was added")
                return self._recheck_delay

            await self._requests.activate(
                user,
                from_status=AccessStatus.ACTIVATING,
                send_onboarded_email=True,
                now=self._now_factory(),
            )

        return self._poll_interval

    async def _remove_from_spotify(
        self, user: SpotifyUser, users_on_spotify: list[SpotifyUser]
    ) -> bool:
        """Remove a user from Spotify and, if that worked, from the given list."""
        try:
            await self._spotify.remove_user(user.id)
        except Exception:
            logger.exception(f"Failed to remove user {user.email}, skipping")
            return False

        users_on_spotify.remove(user)
        return True

    async def _end_access(self, email: str) -> None:
        """End the sessions of a user who left Spotify, then expire their request."""
        try:
            await self._session_terminator.end_all_sessions(email)
            await self._requests.expire(email)
        except Exception:
            logger.exception(f"Failed to end access of {email}, skipping")


def _is_leftover_access(user: SpotifyUser, request: AccessRequestRow) -> bool:
    """Whether a user was added to Spotify before making their current request."""
    return (
        request.status in _UNFULFILLED_STATUSES
        and user.created_at < request.requested_at
    )
