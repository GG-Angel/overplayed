import asyncio
import json
from collections.abc import AsyncIterator
from dataclasses import dataclass

import pytest
from aiohttp import ClientSession, ClientTimeout, web
from aiohttp.test_utils import TestServer

from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
    SpotifyTokenError,
    SpotifyUnavailableError,
    SpotifyUnrecognizedError,
    SpotifyUserManagementError,
)
from src.services.queue.spotify.users import SpotifyUserClient

READ_PATH = "/s4d/warp/clients/app-id/users"
WRITE_PATH = "/ws4d/warp/clients/app-id/users"
LISTED_USER = {
    "id": "user-id",
    "name": "not-an-email",
    "email": "not-an-email",
    "clientId": "app-id",
    "createdAt": "2026-12-24T01:30:31.405Z",
}


class FakeTokens:
    def __init__(self, error: BaseException | None = None):
        self._error = error

    async def get_token(self) -> str:
        if self._error:
            raise self._error
        return "access-token"


@dataclass
class ReceivedRequest:
    method: str
    path: str
    authorization: str | None
    body: str


class FakeSpotify:
    def __init__(self, session: ClientSession):
        self.requests: list[ReceivedRequest] = []
        self.received = asyncio.Event()
        self.release = asyncio.Event()
        self.base_url = ""
        self._session = session
        self._status = 200
        self._body = ""
        self._content_type = "application/json"
        self._headers: dict[str, str] = {}
        self._hang = False

    def __call__(
        self,
        status: int = 200,
        body: str = "",
        *,
        content_type: str = "application/json",
        headers: dict[str, str] | None = None,
        hang: bool = False,
        tokens: FakeTokens | None = None,
        base_url: str | None = None,
    ) -> SpotifyUserClient:
        self._status = status
        self._body = body
        self._content_type = content_type
        self._headers = headers or {}
        self._hang = hang
        return SpotifyUserClient(
            self._session,
            tokens or FakeTokens(),
            "app-id",
            base_url=base_url or self.base_url,
        )

    async def handle(self, request: web.Request) -> web.Response:
        self.requests.append(
            ReceivedRequest(
                method=request.method,
                path=request.path,
                authorization=request.headers.get("Authorization"),
                body=await request.text(),
            )
        )
        self.received.set()
        if self._hang:
            await self.release.wait()
        return web.Response(
            status=self._status,
            text=self._body,
            content_type=self._content_type,
            headers=self._headers,
        )


@pytest.fixture
async def spotify_server() -> AsyncIterator[FakeSpotify]:
    async with ClientSession(timeout=ClientTimeout(total=0.2)) as session:
        spotify = FakeSpotify(session)
        app = web.Application()
        app.router.add_route("*", "/{path:.*}", spotify.handle)
        async with TestServer(app) as server:
            spotify.base_url = str(server.make_url("")).rstrip("/")
            yield spotify
            spotify.release.set()


@pytest.mark.parametrize(
    ("status", "error"),
    [
        (401, SpotifyUnavailableError),
        (403, SpotifyUnavailableError),
        (429, SpotifyUnavailableError),
        (409, SpotifyOutcomeUnknownError),
        (400, SpotifyUnrecognizedError),
        (404, SpotifyUnrecognizedError),
        (500, SpotifyOutcomeUnknownError),
        (503, SpotifyOutcomeUnknownError),
    ],
)
async def test_add_user_classifies_failures(spotify_server, status, error):
    client = spotify_server(status=status, body="nope")
    with pytest.raises(error):
        await client.add_user("a@x.com")


async def test_add_user_does_not_follow_redirects(spotify_server):
    client = spotify_server(status=307, headers={"Location": "/elsewhere"})
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")
    assert len(spotify_server.requests) == 1


async def test_add_user_timeout_is_unknown(spotify_server):
    client = spotify_server(hang=True)
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")


async def test_add_user_connection_error_is_unknown(spotify_server, unused_tcp_port):
    client = spotify_server(base_url=f"http://127.0.0.1:{unused_tcp_port}")
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")


