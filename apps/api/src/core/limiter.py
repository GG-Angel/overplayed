from fastapi import Request
from limits import RateLimitItem
from limits.aio.storage import RedisStorage, Storage
from limits.aio.strategies import FixedWindowRateLimiter

from src.core.config import RedisConfig
from src.core.problems import RateLimitedError


class RateLimiter:
    """Limits how often each visitor can request a URL."""

    def __init__(self, storage: Storage, *, enabled: bool):
        self._limiter = FixedWindowRateLimiter(storage)
        self._enabled = enabled

    async def check(
        self, request: Request, limit: RateLimitItem, error_message: str | None = None
    ) -> None:
        """Count the request, raising RateLimitedError if it is over the limit."""
        if not self._enabled:
            return

        visitor_ip = request.client.host if request.client else "unknown"
        is_allowed = await self._limiter.hit(limit, visitor_ip, request.url.path)

        if not is_allowed:
            raise RateLimitedError(error_message or str(limit))


def build_rate_limiter(config: RedisConfig, *, enabled: bool) -> RateLimiter:
    """Build a RateLimiter that shares its counts through Redis."""
    storage = RedisStorage(
        f"async+{config.url}",
        implementation="redispy",
        key_prefix="rate_limits",
    )
    return RateLimiter(storage, enabled=enabled)
