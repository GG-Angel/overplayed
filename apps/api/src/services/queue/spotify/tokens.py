from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from aiohttp import ClientSession
from cryptography.fernet import Fernet
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import RedisConfig, SpotifyConfig
from src.database.schemas import SpotifyCredentialRow
from src.services.queue.spotify.models import SpotifyTokenResponse

_CREDENTIAL_ID = 1
_EXPIRY_MARGIN = timedelta(minutes=1)


class SpotifyTokenProvider:
    """A class to provide access tokens for Spotify's user management API."""

    def __init__(
        self,
        http: ClientSession,
        sessions: async_sessionmaker[AsyncSession],
        fernet: Fernet,
        *,
        auth_client_id: str,
        initial_refresh_token: str,
        now_factory: Callable[[], datetime],
        token_url: str = "https://accounts.spotify.com/api/token",
    ):
        self._http = http
        self._sessions = sessions
        self._fernet = fernet
        self._auth_client_id = auth_client_id
        self._initial_refresh_token = initial_refresh_token
        self._now_factory = now_factory
        self._token_url = token_url
        self._access_token = ""
        self._expires_at: datetime | None = None

    async def get_token(self) -> str:
        """Get a valid access token, renewing it if needed."""
        if self._expires_at is None or self._expires_at <= self._now_factory():
            token = await self._renew(await self._load_refresh_token())
            await self._save_refresh_token(token.refresh_token)
            self._access_token = token.access_token
            self._expires_at = (
                self._now_factory()
                + timedelta(seconds=token.expires_in)
                - _EXPIRY_MARGIN
            )
            logger.debug("Renewed the Spotify access token.")
        return self._access_token

    async def _renew(self, refresh_token: str) -> SpotifyTokenResponse:
        async with self._http.post(
            self._token_url,
            raise_for_status=True,
            data={
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
                "client_id": self._auth_client_id,
            },
        ) as response:
            return SpotifyTokenResponse.model_validate(await response.json())

    async def _load_refresh_token(self) -> str:
        """Load the latest refresh token, or the configured one before any renewal."""
        async with self._sessions() as session:
            credential = await session.get(SpotifyCredentialRow, _CREDENTIAL_ID)
        if credential is None:
            return self._initial_refresh_token
        return self._fernet.decrypt(credential.refresh_token).decode()

    async def _save_refresh_token(self, refresh_token: str) -> None:
        encrypted = self._fernet.encrypt(refresh_token.encode()).decode()
        async with self._sessions.begin() as session:
            await session.merge(
                SpotifyCredentialRow(id=_CREDENTIAL_ID, refresh_token=encrypted)
            )


def build_spotify_token_provider(
    http: ClientSession,
    db_sessionmaker: async_sessionmaker[AsyncSession],
    spotify: SpotifyConfig,
    redis: RedisConfig,
) -> SpotifyTokenProvider:
    """Build a SpotifyTokenProvider wired to real encryption and config."""
    return SpotifyTokenProvider(
        http,
        db_sessionmaker,
        Fernet(redis.key.get_secret_value()),
        auth_client_id=spotify.auth_client_id,
        initial_refresh_token=spotify.refresh_token.get_secret_value(),
        now_factory=lambda: datetime.now(UTC),
    )
