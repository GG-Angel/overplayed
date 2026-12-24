import asyncio
import signal
import sys
from collections.abc import Awaitable, Callable, Coroutine
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

from aiohttp import ClientSession, ClientTimeout
from loguru import logger
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.cache.client import RedisClient
from src.core.config import Config, PostgresConfig, QueueConfig, ResendConfig
from src.core.database import build_engine, build_sessionmaker
from src.core.redis import build_redis_pool
from src.services.queue.dispatcher import EmailDispatcher, ResendEmailSender
from src.services.queue.lease import WorkerLeaseLostError, hold_worker_lease
from src.services.queue.processor import (
    QueueProcessor,
    SessionTerminator,
    SpotifyUserDirectory,
)
from src.services.queue.requests import (
    EMAIL_CHANNEL,
    QUEUE_CHANNEL,
    AccessRequestRepository,
)
from src.services.queue.spotify.tokens import build_spotify_token_provider
from src.services.queue.spotify.users import build_spotify_user_client
from src.services.spotify.cache import build_spotify_cache

_ERROR_DELAY_SECONDS = 30.0
_HTTP_TIMEOUT_SECONDS = 15.0


class QueueCycleRunner(Protocol):
    """Structural interface for the queue half of the worker."""

    async def run_cycle(self) -> float: ...


class DueEmailSender(Protocol):
    """Structural interface for the email half of the worker."""

    async def send_due(self) -> float: ...


async def run_repeatedly(
    step: Callable[[], Awaitable[float]],
    wake_event: asyncio.Event,
    *,
    error_delay_seconds: float,
) -> None:
    """Run a step forever, after each delay it returns or as soon as it is woken."""
    while True:
        wake_event.clear()

        try:
            delay_seconds = await step()
        except Exception as e:
            logger.exception(
                f"Worker step failed, retrying in {error_delay_seconds}s: {e!r}"
            )
            delay_seconds = error_delay_seconds

        with suppress(TimeoutError):
            async with asyncio.timeout(delay_seconds):
                await wake_event.wait()


async def run_worker(
    postgres_config: PostgresConfig,
    processor: QueueCycleRunner,
    dispatcher: DueEmailSender,
) -> None:
    """Wait to become the only worker, then run both loops until the lease is lost."""
    queue_wake_event = asyncio.Event()
    email_wake_event = asyncio.Event()
    listeners = {
        QUEUE_CHANNEL: queue_wake_event.set,
        EMAIL_CHANNEL: email_wake_event.set,
    }

    logger.info("Waiting for the worker lease.")
    async with hold_worker_lease(postgres_config, listeners) as lease_lost:
        logger.info("Took the worker lease.")

        queue_loop = run_repeatedly(
            processor.run_cycle,
            queue_wake_event,
            error_delay_seconds=_ERROR_DELAY_SECONDS,
        )
        email_loop = run_repeatedly(
            dispatcher.send_due,
            email_wake_event,
            error_delay_seconds=_ERROR_DELAY_SECONDS,
        )
        await _run_while_leased(lease_lost, queue_loop, email_loop)


async def run_until_stopped(worker: Coroutine[Any, Any, None]) -> int:
    """Run a worker until it ends or a signal stops it, and return the exit code."""
    worker_task = asyncio.create_task(worker)

    event_loop = asyncio.get_running_loop()
    for stop_signal in (signal.SIGTERM, signal.SIGINT):
        event_loop.add_signal_handler(stop_signal, worker_task.cancel)

    try:
        await worker_task
    except asyncio.CancelledError:
        logger.info("Stopped the worker.")
    except WorkerLeaseLostError:
        logger.error("Lost the worker lease, exiting.")
        return 1

    return 0


async def main() -> int:
    return await run_until_stopped(_run_configured_worker(Config()))


async def _run_while_leased(
    lease_lost: asyncio.Event, *loops: Coroutine[Any, Any, None]
) -> None:
    """Run until any of the loops ends, and stop all of them if the lease is lost."""
    loop_tasks = [asyncio.create_task(loop) for loop in loops]
    lease_lost_task = asyncio.create_task(lease_lost.wait())
    all_tasks = [*loop_tasks, lease_lost_task]

    try:
        ended_tasks, _ = await asyncio.wait(
            all_tasks, return_when=asyncio.FIRST_COMPLETED
        )
    finally:
        for task in all_tasks:
            task.cancel()
        await asyncio.gather(*all_tasks, return_exceptions=True)

    if lease_lost.is_set():
        raise WorkerLeaseLostError

    for task in ended_tasks:
        task.result()


async def _run_configured_worker(config: Config) -> None:
    db_engine = build_engine(config.postgres)
    db_sessionmaker = build_sessionmaker(db_engine)
    redis_pool = build_redis_pool(config.redis)
    redis = Redis(connection_pool=redis_pool)
    http_timeout = ClientTimeout(total=_HTTP_TIMEOUT_SECONDS)

    try:
        async with ClientSession(timeout=http_timeout) as http_session:
            access_token_provider = build_spotify_token_provider(
                http_session, db_sessionmaker, config.spotify, config.encryption_key
            )
            spotify_users = build_spotify_user_client(
                http_session, access_token_provider, config.spotify
            )
            spotify_cache = build_spotify_cache(
                RedisClient(redis), config.spotify, config.encryption_key
            )

            processor = _build_processor(
                db_sessionmaker, spotify_users, spotify_cache, config.queue
            )
            dispatcher = _build_dispatcher(db_sessionmaker, config.queue, config.resend)
            await run_worker(config.postgres, processor, dispatcher)
    finally:
        await redis.aclose()
        await db_engine.dispose()
        await redis_pool.disconnect()


def _build_processor(
    db_sessionmaker: async_sessionmaker[AsyncSession],
    spotify_users: SpotifyUserDirectory,
    session_terminator: SessionTerminator,
    queue_config: QueueConfig,
) -> QueueProcessor:
    return QueueProcessor(
        AccessRequestRepository(db_sessionmaker),
        spotify_users,
        session_terminator,
        user_limit=queue_config.user_limit,
        daily_add_limit=queue_config.daily_add_limit,
        access_duration=timedelta(seconds=queue_config.user_ttl),
        poll_interval=queue_config.poll_interval,
        now_factory=_utc_now,
    )


def _build_dispatcher(
    db_sessionmaker: async_sessionmaker[AsyncSession],
    queue_config: QueueConfig,
    resend_config: ResendConfig,
) -> EmailDispatcher:
    return EmailDispatcher(
        db_sessionmaker,
        ResendEmailSender(resend_config.api_key.get_secret_value()),
        link_ttl=timedelta(seconds=queue_config.verification_ttl),
        now_factory=_utc_now,
    )


def _utc_now() -> datetime:
    return datetime.now(UTC)


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
