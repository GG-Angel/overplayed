import pytest
from aiohttp import ClientSession, web
from starlette.requests import Request

from src.core.problems import TurnstileFailedError
from src.services import turnstile
from src.services.queue.models import AccessRequest
from src.services.turnstile import TurnstileVerifier
from tests.helpers import run_server

VISITOR_IP = "203.0.113.1"
PROXY_IP = "10.0.0.1"


class FakeCloudflare:
    def __init__(self):
        self.received_form = {}
        self.status = 200
        self.body = '{"success": true}'

    async def verify(self, request):
        self.received_form = dict(await request.post())
        return web.Response(
            status=self.status, text=self.body, content_type="application/json"
        )


@pytest.fixture
async def cloudflare(monkeypatch):
    cloudflare = FakeCloudflare()
    async with run_server([web.post("/siteverify", cloudflare.verify)]) as server_url:
        monkeypatch.setattr(turnstile, "SITEVERIFY_URL", f"{server_url}/siteverify")
        yield cloudflare


async def verify_visitor(*, connecting_ip=VISITOR_IP, forwarded_for=None):
    request = Request(
        {
            "type": "http",
            "client": (connecting_ip, 1234) if connecting_ip else None,
            "headers": (
                [(b"x-forwarded-for", forwarded_for.encode())] if forwarded_for else []
            ),
        }
    )
    form = AccessRequest(email="a@x.com", turnstile_token="token")

    async with ClientSession() as http_session:
        verifier = TurnstileVerifier(http_session, "secret")
        await verifier.validate_request(request, form)


async def test_token_is_checked_with_the_visitor_ip(cloudflare):
    await verify_visitor()

    assert cloudflare.received_form == {
        "secret": "secret",
        "response": "token",
        "remoteip": VISITOR_IP,
    }


async def test_visitor_ip_is_the_first_forwarded_ip_behind_a_proxy(cloudflare):
    await verify_visitor(
        connecting_ip=PROXY_IP, forwarded_for=f"{VISITOR_IP}, {PROXY_IP}"
    )

    assert cloudflare.received_form["remoteip"] == VISITOR_IP


async def test_unknown_visitor_ip_is_left_out(cloudflare):
    await verify_visitor(connecting_ip=None)

    assert "remoteip" not in cloudflare.received_form


@pytest.mark.parametrize(
    "body",
    [
        '{"success": false, "error-codes": ["timeout-or-duplicate"]}',
        '{"success": "true"}',
        "{}",
        "not json",
    ],
)
async def test_token_is_rejected_unless_cloudflare_confirms_it(cloudflare, body):
    cloudflare.body = body

    with pytest.raises(TurnstileFailedError):
        await verify_visitor()


async def test_token_is_rejected_when_cloudflare_fails(cloudflare):
    cloudflare.status = 503
    cloudflare.body = "unavailable"

    with pytest.raises(TurnstileFailedError):
        await verify_visitor()


async def test_token_is_rejected_when_cloudflare_is_unreachable(
    monkeypatch, unused_tcp_port
):
    unreachable_url = f"http://127.0.0.1:{unused_tcp_port}"
    monkeypatch.setattr(turnstile, "SITEVERIFY_URL", unreachable_url)

    with pytest.raises(TurnstileFailedError):
        await verify_visitor()
