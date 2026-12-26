from typing import Annotated

from fastapi import Depends, Request, params
from limits import parse

from src.core.limiter import RateLimiter
from src.state import get_rate_limiter


def rate_limit(limit: str, error_message: str | None = None) -> params.Depends:
    """Build a route dependency that enforces a limit such as "5/hour"."""
    parsed_limit = parse(limit)

    async def check_rate_limit(
        request: Request,
        rate_limiter: Annotated[RateLimiter, Depends(get_rate_limiter)],
    ) -> None:
        await rate_limiter.check(request, parsed_limit, error_message)

    return Depends(check_rate_limit)
