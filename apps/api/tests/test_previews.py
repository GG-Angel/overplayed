import time

import pytest
from aiohttp import ClientResponseError, ClientSession, web

from src.cache.client import RedisClient
from src.services.previews.cache import DeezerCache
from src.services.previews.client import DeezerClient, DeezerError
from src.services.previews.models import TrackPreview
from src.services.previews.service import DeezerService
from tests.helpers import build_preview_url, run_server

ISRC = "USABC1234567"
FOUND_TTL = 100
MISSING_TTL = 200


class FakeDeezer:
    def __init__(self):
        self.received_isrcs = []
        self.track = {}
        self.status = 200

    async def get_track(self, request):
        self.received_isrcs.append(request.match_info["isrc"])
        return web.json_response(self.track, status=self.status)


@pytest.fixture
def deezer():
    return FakeDeezer()


@pytest.fixture
async def service(deezer, redis_client):
    routes = [web.get("/track/isrc:{isrc}", deezer.get_track)]
    async with run_server(routes) as server_url, ClientSession() as http_session:
        client = DeezerClient(http_session)
        client.base_url = server_url
        cache = DeezerCache(
            RedisClient(redis_client),
            ttl_previews_hit=FOUND_TTL,
            ttl_previews_miss=MISSING_TTL,
        )
        yield DeezerService(client, cache)


async def get_cached_seconds(redis_client):
    [seconds] = await redis_client.httl("previews", ISRC)
    return seconds


async def test_preview_says_when_it_expires(deezer, service):
    expires_at = int(time.time()) + 600
    preview_url = build_preview_url(expires_at)
    deezer.track = {"preview": preview_url}

    preview = await service.get_track_preview(ISRC)

    assert str(preview.url) == preview_url
    assert preview.expires_at == expires_at
    assert preview.expires_in == pytest.approx(600, abs=10)


async def test_found_preview_is_cached(deezer, service, redis_client):
    deezer.track = {"preview": build_preview_url(int(time.time()) + 600)}

    first = await service.get_track_preview(ISRC)
    second = await service.get_track_preview(ISRC)

    assert second.url == first.url
    assert deezer.received_isrcs == [ISRC]
    assert await get_cached_seconds(redis_client) == pytest.approx(FOUND_TTL, abs=10)


@pytest.mark.parametrize(
    "track",
    [{"error": {"code": 800}}, {"preview": ""}],
    ids=["unknown track", "track without a preview"],
)
async def test_missing_preview_is_cached(deezer, service, redis_client, track):
    deezer.track = track

    first = await service.get_track_preview(ISRC)
    second = await service.get_track_preview(ISRC)

    assert first == second == TrackPreview(isrc=ISRC, url=None)
    assert deezer.received_isrcs == [ISRC]
    assert await get_cached_seconds(redis_client) == pytest.approx(MISSING_TTL, abs=10)


@pytest.mark.parametrize(
    ("status", "body", "expected_error"),
    [(500, {}, ClientResponseError), (200, {"error": {"code": 4}}, DeezerError)],
    ids=["server error", "quota exceeded"],
)
async def test_deezer_failure_is_not_cached(
    deezer, service, redis_client, status, body, expected_error
):
    deezer.status = status
    deezer.track = body

    with pytest.raises(expected_error):
        await service.get_track_preview(ISRC)

    assert await redis_client.keys() == []
