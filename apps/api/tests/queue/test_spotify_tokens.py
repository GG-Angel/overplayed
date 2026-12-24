from datetime import timedelta

import pytest
from aiohttp import ClientResponseError, ClientSession, web
from aiohttp.test_utils import TestServer
from cryptography.fernet import Fernet
from sqlalchemy import select

from src.database.schemas import SpotifyCredentialRow
from src.services.queue.spotify.tokens import SpotifyTokenProvider
from tests.queue.helpers import NOW

FERNET = Fernet(Fernet.generate_key())


class Env:
    def __init__(self, sessions, http: ClientSession):
        self.sessions = sessions
        self.now = NOW
        self.token_url = ""
        self.received: list[dict[str, str]] = []
        self.status = 200
        self._http = http

    async def renew(self, request: web.Request) -> web.Response:
        self.received.append({k: str(v) for k, v in (await request.post()).items()})
        count = len(self.received)
        return web.json_response(
            {
                "access_token": f"access-{count}",
                "refresh_token": f"refresh-{count}",
                "expires_in": 3600,
            },
            status=self.status,
        )

    def new_provider(self) -> SpotifyTokenProvider:
        return SpotifyTokenProvider(
            self._http,
            self.sessions,
            FERNET,
            auth_client_id="auth-client-id",
            initial_refresh_token="initial",
            renewal_lead_time=timedelta(minutes=1),
            now_factory=lambda: self.now,
            token_url=self.token_url,
        )

    async def stored(self) -> list[str]:
        async with self.sessions() as session:
            return list(
                await session.scalars(select(SpotifyCredentialRow.refresh_token))
            )


@pytest.fixture
async def env(sessions):
    async with ClientSession() as http:
        env = Env(sessions, http)
        app = web.Application()
        app.router.add_post("/token", env.renew)
        async with TestServer(app) as server:
            env.token_url = str(server.make_url("/token"))
            yield env


async def test_first_renewal_uses_the_configured_token(env):
    assert await env.new_provider().get_access_token() == "access-1"
    assert env.received == [
        {
            "grant_type": "refresh_token",
            "refresh_token": "initial",
            "client_id": "auth-client-id",
        }
    ]


async def test_refresh_token_is_stored_encrypted(env):
    await env.new_provider().get_access_token()
    [stored] = await env.stored()
    assert stored != "refresh-1"
    assert FERNET.decrypt(stored).decode() == "refresh-1"


async def test_access_token_is_reused_until_just_before_it_expires(env):
    provider = env.new_provider()
    await provider.get_access_token()
    env.now += timedelta(seconds=3539)
    assert await provider.get_access_token() == "access-1"
    env.now += timedelta(seconds=1)
    assert await provider.get_access_token() == "access-2"
    assert env.received[1]["refresh_token"] == "refresh-1"
    [stored] = await env.stored()
    assert FERNET.decrypt(stored).decode() == "refresh-2"


async def test_restart_continues_from_the_stored_token(env):
    await env.new_provider().get_access_token()
    assert await env.new_provider().get_access_token() == "access-2"
    assert env.received[1]["refresh_token"] == "refresh-1"


async def test_failed_renewal_keeps_the_stored_token(env):
    await env.new_provider().get_access_token()
    provider = env.new_provider()
    env.status = 503
    with pytest.raises(ClientResponseError):
        await provider.get_access_token()
    env.status = 200
    await provider.get_access_token()
    assert [r["refresh_token"] for r in env.received] == [
        "initial",
        "refresh-1",
        "refresh-1",
    ]
