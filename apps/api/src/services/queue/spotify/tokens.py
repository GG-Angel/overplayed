from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from aiohttp import ClientSession
from cryptography.fernet import Fernet
from loguru import logger
from pydantic import SecretBytes
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import SpotifyConfig
from src.database.schemas import SpotifyCredentialRow
from src.services.queue.spotify.models import SpotifyTokenResponse

_CREDENTIAL_ROW_ID = 1


class SpotifyTokenProvider:
    """A class to provide access tokens for Spotify's user management API."""

    def __init__(
        self,
        http_session: ClientSession,
        db_sessionmaker: async_sessionmaker[AsyncSession],
        cipher: Fernet,
        *,
        auth_client_id: str,
        initial_refresh_token: str,
        renewal_lead_time: timedelta,
        now_factory: Callable[[], datetime],
        token_url: str,
    ):
        self._http_session = http_session
        self._db_sessionmaker = db_sessionmaker
        self._cipher = cipher
        self._auth_client_id = auth_client_id
        self._initial_refresh_token = initial_refresh_token
        self._renewal_lead_time = renewal_lead_time
        self._now_factory = now_factory
        self._token_url = token_url

        self._access_token = ""
        self._renew_at: datetime | None = None

    async def get_access_token(self) -> str:
        """Get a valid access token, renewing it if needed."""
        if self._needs_renewal():
            await self._renew_access_token()

        return self._access_token

    def _needs_renewal(self) -> bool:
        return self._renew_at is None or self._renew_at <= self._now_factory()

    async def _renew_access_token(self) -> None:
        refresh_token = await self._load_refresh_token()
        tokens = await self._request_tokens(refresh_token)
        await self._save_refresh_token(tokens.refresh_token)

        lifetime = timedelta(seconds=tokens.expires_in)
        self._access_token = tokens.access_token
        self._renew_at = self._now_factory() + lifetime - self._renewal_lead_time

        logger.info("Renewed the Spotify access token.")

    async def _request_tokens(self, refresh_token: str) -> SpotifyTokenResponse:
        async with self._http_session.post(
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
        async with self._db_sessionmaker() as db_session:
            credential = await db_session.get(SpotifyCredentialRow, _CREDENTIAL_ROW_ID)

        if credential is None:
            return self._initial_refresh_token

        return self._cipher.decrypt(credential.refresh_token).decode()

    async def _save_refresh_token(self, refresh_token: str) -> None:
        encrypted = self._cipher.encrypt(refresh_token.encode()).decode()

        async with self._db_sessionmaker.begin() as db_session:
            await db_session.merge(
                SpotifyCredentialRow(id=_CREDENTIAL_ROW_ID, refresh_token=encrypted)
            )


def build_spotify_token_provider(
    http_session: ClientSession,
    db_sessionmaker: async_sessionmaker[AsyncSession],
    spotify_config: SpotifyConfig,
    encryption_key: SecretBytes,
) -> SpotifyTokenProvider:
    """Build a SpotifyTokenProvider wired to real encryption and config."""
    return SpotifyTokenProvider(
        http_session,
        db_sessionmaker,
        cipher=Fernet(encryption_key.get_secret_value()),
        auth_client_id=spotify_config.auth_client_id,
        initial_refresh_token=spotify_config.refresh_token.get_secret_value(),
        renewal_lead_time=timedelta(seconds=spotify_config.token_renewal_lead_time),
        now_factory=lambda: datetime.now(UTC),
        token_url=spotify_config.token_url,
    )
