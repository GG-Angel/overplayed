from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import Depends
from redis.asyncio import ConnectionPool, Redis

from src.core.config import RedisConfig
from src.state import State, get_state


def build_redis_pool(config: RedisConfig) -> ConnectionPool:
    return ConnectionPool.from_url(
        str(config.url),
        decode_responses=True,
        max_connections=30,
    )


async def get_redis(
    state: Annotated[State, Depends(get_state)],
) -> AsyncGenerator[Redis]:
    redis = Redis(connection_pool=state.redis_pool)
    try:
        yield redis
    finally:
        await redis.aclose()
