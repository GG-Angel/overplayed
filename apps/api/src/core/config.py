from typing import Annotated

from pydantic import (
    Field,
    HttpUrl,
    PositiveFloat,
    PositiveInt,
    PostgresDsn,
    RedisDsn,
    SecretBytes,
    SecretStr,
)
from pydantic_settings import BaseSettings, SettingsConfigDict

Port = Annotated[int, Field(ge=1, le=65535)]


class AppConfig(BaseSettings):
    """App settings, read from `APP_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="APP_",
        env_file=".env",
        extra="ignore",
    )

    debug: bool = False
    """For local use: shows API docs and debug logs, disables rate limits, allows cookies
    over HTTP."""

    frontend_url: HttpUrl = Field(init=False)


class SpotifyConfig(BaseSettings):
    """Spotify settings, read from `SPOTIFY_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="SPOTIFY_",
        env_file=".env",
        extra="ignore",
    )

    client_id: str = Field(init=False)
    client_secret: SecretStr = Field(init=False)
    scope: str = "user-read-email user-library-read user-library-modify playlist-read-private playlist-modify-private playlist-modify-public"

    auth_client_id: str = Field(init=False)
    """Client ID of Spotify's developer dashboard, used to manage the app's users."""

    refresh_token: SecretStr = Field(init=False)
    """Dashboard refresh token, used until the first renewal is saved in Postgres."""

    token_renewal_lead_time: PositiveInt = 60
    """Seconds before expiry to renew the dashboard access token."""

    session_ttl: PositiveInt = 60 * 60 * 24 * 2
    user_ttl: PositiveInt = 60 * 60 * 2
    playlists_ttl: PositiveInt = 90
    playlist_tracks_ttl: PositiveInt = 60 * 60

    playlist_limit: PositiveInt = 50
    playlist_tracks_limit: PositiveInt = 100
    get_saved_tracks_limit: PositiveInt = 50

    edit_saved_tracks_limit: PositiveInt = 40
    """Most tracks to remove from a user's library in one request."""

    max_pagination_offset: PositiveInt = 10000
    """Offset at which to stop fetching further pages of a list."""


class PreviewsConfig(BaseSettings):
    """Track preview settings, read from `PREVIEWS_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="PREVIEWS_",
        env_file=".env",
        extra="ignore",
    )

    hit_ttl: PositiveInt = 60 * 10
    """Seconds to cache a preview URL that was found."""

    miss_ttl: PositiveInt = 60 * 60 * 2
    """Seconds to remember that a track has no preview."""


class QueueConfig(BaseSettings):
    """Access queue settings, read from `QUEUE_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="QUEUE_",
        env_file=".env",
        extra="ignore",
    )

    user_limit: PositiveInt = 5
    """Most users the Spotify app can have at once."""

    daily_add_limit: PositiveInt = 5
    """Most users Spotify lets us add in any 24 hours, including ones since removed."""

    poll_interval: PositiveInt = 60 * 5
    """Seconds between queue runs when no notification arrives."""

    recheck_delay: PositiveInt = 30
    """Seconds until the next run when it is unclear whether Spotify added a user."""

    user_ttl: PositiveInt = 60 * 60 * 24
    """Seconds a user keeps access after being added."""

    verification_ttl: PositiveInt = 60 * 15
    """Seconds a verification link stays valid after its email is sent."""


class EmailConfig(BaseSettings):
    """Access email settings, read from `EMAIL_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="EMAIL_",
        env_file=".env",
        extra="ignore",
    )

    verification_template_id: str = "email-verification"
    onboarded_template_id: str = "onboarded-email"

    poll_interval: PositiveInt = 30
    """Seconds between checks for due emails when no notification arrives."""

    send_timeout: PositiveFloat = 15

    first_retry_delay: PositiveInt = 30
    """Seconds before the first retry. Doubles with each further attempt."""

    max_retry_delay: PositiveInt = 60 * 60

    verification_retry_window: PositiveInt = 60 * 15
    """Seconds after which a failing verification email is given up on."""

    onboarded_retry_window: PositiveInt = 60 * 60 * 20
    """Like `verification_retry_window`. Keep under 24 hours to avoid duplicates."""


class WorkerConfig(BaseSettings):
    """Worker process settings, read from `WORKER_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="WORKER_",
        env_file=".env",
        extra="ignore",
    )

    error_delay: PositiveInt = 30
    """Seconds before running a loop again after an unexpected error."""

    http_timeout: PositiveInt = 15
    """Seconds allowed for each request to Spotify."""


class PostgresConfig(BaseSettings):
    """Postgres settings, read from `POSTGRES_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="POSTGRES_",
        env_file=".env",
        extra="ignore",
    )

    user: str = Field(init=False)
    password: SecretStr = Field(init=False)
    host: str = Field(init=False)
    port: Port = Field(init=False)
    db: str = Field(init=False)

    @property
    def url(self) -> PostgresDsn:
        return PostgresDsn.build(
            scheme="postgresql+asyncpg",
            username=self.user,
            password=self.password.get_secret_value(),
            host=self.host,
            port=self.port,
            path=self.db,
        )


class RedisConfig(BaseSettings):
    """Redis settings, read from `REDIS_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="REDIS_",
        env_file=".env",
        extra="ignore",
    )

    user: str = Field(init=False)
    password: SecretStr = Field(init=False)
    host: str = Field(init=False)
    port: Port = Field(init=False)

    @property
    def url(self) -> RedisDsn:
        return RedisDsn.build(
            scheme="redis",
            username=self.user,
            password=self.password.get_secret_value(),
            host=self.host,
            port=self.port,
        )


class TurnstileConfig(BaseSettings):
    """Cloudflare Turnstile settings, read from `CLOUDFLARE_TURNSTILE_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="CLOUDFLARE_TURNSTILE_",
        env_file=".env",
        extra="ignore",
    )

    secret: SecretStr = Field(init=False)


class ResendConfig(BaseSettings):
    """Resend settings, read from `RESEND_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="RESEND_",
        env_file=".env",
        extra="ignore",
    )

    api_key: SecretStr = Field(init=False)


class Config(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    encryption_key: SecretBytes = Field(init=False, min_length=44, max_length=44)
    """Fernet key for sessions in Redis and the Spotify refresh token in Postgres."""

    app: AppConfig = Field(default_factory=AppConfig)
    spotify: SpotifyConfig = Field(default_factory=SpotifyConfig)
    previews: PreviewsConfig = Field(default_factory=PreviewsConfig)
    queue: QueueConfig = Field(default_factory=QueueConfig)
    email: EmailConfig = Field(default_factory=EmailConfig)
    worker: WorkerConfig = Field(default_factory=WorkerConfig)
    postgres: PostgresConfig = Field(default_factory=PostgresConfig)
    redis: RedisConfig = Field(default_factory=RedisConfig)
    turnstile: TurnstileConfig = Field(default_factory=TurnstileConfig)
    resend: ResendConfig = Field(default_factory=ResendConfig)
