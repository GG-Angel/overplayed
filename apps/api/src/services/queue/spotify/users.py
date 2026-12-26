from http import HTTPStatus
from typing import Protocol

from aiohttp import ClientResponse, ClientSession
from loguru import logger

from src.core.config import SpotifyConfig
from src.services.queue.errors import (
    SpotifyOutcomeUnknownError,
    SpotifyUnavailableError,
    SpotifyUnrecognizedError,
    SpotifyUserManagementError,
)
from src.services.queue.spotify.models import SpotifyUser, SpotifyUsersResponse

_UNAVAILABLE_STATUSES = (
    HTTPStatus.UNAUTHORIZED,
    HTTPStatus.FORBIDDEN,
    HTTPStatus.TOO_MANY_REQUESTS,
)


class SpotifyAccessTokenProvider(Protocol):
    """Structural interface for a Spotify access token provider."""

    async def get_access_token(self) -> str: ...


class SpotifyUserClient:
    """A client for Spotify's user management API."""

    def __init__(
        self,
        http_session: ClientSession,
        access_token_provider: SpotifyAccessTokenProvider,
        app_client_id: str,
        *,
        base_url: str,
    ):
        self._http_session = http_session
        self._access_token_provider = access_token_provider
        self._users_read_url = f"{base_url}/s4d/warp/clients/{app_client_id}/users"
        self._users_write_url = f"{base_url}/ws4d/warp/clients/{app_client_id}/users"

    async def list_users(self) -> list[SpotifyUser]:
        """List the users of the Spotify app."""
        async with self._http_session.get(
            self._users_read_url,
            headers=await self._build_auth_headers(),
            allow_redirects=False,
        ) as response:
            if not _is_success(response.status):
                raise SpotifyUserManagementError(
                    f"Listing users returned status {response.status}."
                )

            return SpotifyUsersResponse.model_validate(await response.json()).users

    async def add_user(self, email: str) -> SpotifyUser:
        """Add a user to the Spotify app. The returned user has no usable id."""
        try:
            headers = await self._build_auth_headers()
        except Exception as e:
            raise SpotifyUnavailableError(f"No token to add user {email}.") from e

        try:
            async with self._http_session.post(
                self._users_write_url,
                headers=headers,
                json={"name": email, "email": email},
                allow_redirects=False,
            ) as response:
                if not _is_success(response.status):
                    raise await self._build_add_user_error(email, response)

                user = SpotifyUser.model_validate(await response.json())
        except SpotifyUserManagementError:
            raise
        except Exception as e:
            raise SpotifyOutcomeUnknownError(f"Adding user {email} failed.") from e

        logger.info(f"Added user: {user.email}")
        return user

    async def remove_user(self, user_id: str) -> None:
        """Remove a user from the Spotify app. A missing user counts as removed."""
        async with self._http_session.delete(
            f"{self._users_write_url}/id/{user_id}",
            headers=await self._build_auth_headers(),
            allow_redirects=False,
        ) as response:
            is_already_removed = response.status == HTTPStatus.NOT_FOUND
            if not _is_success(response.status) and not is_already_removed:
                raise SpotifyUserManagementError(
                    f"Removing user {user_id} returned status {response.status}."
                )

        logger.info(f"Removed user: {user_id}")

    async def _build_add_user_error(
        self, email: str, response: ClientResponse
    ) -> SpotifyUserManagementError:
        """Build the error that says whether a failed addition may have been applied."""
        status = response.status
        message = f"Adding user {email} returned status {status}."

        if status in _UNAVAILABLE_STATUSES:
            return SpotifyUnavailableError(message)

        is_client_error = 400 <= status < 500
        if status == HTTPStatus.CONFLICT or not is_client_error:
            return SpotifyOutcomeUnknownError(message)

        body = await _read_body(response)
        logger.error(f"{message} Body: {body}")
        return SpotifyUnrecognizedError(message)

    async def _build_auth_headers(self) -> dict[str, str]:
        access_token = await self._access_token_provider.get_access_token()
        return {"Authorization": f"Bearer {access_token}"}


def _is_success(status: int) -> bool:
    return 200 <= status < 300


async def _read_body(response: ClientResponse) -> str:
    try:
        return await response.text()
    except Exception as e:
        return f"<unreadable: {e!r}>"


def build_spotify_user_client(
    http_session: ClientSession,
    access_token_provider: SpotifyAccessTokenProvider,
    spotify_config: SpotifyConfig,
) -> SpotifyUserClient:
    """Build a SpotifyUserClient wired to its config."""
    return SpotifyUserClient(
        http_session,
        access_token_provider,
        spotify_config.client_id,
        base_url=spotify_config.user_management_url,
    )
