from collections.abc import AsyncGenerator, Mapping
from contextlib import asynccontextmanager
from typing import Annotated, cast

from fastapi import Depends
from loguru import logger
from redis.asyncio import Redis
from redis.exceptions import RedisError
from redis.typing import EncodableT, FieldT

from src.core.redis import get_redis


@asynccontextmanager
async def _ignore_redis_errors() -> AsyncGenerator[None]:
    """Keeps requests working without the cache when Redis is unavailable."""
    try:
        yield
    except RedisError as error:
        logger.warning(f"Continuing without the cache: {error}")


class RedisClient:
    def __init__(self, redis: Redis):
        self.redis = redis

    @_ignore_redis_errors()
    async def get(self, key: str) -> str | None:
        return cast(str | None, await self.redis.get(key))

    @_ignore_redis_errors()
    async def set(self, key: str, value: str, ttl: int) -> None:
        await self.redis.set(key, value, ex=ttl)

    @_ignore_redis_errors()
    async def hget(self, key: str, field: str) -> str | None:
        return cast(str | None, await self.redis.hget(key, field))

    @_ignore_redis_errors()
    async def hgetall(self, key: str) -> dict[str, str] | None:
        return cast(dict[str, str], await self.redis.hgetall(key)) or None

    @_ignore_redis_errors()
    async def hset(self, key: str, field: str, value: str, ttl: int) -> None:
        await self.redis.hsetex(key, field, value, ex=ttl)

    @_ignore_redis_errors()
    async def hsetall(self, key: str, mapping: Mapping[str, str], ttl: int) -> None:
        async with self.redis.pipeline() as pipe:
            pipe.delete(key)
            pipe.hsetex(key, mapping=cast(Mapping[FieldT, EncodableT], mapping), ex=ttl)
            await pipe.execute()

    @_ignore_redis_errors()
    async def delete(self, key: str) -> None:
        await self.redis.delete(key)

    @staticmethod
    def key(*parts: str) -> str:
        return ":".join(parts)


def get_redis_client(redis: Annotated[Redis, Depends(get_redis)]) -> RedisClient:
    return RedisClient(redis=redis)
