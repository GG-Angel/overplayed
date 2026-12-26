import asyncio

from fastapi import Request
from limits import parse
from redis.asyncio import Redis

from src.cache.client import RedisClient
from src.core.config import RedisConfig
from src.core.limiter import build_rate_limiter
from src.core.redis import build_redis_pool


async def test_commands_wait_for_a_free_connection(redis_config):
    pool = build_redis_pool(redis_config)
    async with Redis.from_pool(pool) as redis:
        replies = await asyncio.gather(*(redis.ping() for _ in range(100)))

    assert replies == [True] * 100


async def test_unresponsive_redis_fails_quickly(monkeypatch):
    async def never_reply(_reader, writer):
        await asyncio.sleep(3)
        writer.close()

    server = await asyncio.start_server(never_reply, "127.0.0.1", 0)
    monkeypatch.setenv("REDIS_HOST", "127.0.0.1")
    monkeypatch.setenv("REDIS_PORT", str(server.sockets[0].getsockname()[1]))
    config = RedisConfig()
    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": [],
            "query_string": b"",
        }
    )

    async with asyncio.timeout(2):
        async with Redis.from_pool(build_redis_pool(config)) as redis:
            assert await RedisClient(redis).get("key") is None
        await build_rate_limiter(config, enabled=True).check(request, parse("1/hour"))

    server.close()
