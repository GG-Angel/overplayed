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
from src.services.queue.requests import AccessRequestRepository
from src.services.queue.spotify.models import SpotifyUser

RECHECK_DELAY = 30.0

_UNFULFILLED_STATUSES = (
    AccessStatus.PENDING,
    AccessStatus.QUEUED,
    AccessStatus.FAILED,
)
_IN_LINE_STATUSES = (AccessStatus.QUEUED, AccessStatus.ACTIVATING)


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
        sessions: SessionTerminator,
        *,
        user_limit: int,
        daily_add_limit: int,
        access_duration: timedelta,
        poll_interval: float,
        now_factory: Callable[[], datetime],
    ):
        self._requests = requests
        self._spotify = spotify
        self._sessions = sessions
        self._user_limit = user_limit
        self._daily_add_limit = daily_add_limit
        self._access_duration = access_duration
        self._poll_interval = poll_interval
        self._deferral = timedelta(seconds=2 * poll_interval)
        self._now_factory = now_factory
        self._missing_last_cycle: set[str] = set()
        self._retried_additions: set[str] = set()

    async def run_cycle(self) -> float:
        """Reconcile, evict and fill once. Returns the seconds until the next cycle."""
        listed = await self._spotify.list_users()
        now = self._now_factory()
        rows = {
            row.email: row
            for row in await self._requests.get_tracked([user.email for user in listed])
        }
        listed_emails = {user.email for user in listed}
        unlisted = [row for row in rows.values() if row.email not in listed_emails]

        await self._reconcile_listed(listed, rows)
        await self._reconcile_unlisted(unlisted, now=now)
        await self._evict_listed(listed, now=now)
        await self._evict_unlisted(unlisted, now=now)
        return await self._fill(listed, now=now)

    async def _reconcile_listed(
        self, listed: list[SpotifyUser], rows: dict[str, AccessRequestRow]
    ) -> None:
        """Record who has access, and remove access left over from before a request."""
        newest_first = sorted(listed, key=lambda user: user.created_at, reverse=True)
        for user in newest_first:
            row = rows.get(user.email)
            if row is None:
                await self._requests.adopt(user)
            elif (
                row.status in _UNFULFILLED_STATUSES
                and user.created_at < row.requested_at
            ):
                await self._remove_from_spotify(user, listed)
            elif row.status != AccessStatus.ACTIVE:
                await self._requests.activate(
                    user,
                    from_status=row.status,
                    notify=row.status in _IN_LINE_STATUSES,
                    now=self._now_factory(),
                )
                self._retried_additions.discard(user.email)

    async def _reconcile_unlisted(
        self, unlisted: list[AccessRequestRow], *, now: datetime
    ) -> None:
        """Requeue additions that never happened, and expire users missing twice."""
        for row in unlisted:
            if row.status == AccessStatus.ACTIVATING:
                is_repeat = row.email in self._retried_additions
                await self._requests.requeue(
                    row.email,
                    next_attempt_at=now + self._deferral if is_repeat else None,
                )
                self._retried_additions.add(row.email)

        missing = {
            row.email
            for row in unlisted
            if row.status == AccessStatus.ACTIVE
            and not self._is_over(row.activated_at, now=now)
        }
        missing_twice = missing & self._missing_last_cycle
        for email in missing_twice:
            await self._requests.expire(email)
        self._missing_last_cycle = missing - missing_twice

    async def _evict_listed(self, listed: list[SpotifyUser], *, now: datetime) -> None:
        """Remove users whose time is over from Spotify, then end their access."""
        overdue = [user for user in listed if self._is_over(user.created_at, now=now)]
        for user in overdue:
            is_removed = await self._remove_from_spotify(user, listed)
            has_other_entry = any(other.email == user.email for other in listed)
            if is_removed and not has_other_entry:
                await self._end_access(user.email)

    async def _evict_unlisted(
        self, unlisted: list[AccessRequestRow], *, now: datetime
    ) -> None:
        """End the access of users whose time is over and who already left Spotify."""
        for row in unlisted:
            if row.status == AccessStatus.ACTIVE and self._is_over(
                row.activated_at, now=now
            ):
                await self._end_access(row.email)

    async def _fill(self, listed: list[SpotifyUser], *, now: datetime) -> float:
        """Add users from the queue until no slot is free or Spotify stops us."""
        listed_emails = [user.email for user in listed]
        unrecognized_errors = 0
        while unrecognized_errors < self._user_limit and (
            row := await self._requests.claim_next(
                listed=listed_emails,
                user_limit=self._user_limit,
                daily_add_limit=self._daily_add_limit,
                now=now,
            )
        ):
            try:
                user = await self._spotify.add_user(row.email)
            except SpotifyUnavailableError as e:
                logger.warning(f"Spotify is not accepting users, requeueing: {e}")
                await self._requests.requeue(row.email)
                return self._poll_interval
            except SpotifyUnrecognizedError as e:
                logger.warning(f"Failed to add user {row.email}, deferring: {e}")
                await self._requests.requeue(
                    row.email, next_attempt_at=now + self._deferral
                )
                unrecognized_errors += 1
                continue
            except SpotifyOutcomeUnknownError as e:
                logger.warning(f"Unknown whether {row.email} was added: {e}")
                return RECHECK_DELAY
            await self._requests.activate(
                user,
                from_status=AccessStatus.ACTIVATING,
                notify=True,
                now=self._now_factory(),
            )
            self._retried_additions.discard(row.email)
        return self._poll_interval

    async def _remove_from_spotify(
        self, user: SpotifyUser, listed: list[SpotifyUser]
    ) -> bool:
        """Remove a user from Spotify and, if that worked, from the working list."""
        try:
            await self._spotify.remove_user(user.id)
        except Exception as e:
            logger.warning(f"Failed to remove user {user.email}, skipping: {e}")
            return False
        listed.remove(user)
        return True

    async def _end_access(self, email: str) -> None:
        """End the sessions of a user who left Spotify, then expire their request."""
        try:
            await self._sessions.end_all_sessions(email)
            await self._requests.expire(email)
        except Exception as e:
            logger.warning(f"Failed to end access of {email}, skipping: {e}")

    def _is_over(self, since: datetime | None, *, now: datetime) -> bool:
        return since is not None and since + self._access_duration <= now
