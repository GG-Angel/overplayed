import asyncio
import json
from collections.abc import AsyncIterator
from dataclasses import dataclass

import pytest
from aiohttp import ClientSession, ClientTimeout, web
from aiohttp.test_utils import TestServer

from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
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


class FakeTokenProvider:
    def __init__(self, error: BaseException | None = None):
        self._error = error

    async def get_access_token(self) -> str:
        if self._error:
            raise self._error
        return "access-token"


@dataclass
class ReceivedRequest:
    method: str
    path: str
    authorization: str | None
    body: str


class FakeSpotifyServer:
    def __init__(self, http_session: ClientSession):
        self.received_requests: list[ReceivedRequest] = []
        self.request_received = asyncio.Event()
        self.release_responses = asyncio.Event()
        self.base_url = ""
        self._http_session = http_session
        self._status = 200
        self._body = ""
        self._content_type = "application/json"
        self._headers: dict[str, str] = {}
        self._hang = False

    def build_client(
        self,
        status: int = 200,
        body: str = "",
        *,
        content_type: str = "application/json",
        headers: dict[str, str] | None = None,
        hang: bool = False,
        token_provider: FakeTokenProvider | None = None,
        base_url: str | None = None,
    ) -> SpotifyUserClient:
        self._status = status
        self._body = body
        self._content_type = content_type
        self._headers = headers or {}
        self._hang = hang
        return SpotifyUserClient(
            self._http_session,
            token_provider or FakeTokenProvider(),
            "app-id",
            base_url=base_url or self.base_url,
        )

    async def handle(self, request: web.Request) -> web.Response:
        self.received_requests.append(
            ReceivedRequest(
                method=request.method,
                path=request.path,
                authorization=request.headers.get("Authorization"),
                body=await request.text(),
            )
        )
        self.request_received.set()
        if self._hang:
            await self.release_responses.wait()
        return web.Response(
            status=self._status,
            text=self._body,
            content_type=self._content_type,
            headers=self._headers,
        )


@pytest.fixture
async def spotify_server() -> AsyncIterator[FakeSpotifyServer]:
    async with ClientSession(timeout=ClientTimeout(total=0.2)) as http_session:
        fake_server = FakeSpotifyServer(http_session)
        app = web.Application()
        app.router.add_route("*", "/{path:.*}", fake_server.handle)
        async with TestServer(app) as http_server:
            fake_server.base_url = str(http_server.make_url("")).rstrip("/")
            yield fake_server
            fake_server.release_responses.set()


