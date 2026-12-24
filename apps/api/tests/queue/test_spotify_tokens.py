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


class TokenEnv:
    def __init__(self, db_sessionmaker, http_session: ClientSession):
        self.db_sessionmaker = db_sessionmaker
        self.now = NOW
        self.token_url = ""
        self.received_forms: list[dict[str, str]] = []
        self.response_status = 200
        self._http_session = http_session

    async def handle_renewal(self, request: web.Request) -> web.Response:
        self.received_forms.append(
            {name: str(value) for name, value in (await request.post()).items()}
        )
        num_renewals = len(self.received_forms)
        return web.json_response(
            {
                "access_token": f"access-{num_renewals}",
                "refresh_token": f"refresh-{num_renewals}",
                "expires_in": 3600,
            },
            status=self.response_status,
        )

    def build_provider(self) -> SpotifyTokenProvider:
        return SpotifyTokenProvider(
            self._http_session,
            self.db_sessionmaker,
            FERNET,
            auth_client_id="auth-client-id",
            initial_refresh_token="initial",
            renewal_lead_time=timedelta(minutes=1),
            now_factory=lambda: self.now,
            token_url=self.token_url,
        )

    async def get_stored_refresh_tokens(self) -> list[str]:
        async with self.db_sessionmaker() as db_session:
            return list(
                await db_session.scalars(select(SpotifyCredentialRow.refresh_token))
            )


@pytest.fixture
async def env(db_sessionmaker):
    async with ClientSession() as http_session:
        env = TokenEnv(db_sessionmaker, http_session)
        app = web.Application()
        app.router.add_post("/token", env.handle_renewal)
        async with TestServer(app) as server:
            env.token_url = str(server.make_url("/token"))
            yield env


async def test_first_renewal_uses_the_configured_token(env):
    assert await env.build_provider().get_access_token() == "access-1"
    assert env.received_forms == [
        {
            "grant_type": "refresh_token",
            "refresh_token": "initial",
            "client_id": "auth-client-id",
        }
    ]


async def test_refresh_token_is_stored_encrypted(env):
    await env.build_provider().get_access_token()
    [stored_token] = await env.get_stored_refresh_tokens()

    assert stored_token != "refresh-1"
    assert FERNET.decrypt(stored_token).decode() == "refresh-1"


async def test_access_token_is_reused_until_just_before_it_expires(env):
    provider = env.build_provider()
    await provider.get_access_token()
    env.now += timedelta(seconds=3539)

    assert await provider.get_access_token() == "access-1"

    env.now += timedelta(seconds=1)

    assert await provider.get_access_token() == "access-2"
    assert env.received_forms[1]["refresh_token"] == "refresh-1"

    [stored_token] = await env.get_stored_refresh_tokens()

    assert FERNET.decrypt(stored_token).decode() == "refresh-2"


async def test_restart_continues_from_the_stored_token(env):
    await env.build_provider().get_access_token()
    assert await env.build_provider().get_access_token() == "access-2"
    assert env.received_forms[1]["refresh_token"] == "refresh-1"


async def test_failed_renewal_keeps_the_stored_token(env):
    await env.build_provider().get_access_token()
    provider = env.build_provider()
    env.response_status = 503

    with pytest.raises(ClientResponseError):
        await provider.get_access_token()

    env.response_status = 200
    await provider.get_access_token()

    assert [form["refresh_token"] for form in env.received_forms] == [
        "initial",
        "refresh-1",
        "refresh-1",
    ]
