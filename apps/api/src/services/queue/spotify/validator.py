from typing import Any

from aiohttp import ClientSession

from src.services.queue.errors import SpotifyValidationError

_SIGNUP_PAGE_URL = "https://www.spotify.com/us/signup"
_SIGNUP_VALIDATION_URL = (
    "https://spclient.wg.spotify.com/signup/public/v2/account/validate"
)
_SIGNUP_FORM_KEY_PREFIX = '"signupServiceAppKey":"'
_SIGNUP_FORM_KEY_SUFFIX = '"'


class SpotifyUserValidator:
    """A class to validate if a Spotify user exists by checking their email address."""

    def __init__(self, http_session: ClientSession, signup_form_key: str):
        self._http_session = http_session
        self._signup_form_key = signup_form_key

    async def user_exists(self, email: str) -> bool:
        """Check if a Spotify user exists by validating the email for a signup."""
        validation = await self._validate_email(email)

        if not _has_email_verdict(validation):
            self._signup_form_key = await _fetch_signup_form_key(self._http_session)
            validation = await self._validate_email(email)

            if not _has_email_verdict(validation):
                raise SpotifyValidationError(
                    f"No email verdict after refreshing the form key: {validation}"
                )

        return _is_email_already_registered(validation)

    async def _validate_email(self, email: str) -> dict[str, Any]:
        async with self._http_session.post(
            _SIGNUP_VALIDATION_URL,
            json={
                "fields": [{"field": "FIELD_EMAIL", "value": email}],
                "client_info": {"api_key": self._signup_form_key},
            },
        ) as response:
            return await response.json()


def _has_email_verdict(validation: dict[str, Any]) -> bool:
    is_email_available = "error" not in validation
    if is_email_available or _is_email_already_registered(validation):
        return True

    is_email_malformed = "field_errors" in validation["error"].get(
        "invalid_argument", {}
    )
    return is_email_malformed


def _is_email_already_registered(validation: dict[str, Any]) -> bool:
    return "already_exists" in validation.get("error", {})


async def _fetch_signup_form_key(http_session: ClientSession) -> str:
    async with http_session.get(_SIGNUP_PAGE_URL) as response:
        html = await response.text()

    return _extract_signup_form_key(html)


def _extract_signup_form_key(html: str) -> str:
    prefix_start = html.find(_SIGNUP_FORM_KEY_PREFIX)
    if prefix_start == -1:
        raise SpotifyValidationError("Signup key not found in source.")

    key_start = prefix_start + len(_SIGNUP_FORM_KEY_PREFIX)
    key_end = html.find(_SIGNUP_FORM_KEY_SUFFIX, key_start)
    if key_end == -1:
        raise SpotifyValidationError("Signup key not terminated in source.")

    return html[key_start:key_end]


async def build_spotify_user_validator(
    http_session: ClientSession,
) -> SpotifyUserValidator:
    """Build a SpotifyUserValidator with a current signup form key."""
    signup_form_key = await _fetch_signup_form_key(http_session)
    return SpotifyUserValidator(http_session, signup_form_key)