@pytest.mark.parametrize(
    ("body", "content_type"),
    [
        ("not json", "application/json"),
        ("not json", "text/html"),
        ('{"unexpected": true}', "application/json"),
    ],
)
async def test_add_user_unreadable_success_is_unknown(
    spotify_server, body, content_type
):
    client = spotify_server(body=body, content_type=content_type)
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")


@pytest.mark.parametrize("failure", [SpotifyTokenError("no token"), RuntimeError()])
async def test_add_user_without_token_is_unavailable(spotify_server, failure):
    client = spotify_server(tokens=FakeTokens(failure))
    with pytest.raises(SpotifyUnavailableError):
        await client.add_user("a@x.com")
    assert spotify_server.requests == []


async def test_add_user_sends_the_email_to_the_write_url(spotify_server):
    client = spotify_server(
        body=json.dumps(LISTED_USER | {"email": "not-an-email", "id": ""})
    )
    await client.add_user("not-an-email")
    [request] = spotify_server.requests
    assert (request.method, request.path) == ("POST", WRITE_PATH)
    assert request.authorization == "Bearer access-token"
    assert json.loads(request.body) == {
        "name": "not-an-email",
        "email": "not-an-email",
    }


async def test_added_user_may_have_an_empty_id(spotify_server):
    client = spotify_server(body=json.dumps(LISTED_USER | {"id": ""}))
    user = await client.add_user("a@x.com")
    assert user.id == ""


async def test_list_accepts_malformed_emails(spotify_server):
    client = spotify_server(body=json.dumps({"users": [LISTED_USER]}))
    users = await client.list_users()
    assert [user.email for user in users] == ["not-an-email"]
    [request] = spotify_server.requests
    assert (request.method, request.path) == ("GET", READ_PATH)
    assert request.authorization == "Bearer access-token"


async def test_list_returns_no_users_for_an_empty_list(spotify_server):
    client = spotify_server(body='{"users": []}')
    assert await client.list_users() == []


@pytest.mark.parametrize("status", [302, 401, 500])
async def test_list_failures_raise(spotify_server, status):
    client = spotify_server(status=status, body='{"users": []}')
    with pytest.raises(SpotifyUserManagementError):
        await client.list_users()


@pytest.mark.parametrize(
    "body",
    ["not json", "{}", "[]", '{"users": null}', '{"users": [{"id": "user-id"}]}'],
)
async def test_unreadable_list_raises(spotify_server, body):
    client = spotify_server(body=body)
    with pytest.raises(ValueError):
        await client.list_users()


async def test_remove_user_deletes_by_id(spotify_server):
    client = spotify_server(body="{}")
    await client.remove_user("user-id")
    [request] = spotify_server.requests
    assert (request.method, request.path) == ("DELETE", f"{WRITE_PATH}/id/user-id")
    assert request.authorization == "Bearer access-token"


async def test_remove_missing_user_succeeds(spotify_server):
    client = spotify_server(status=404)
    await client.remove_user("user-id")


@pytest.mark.parametrize("status", [302, 401, 500])
async def test_remove_failures_raise(spotify_server, status):
    client = spotify_server(status=status)
    with pytest.raises(SpotifyUserManagementError):
        await client.remove_user("user-id")


@pytest.mark.parametrize(
    "call",
    [
        lambda client: client.list_users(),
        lambda client: client.remove_user("user-id"),
    ],
)
async def test_token_failure_raises_for_list_and_remove(spotify_server, call):
    client = spotify_server(tokens=FakeTokens(SpotifyTokenError("no token")))
    with pytest.raises(SpotifyTokenError):
        await call(client)
    assert spotify_server.requests == []


CALLS = [
    lambda client: client.list_users(),
    lambda client: client.add_user("a@x.com"),
    lambda client: client.remove_user("user-id"),
]


@pytest.mark.parametrize("call", CALLS)
async def test_cancellation_during_a_request_passes_through(spotify_server, call):
    client = spotify_server(hang=True)
    task = asyncio.create_task(call(client))
    await spotify_server.received.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task


@pytest.mark.parametrize("call", CALLS)
async def test_cancellation_during_the_token_fetch_passes_through(spotify_server, call):
    client = spotify_server(tokens=FakeTokens(asyncio.CancelledError()))
    with pytest.raises(asyncio.CancelledError):
        await call(client)
