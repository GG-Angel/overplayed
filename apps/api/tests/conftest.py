import os
from collections.abc import AsyncIterator, Iterator

os.environ.update(
    {
        "APP_FRONTEND_URL": "http://localhost:3000",
        "SPOTIFY_CLIENT_ID": "client-id",
        "SPOTIFY_CLIENT_SECRET": "client-secret",
        "SPOTIFY_AUTH_CLIENT_ID": "auth-client-id",
        "SPOTIFY_REFRESH_TOKEN": "refresh-token",
        "POSTGRES_USER": "postgres",
        "POSTGRES_PASSWORD": "postgres",
        "POSTGRES_HOST": "localhost",
        "POSTGRES_PORT": "5432",
        "POSTGRES_DB": "postgres",
        "REDIS_USER": "default",
        "REDIS_PASSWORD": "redis",
        "REDIS_HOST": "localhost",
        "REDIS_PORT": "6379",
        "ENCRYPTION_KEY": "MDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDA=",
        "CLOUDFLARE_TURNSTILE_SECRET": "turnstile-secret",
        "RESEND_API_KEY": "resend-api-key",
    }
)

import pytest
from alembic.config import Config
from fakeredis.aioredis import FakeRedis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool
from testcontainers.community.postgres import PostgresContainer
from testcontainers.community.redis import RedisContainer

from alembic import command
from src.core.config import PostgresConfig, RedisConfig
from src.core.database import build_sessionmaker


@pytest.fixture(scope="session")
def postgres_config() -> Iterator[PostgresConfig]:
    with PostgresContainer("postgres:18.4-alpine3.24") as postgres:
        os.environ.update(
            {
                "POSTGRES_USER": postgres.username,
                "POSTGRES_PASSWORD": postgres.password,
                "POSTGRES_HOST": postgres.get_container_host_ip(),
                "POSTGRES_PORT": str(postgres.get_exposed_port(5432)),
                "POSTGRES_DB": postgres.dbname,
            }
        )
        command.upgrade(Config("alembic.ini"), "head")
        yield PostgresConfig()


@pytest.fixture
async def db_sessionmaker(
    postgres_config: PostgresConfig,
) -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    engine = create_async_engine(str(postgres_config.url), poolclass=NullPool)
    async with engine.begin() as connection:
        await connection.execute(
            text(
                "TRUNCATE access_requests, email_jobs, user_additions, "
                "spotify_credentials, users CASCADE"
            )
        )
    yield build_sessionmaker(engine)
    await engine.dispose()


@pytest.fixture(scope="session")
def redis_config() -> Iterator[RedisConfig]:
    with RedisContainer("redis:8.10.2-alpine", password="redis") as redis:
        os.environ.update(
            {
                "REDIS_HOST": redis.get_container_host_ip(),
                "REDIS_PORT": str(redis.get_exposed_port(6379)),
            }
        )
        yield RedisConfig()


@pytest.fixture
async def redis_client() -> AsyncIterator[FakeRedis]:
    client = FakeRedis(decode_responses=True)
    yield client
    await client.aclose()
