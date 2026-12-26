import asyncio
from hashlib import sha256
from types import SimpleNamespace

import pytest
from aiohttp import web
from httpx import ASGITransport, AsyncClient
from limits.aio.storage import MemoryStorage
from spotipy import Spotify, SpotifyException

from src.core.config import SpotifyConfig
from src.core.limiter import RateLimiter
from src.core.redis import get_redis
from src.server import build_app
from src.services.spotify import dependencies
from src.state import get_rate_limiter, get_spotify_config, get_state
from tests.helpers import USER, run_server


class FakeSpotifyAccounts:
    def __init__(self):
        self.user_ids = {"secret-token": "user", "other-token": "other-user"}
        self.error_status = None
        self.created_clients = 0
        self.me_calls = 0

    def client(self, auth, requests_session):
        self.created_clients += 1
        return SimpleNamespace(me=lambda: self._me(auth))

    def _me(self, access_token):
        self.me_calls += 1
        if self.error_status:
            raise SpotifyException(self.error_status, -1, "error")
        user_id = self.user_ids[access_token]
        return {
            "id": user_id,
            "uri": f"spotify:user:{user_id}",
            "display_name": user_id,
            "email": f"{user_id}@x.com",
            "external_urls": {"spotify": f"https://open.spotify.com/user/{user_id}"},
            "images": [],
        }


@pytest.fixture
def spotify(monkeypatch):
    accounts = FakeSpotifyAccounts()
    monkeypatch.setattr(dependencies, "Spotify", accounts.client)
    return accounts


class FakeSpotifyServer:
    def __init__(self):
        self.failures = []
        self.received_requests = 0

    async def get_me(self, _request):
        self.received_requests += 1
        if self.failures:
            return self.failures.pop(0)
        return web.json_response(USER)


@pytest.fixture
async def spotify_server(monkeypatch):
    server = FakeSpotifyServer()

    def build_spotify(**kwargs):
        spotify = Spotify(**kwargs)
        spotify.prefix = f"{server_url}/"
        return spotify

    async with run_server([web.get("/me/", server.get_me)]) as server_url:
        monkeypatch.setattr(dependencies, "Spotify", build_spotify)
        yield server


@pytest.fixture
async def client(redis_client):
    rate_limiter = RateLimiter(MemoryStorage(), enabled=False)
    state = SimpleNamespace(background_tasks=set(), track_streams={})
    config = SpotifyConfig()

    app = build_app()
    app.dependency_overrides = {
        get_redis: lambda: redis_client,
        get_state: lambda: state,
        get_spotify_config: lambda: config,
        get_rate_limiter: lambda: rate_limiter,
    }

    transport = ASGITransport(app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://api") as client:
        yield client


async def get_me(client, authorization="Bearer secret-token"):
    headers = {"Authorization": authorization} if authorization else {}
    return await client.get("/api/users/me", headers=headers)


@pytest.mark.parametrize("authorization", [None, "Bearer", "Bearer ", "Basic abc"])
async def test_requests_without_a_bearer_token_are_unauthorized(
    client, spotify, authorization
):
    response = await get_me(client, authorization)

    assert response.status_code == 401
    assert response.json()["title"] == "Missing or expired session."
    assert spotify.created_clients == 0


async def test_the_token_owner_is_looked_up_once(client, spotify):
    responses = [await get_me(client) for _ in range(2)]

    assert [response.status_code for response in responses] == [200, 200]
    assert [response.json()["id"] for response in responses] == ["user", "user"]
    assert spotify.me_calls == 1


async def test_tokens_are_not_stored_in_redis(client, spotify, redis_client):
    await get_me(client)

    keys = await redis_client.keys()
    values = [
        await redis_client.get(key)
        for key in keys
        if await redis_client.type(key) == "string"
    ]
    assert not [text for text in keys + values if "secret-token" in text]

    digest = sha256(b"secret-token").hexdigest()
    [token_key] = [key for key in keys if digest in key]
    assert 1 <= await redis_client.ttl(token_key) <= 600


async def test_each_token_has_its_own_identity(client, spotify):
    first = await get_me(client, "Bearer secret-token")
    second = await get_me(client, "Bearer other-token")

    assert first.json()["id"] == "user"
    assert second.json()["id"] == "other-user"


@pytest.mark.parametrize("error_status", [401, 403])
async def test_rejected_tokens_are_unauthorized(
    client, spotify, redis_client, error_status
):
    spotify.error_status = error_status

    response = await get_me(client)

    assert response.status_code == 401
    assert response.json()["title"] == "Missing or expired session."
    assert await redis_client.keys() == []


async def test_other_spotify_errors_are_not_unauthorized(client, spotify, redis_client):
    spotify.error_status = 500

    response = await get_me(client)

    assert response.status_code == 500
    assert spotify.me_calls == 1
    assert await redis_client.keys() == []


async def test_spotify_rate_limits_fail_without_waiting(client, spotify_server):
    spotify_server.failures = [web.Response(status=429, headers={"Retry-After": "30"})]

    async with asyncio.timeout(5):
        response = await get_me(client)

    assert response.status_code == 503
    assert response.json()["title"] == "Spotify is limiting our requests."
    assert spotify_server.received_requests == 1


async def test_brief_spotify_failures_are_retried(client, spotify_server):
    spotify_server.failures = [web.Response(status=503)]

    response = await get_me(client)

    assert response.status_code == 200
    assert spotify_server.received_requests == 2
