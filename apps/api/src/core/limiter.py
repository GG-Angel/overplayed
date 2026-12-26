from fastapi import Request
from limits import RateLimitItem
from limits.aio.storage import RedisStorage, Storage
from limits.aio.strategies import FixedWindowRateLimiter
from loguru import logger
from redis.exceptions import RedisError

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
        """Count the request, raising RateLimitedError if it is over the limit.

        Requests are allowed while Redis is unavailable.
        """
        if not self._enabled:
            return

        visitor_ip = request.client.host if request.client else "unknown"
        try:
            is_allowed = await self._limiter.hit(limit, visitor_ip, request.url.path)
        except RedisError as error:
            logger.warning(f"Allowing request without a rate limit check: {error}")
            return

        if not is_allowed:
            raise RateLimitedError(error_message or str(limit))


def build_rate_limiter(config: RedisConfig, *, enabled: bool) -> RateLimiter:
    """Build a RateLimiter that shares its counts through Redis."""
    storage = RedisStorage(
        f"async+{config.url}",
        implementation="redispy",
        key_prefix="rate_limits",
        socket_timeout=config.timeout,
        socket_connect_timeout=config.timeout,
    )
    return RateLimiter(storage, enabled=enabled)
