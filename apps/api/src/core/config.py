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
    refresh_token: SecretStr = Field(init=False)
    token_renewal_lead_time: PositiveInt = 60

    session_ttl: PositiveInt = 60 * 60 * 24 * 2
    user_ttl: PositiveInt = 60 * 60 * 2
    playlists_ttl: PositiveInt = 90
    playlist_tracks_ttl: PositiveInt = 60 * 60

    playlist_limit: PositiveInt = 50
    playlist_tracks_limit: PositiveInt = 100
    get_saved_tracks_limit: PositiveInt = 50
    edit_saved_tracks_limit: PositiveInt = 40
    max_pagination_offset: PositiveInt = 10000


class PreviewsConfig(BaseSettings):
    """Track preview settings, read from `PREVIEWS_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="PREVIEWS_",
        env_file=".env",
        extra="ignore",
    )

    hit_ttl: PositiveInt = 60 * 10
    miss_ttl: PositiveInt = 60 * 60 * 2


class QueueConfig(BaseSettings):
    """Access queue settings, read from `QUEUE_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="QUEUE_",
        env_file=".env",
        extra="ignore",
    )

    user_limit: PositiveInt = 5
    daily_add_limit: PositiveInt = 5
    poll_interval: PositiveInt = 60 * 5
    recheck_delay: PositiveInt = 30
    user_ttl: PositiveInt = 60 * 60 * 24
    verification_ttl: PositiveInt = 60 * 15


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
    send_timeout: PositiveFloat = 15
    first_retry_delay: PositiveInt = 30
    max_retry_delay: PositiveInt = 60 * 60
    verification_retry_window: PositiveInt = 60 * 15
    onboarded_retry_window: PositiveInt = 60 * 60 * 20


class WorkerConfig(BaseSettings):
    """Worker process settings, read from `WORKER_*` env vars."""

    model_config = SettingsConfigDict(
        env_prefix="WORKER_",
        env_file=".env",
        extra="ignore",
    )

    error_delay: PositiveInt = 30
    http_timeout: PositiveInt = 15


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
