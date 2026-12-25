import pytest
from aiohttp import ClientSession, web

from src.services.queue.errors import SpotifyValidationError
from src.services.queue.spotify import validator
from src.services.queue.spotify.validator import build_spotify_user_validator
from tests.helpers import run_server

EMAIL = "a@x.com"

EMAIL_REGISTERED = {"error": {"already_exists": {}}}
EMAIL_AVAILABLE = {"success": {}}
EMAIL_MALFORMED = {
    "error": {"invalid_argument": {"field_errors": [{"field": "email"}]}}
}
FORM_KEY_REJECTED = {"error": {"invalid_argument": {}}}


def build_signup_page(form_key):
    return f'<script>{{"signupServiceAppKey":"{form_key}","other":"value"}}</script>'


class FakeSignup:
    """Spotify's signup page, which only accepts the form key it currently shows."""

    def __init__(self):
        self.verdict = EMAIL_AVAILABLE
        self.received_emails = []
        self.received_form_keys = []
        self.replace_form_key("first-key")

    def replace_form_key(self, form_key):
        self.form_key = form_key
        self.page = build_signup_page(form_key)

    async def show_page(self, _request):
        return web.Response(text=self.page)

    async def validate(self, request):
        form = await request.json()
        [email_field] = form["fields"]
        form_key = form["client_info"]["api_key"]
        self.received_emails.append(email_field["value"])
        self.received_form_keys.append(form_key)

        if form_key != self.form_key:
            return web.json_response(FORM_KEY_REJECTED)
        return web.json_response(self.verdict)


@pytest.fixture
async def signup(monkeypatch):
    signup = FakeSignup()
    routes = [
        web.get("/signup", signup.show_page),
        web.post("/validate", signup.validate),
    ]
    async with run_server(routes) as server_url:
        monkeypatch.setattr(validator, "_SIGNUP_PAGE_URL", f"{server_url}/signup")
        monkeypatch.setattr(
            validator, "_SIGNUP_VALIDATION_URL", f"{server_url}/validate"
        )
        yield signup


@pytest.fixture
async def http_session():
    async with ClientSession() as http_session:
        yield http_session


@pytest.fixture
async def user_validator(signup, http_session):
    return await build_spotify_user_validator(http_session)


async def test_registered_email_belongs_to_a_user(signup, user_validator):
    signup.verdict = EMAIL_REGISTERED

    assert await user_validator.user_exists(EMAIL) is True


@pytest.mark.parametrize("verdict", [EMAIL_AVAILABLE, EMAIL_MALFORMED])
async def test_other_emails_do_not_belong_to_a_user(signup, user_validator, verdict):
    signup.verdict = verdict

    assert await user_validator.user_exists(EMAIL) is False


async def test_email_is_sent_with_the_form_key_from_the_page(signup, user_validator):
    await user_validator.user_exists(EMAIL)

    assert signup.received_emails == [EMAIL]
    assert signup.received_form_keys == ["first-key"]


async def test_replaced_form_key_is_picked_up_and_reused(signup, user_validator):
    signup.replace_form_key("second-key")
    signup.verdict = EMAIL_REGISTERED

    assert await user_validator.user_exists(EMAIL) is True
    assert signup.received_form_keys == ["first-key", "second-key"]

    await user_validator.user_exists(EMAIL)
    assert signup.received_form_keys == ["first-key", "second-key", "second-key"]


async def test_gives_up_when_a_fresh_form_key_is_also_rejected(signup, user_validator):
    signup.verdict = FORM_KEY_REJECTED

    with pytest.raises(SpotifyValidationError, match="No email verdict"):
        await user_validator.user_exists(EMAIL)

    assert len(signup.received_form_keys) == 2


async def test_fails_when_the_page_has_no_form_key(signup, http_session):
    signup.page = "<html></html>"

    with pytest.raises(SpotifyValidationError, match="not found"):
        await build_spotify_user_validator(http_session)


async def test_fails_when_the_form_key_is_cut_off(signup, http_session):
    signup.page = '"signupServiceAppKey":"unfinished'

    with pytest.raises(SpotifyValidationError, match="not terminated"):
        await build_spotify_user_validator(http_session)