@pytest.mark.parametrize(
    ("status", "expected_error"),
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
async def test_add_user_classifies_failures(spotify_server, status, expected_error):
    client = spotify_server.build_client(status=status, body="nope")
    with pytest.raises(expected_error):
        await client.add_user("a@x.com")


async def test_add_user_does_not_follow_redirects(spotify_server):
    client = spotify_server.build_client(status=307, headers={"Location": "/elsewhere"})
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")

    assert len(spotify_server.received_requests) == 1


async def test_add_user_timeout_is_unknown(spotify_server):
    client = spotify_server.build_client(hang=True)
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")


async def test_add_user_connection_error_is_unknown(spotify_server, unused_tcp_port):
    client = spotify_server.build_client(base_url=f"http://127.0.0.1:{unused_tcp_port}")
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
    client = spotify_server.build_client(body=body, content_type=content_type)
    with pytest.raises(SpotifyOutcomeUnknownError):
        await client.add_user("a@x.com")


@pytest.mark.parametrize("failure", [RuntimeError("no token"), TimeoutError()])
async def test_add_user_without_token_is_unavailable(spotify_server, failure):
    client = spotify_server.build_client(token_provider=FakeTokenProvider(failure))
    with pytest.raises(SpotifyUnavailableError):
        await client.add_user("a@x.com")

    assert spotify_server.received_requests == []


async def test_add_user_sends_the_email_to_the_write_url(spotify_server):
    client = spotify_server.build_client(
        body=json.dumps(LISTED_USER | {"email": "not-an-email", "id": ""})
    )
    await client.add_user("not-an-email")
    [request] = spotify_server.received_requests

    assert (request.method, request.path) == ("POST", WRITE_PATH)
    assert request.authorization == "Bearer access-token"
    assert json.loads(request.body) == {
        "name": "not-an-email",
        "email": "not-an-email",
    }


async def test_added_user_may_have_an_empty_id(spotify_server):
    client = spotify_server.build_client(body=json.dumps(LISTED_USER | {"id": ""}))
    user = await client.add_user("a@x.com")
    assert user.id == ""


async def test_list_accepts_malformed_emails(spotify_server):
    client = spotify_server.build_client(body=json.dumps({"users": [LISTED_USER]}))
    users = await client.list_users()

    assert [user.email for user in users] == ["not-an-email"]

    [request] = spotify_server.received_requests

    assert (request.method, request.path) == ("GET", READ_PATH)
    assert request.authorization == "Bearer access-token"


async def test_list_returns_no_users_for_an_empty_list(spotify_server):
    client = spotify_server.build_client(body='{"users": []}')
    assert await client.list_users() == []


@pytest.mark.parametrize("status", [302, 401, 500])
async def test_list_failures_raise(spotify_server, status):
    client = spotify_server.build_client(status=status, body='{"users": []}')
    with pytest.raises(SpotifyUserManagementError):
        await client.list_users()


@pytest.mark.parametrize(
    "body",
    ["not json", "{}", "[]", '{"users": null}', '{"users": [{"id": "user-id"}]}'],
)
async def test_unreadable_list_raises(spotify_server, body):
    client = spotify_server.build_client(body=body)
    with pytest.raises(ValueError):
        await client.list_users()


async def test_remove_user_deletes_by_id(spotify_server):
    client = spotify_server.build_client(body="{}")
    await client.remove_user("user-id")
    [request] = spotify_server.received_requests

    assert (request.method, request.path) == ("DELETE", f"{WRITE_PATH}/id/user-id")
    assert request.authorization == "Bearer access-token"


async def test_remove_missing_user_succeeds(spotify_server):
    client = spotify_server.build_client(status=404)
    await client.remove_user("user-id")


@pytest.mark.parametrize("status", [302, 401, 500])
async def test_remove_failures_raise(spotify_server, status):
    client = spotify_server.build_client(status=status)
    with pytest.raises(SpotifyUserManagementError):
        await client.remove_user("user-id")


@pytest.mark.parametrize(
    "call_client",
    [
        lambda client: client.list_users(),
        lambda client: client.remove_user("user-id"),
    ],
)
async def test_token_failure_raises_for_list_and_remove(spotify_server, call_client):
    client = spotify_server.build_client(
        token_provider=FakeTokenProvider(RuntimeError("no token"))
    )
    with pytest.raises(RuntimeError, match="no token"):
        await call_client(client)

    assert spotify_server.received_requests == []


CLIENT_CALLS = [
    lambda client: client.list_users(),
    lambda client: client.add_user("a@x.com"),
    lambda client: client.remove_user("user-id"),
]


@pytest.mark.parametrize("call_client", CLIENT_CALLS)
async def test_cancellation_during_a_request_passes_through(
    spotify_server, call_client
):
    client = spotify_server.build_client(hang=True)
    task = asyncio.create_task(call_client(client))
    await spotify_server.request_received.wait()
    task.cancel()

    with pytest.raises(asyncio.CancelledError):
        await task


@pytest.mark.parametrize("call_client", CLIENT_CALLS)
async def test_cancellation_during_the_token_fetch_passes_through(
    spotify_server, call_client
):
    client = spotify_server.build_client(
        token_provider=FakeTokenProvider(asyncio.CancelledError())
    )
    with pytest.raises(asyncio.CancelledError):
        await call_client(client)
