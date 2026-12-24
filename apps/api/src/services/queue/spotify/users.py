from typing import Protocol

from loguru import logger

from src.core.config import SpotifyConfig
from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
    SpotifyUnavailableError,
    SpotifyUnrecognizedError,
    SpotifyUserManagementError,
)
from src.services.queue.spotify.http import SpotifyHttpClient, SpotifyHttpResponse
from src.services.queue.spotify.models import SpotifyUser, SpotifyUsersResponse


class SpotifyAccessTokenProvider(Protocol):
    """Structural interface for a Spotify access token provider."""

    async def get_token(self) -> str: ...


class SpotifyUserClient:
    """A client for Spotify's user management API."""

    def __init__(
        self,
        http: SpotifyHttpClient,
        tokens: SpotifyAccessTokenProvider,
        app_client_id: str,
        *,
        base_url: str = "https://developer.spotify.com/api",
    ):
        self._http = http
        self._tokens = tokens
        self._read_url = f"{base_url}/s4d/warp/clients/{app_client_id}/users"
        self._write_url = f"{base_url}/ws4d/warp/clients/{app_client_id}/users"

    async def list_users(self) -> list[SpotifyUser]:
        """List the users of the Spotify app."""
        try:
            async with self._http.get(
                self._read_url,
                headers=await self._build_headers(),
                allow_redirects=False,
            ) as response:
                if not _is_success(response.status):
                    raise SpotifyUserManagementError(
                        f"Listing users returned status {response.status}."
                    )
                return SpotifyUsersResponse.model_validate(await response.json()).users
        except SpotifyUserManagementError:
            raise
        except Exception as e:
            raise SpotifyUserManagementError("Failed to list users.") from e

    async def add_user(self, email: str) -> SpotifyUser:
        """Add a user to the Spotify app. The returned user has no usable id."""
        try:
            headers = await self._build_headers()
        except Exception as e:
            raise SpotifyUnavailableError(f"No token to add user {email}.") from e

        try:
            async with self._http.post(
                self._write_url,
                headers=headers,
                json={"name": email, "email": email},
                allow_redirects=False,
            ) as response:
                if not _is_success(response.status):
                    raise await self._classify_add_failure(email, response)
                user = SpotifyUser.model_validate(await response.json())
        except SpotifyUserManagementError:
            raise
        except Exception as e:
            raise SpotifyOutcomeUnknownError(f"Adding user {email} failed.") from e

        logger.debug(f"Added user: {user.email}")
        return user

    async def remove_user(self, user_id: str) -> None:
        """Remove a user from the Spotify app. A missing user counts as removed."""
        try:
            async with self._http.delete(
                f"{self._write_url}/id/{user_id}",
                headers=await self._build_headers(),
                allow_redirects=False,
            ) as response:
                if not _is_success(response.status) and response.status != 404:
                    raise SpotifyUserManagementError(
                        f"Removing user {user_id} returned status {response.status}."
                    )
        except SpotifyUserManagementError:
            raise
        except Exception as e:
            raise SpotifyUserManagementError(f"Failed to remove user {user_id}.") from e

        logger.debug(f"Removed user: {user_id}")

    async def _classify_add_failure(
        self, email: str, response: SpotifyHttpResponse
    ) -> SpotifyUserManagementError:
        """Turn a refused addition into the error that says whether it was applied."""
        status = response.status
        message = f"Adding user {email} returned status {status}."
        if status in (401, 403, 429):
            return SpotifyUnavailableError(message)
        if status == 409 or not 400 <= status < 500:
            return SpotifyOutcomeUnknownError(message)
        body = await _read_body(response)
        logger.error(f"{message} Body: {body}")
        return SpotifyUnrecognizedError(message)

    async def _build_headers(self) -> dict[str, str]:
        """Build the headers for Spotify's user management API."""
        return {"Authorization": f"Bearer {await self._tokens.get_token()}"}


def _is_success(status: int) -> bool:
    return 200 <= status < 300


async def _read_body(response: SpotifyHttpResponse) -> str:
    try:
        return await response.text()
    except Exception as e:
        return f"<unreadable: {e!r}>"


def build_spotify_user_client(
    http: SpotifyHttpClient,
    tokens: SpotifyAccessTokenProvider,
    spotify: SpotifyConfig,
) -> SpotifyUserClient:
    """Build a SpotifyUserClient wired to its config."""
    return SpotifyUserClient(http, tokens, spotify.client_id)
