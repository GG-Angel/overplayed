import asyncio

from redis.asyncio import Redis

from src.core.redis import build_redis_pool


async def test_commands_wait_for_a_free_connection(redis_config):
    pool = build_redis_pool(redis_config)
    async with Redis.from_pool(pool) as redis:
        replies = await asyncio.gather(*(redis.ping() for _ in range(100)))

    assert replies == [True] * 100
