import pytest
from httpx import ASGITransport, AsyncClient
from redis.asyncio import Redis

from src.core.limiter import build_rate_limiter
from src.routes.dependencies import rate_limit
from src.server import build_app
from src.state import get_rate_limiter

VISITOR_IP = "203.0.113.1"
OTHER_VISITOR_IP = "198.51.100.2"


@pytest.fixture
async def redis(redis_config):
    async with Redis.from_url(str(redis_config.url), decode_responses=True) as redis:
        await redis.flushdb()
        yield redis


def build_api_instance(redis_config, *, enabled=True):
    rate_limiter = build_rate_limiter(redis_config, enabled=enabled)

    app = build_app()
    app.dependency_overrides[get_rate_limiter] = lambda: rate_limiter

    @app.get("/limited", dependencies=[rate_limit("2/hour")])
    @app.get("/also-limited", dependencies=[rate_limit("2/hour")])
    def limited_route():
        pass

    return app


async def get_status(app, path="/limited", *, visitor_ip=VISITOR_IP):
    transport = ASGITransport(app, client=(visitor_ip, 1234))
    async with AsyncClient(transport=transport, base_url="http://api") as client:
        response = await client.get(path)
    return response.status_code


async def test_api_instances_share_a_limit(redis_config, redis):
    first_instance = build_api_instance(redis_config)
    second_instance = build_api_instance(redis_config)

    assert await get_status(first_instance) == 200
    assert await get_status(second_instance) == 200

    assert await get_status(first_instance) == 429
    assert await get_status(second_instance) == 429


async def test_each_visitor_and_url_has_its_own_limit(redis_config, redis):
    app = build_api_instance(redis_config)
    statuses = [await get_status(app) for _ in range(3)]

    assert statuses == [200, 200, 429]
    assert await get_status(app, visitor_ip=OTHER_VISITOR_IP) == 200
    assert await get_status(app, "/also-limited") == 200


async def test_counts_expire_with_their_limit(redis_config, redis):
    await get_status(build_api_instance(redis_config))

    [key] = await redis.keys("rate_limits:*")
    assert 0 < await redis.ttl(key) <= 60 * 60


async def test_limits_can_be_turned_off(redis_config, redis):
    app = build_api_instance(redis_config, enabled=False)
    statuses = [await get_status(app) for _ in range(3)]

    assert statuses == [200, 200, 200]


async def test_requests_are_allowed_when_redis_is_unreachable(unreachable_redis_config):
    app = build_api_instance(unreachable_redis_config)
    statuses = [await get_status(app) for _ in range(3)]

    assert statuses == [200, 200, 200]
