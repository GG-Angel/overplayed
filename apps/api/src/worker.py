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

_ERROR_DELAY = 30.0
_HTTP_TIMEOUT = 15.0


class QueueCycleRunner(Protocol):
    """Structural interface for the queue half of the worker."""

    async def run_cycle(self) -> float: ...


class DueEmailSender(Protocol):
    """Structural interface for the email half of the worker."""

    async def send_due(self) -> float: ...


async def run_repeatedly(
    step: Callable[[], Awaitable[float]], wake: asyncio.Event, *, error_delay: float
) -> None:
    """Run a step forever, after each delay it returns or as soon as it is woken."""
    while True:
        wake.clear()
        try:
            delay = await step()
        except Exception as e:
            logger.exception(f"Worker step failed, retrying in {error_delay}s: {e!r}")
            delay = error_delay
        with suppress(TimeoutError):
            async with asyncio.timeout(delay):
                await wake.wait()


async def run_worker(
    config: PostgresConfig,
    processor: QueueCycleRunner,
    dispatcher: DueEmailSender,
    *,
    on_leader: Callable[[], Awaitable[None]],
) -> None:
    """Wait to become the only worker, then run both loops until the lease is lost."""
    queue_wake = asyncio.Event()
    email_wake = asyncio.Event()
    listeners = {QUEUE_CHANNEL: queue_wake.set, EMAIL_CHANNEL: email_wake.set}

    logger.info("Waiting for the worker lease.")
    async with hold_worker_lease(config, listeners) as lease_lost:
        logger.info("Took the worker lease.")
        await _run_while_leased(lease_lost, on_leader())
        await _run_while_leased(
            lease_lost,
            run_repeatedly(processor.run_cycle, queue_wake, error_delay=_ERROR_DELAY),
            run_repeatedly(dispatcher.send_due, email_wake, error_delay=_ERROR_DELAY),
        )


async def run_until_stopped(worker: Coroutine[Any, Any, None]) -> int:
    """Run a worker until it ends or a signal stops it, and return the exit code."""
    task = asyncio.create_task(worker)
    loop = asyncio.get_running_loop()
    for stop_signal in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(stop_signal, task.cancel)

    try:
        await task
    except asyncio.CancelledError:
        logger.info("Stopped the worker.")
    except WorkerLeaseLostError:
        logger.error("Lost the worker lease, exiting.")
        return 1
    return 0


async def main() -> int:
    return await run_until_stopped(_run_configured_worker(Config()))


async def _run_while_leased(lease_lost: asyncio.Event, *work: Awaitable[None]) -> None:
    """Run until any of the work ends, and stop all of it if the lease is lost."""
    tasks = [asyncio.ensure_future(awaitable) for awaitable in work]
    lease_watch = asyncio.create_task(lease_lost.wait())
    try:
        ended, _ = await asyncio.wait(
            [*tasks, lease_watch], return_when=asyncio.FIRST_COMPLETED
        )
    finally:
        for task in (*tasks, lease_watch):
            task.cancel()
        await asyncio.gather(*tasks, lease_watch, return_exceptions=True)

    if lease_lost.is_set():
        raise WorkerLeaseLostError
    for task in ended:
        if task.cancelled():
            raise RuntimeError("Part of the worker was cancelled from within.")
        task.result()


async def _run_configured_worker(config: Config) -> None:
    db_engine = build_engine(config.postgres)
    db_sessionmaker = build_sessionmaker(db_engine)
    redis_pool = build_redis_pool(config.redis)
    redis = Redis(connection_pool=redis_pool)

    try:
        async with ClientSession(timeout=ClientTimeout(total=_HTTP_TIMEOUT)) as http:
            token_provider = build_spotify_token_provider(
                http, redis, config.spotify, config.redis
            )
            await run_worker(
                config.postgres,
                _build_processor(
                    db_sessionmaker,
                    build_spotify_user_client(http, token_provider, config.spotify),
                    build_spotify_cache(
                        RedisClient(redis), config.spotify, config.redis
                    ),
                    config.queue,
                ),
                _build_dispatcher(db_sessionmaker, config.queue, config.resend),
                on_leader=lambda: token_provider.seed_token(
                    config.spotify.refresh_token.get_secret_value()
                ),
            )
    finally:
        await redis.aclose()
        await db_engine.dispose()
        await redis_pool.disconnect()


def _build_processor(
    db_sessionmaker: async_sessionmaker[AsyncSession],
    spotify: SpotifyUserDirectory,
    sessions: SessionTerminator,
    config: QueueConfig,
) -> QueueProcessor:
    return QueueProcessor(
        AccessRequestRepository(db_sessionmaker),
        spotify,
        sessions,
        user_limit=config.user_limit,
        daily_add_limit=config.daily_add_limit,
        access_duration=timedelta(seconds=config.user_ttl),
        poll_interval=config.poll_interval,
        now_factory=_utc_now,
    )


def _build_dispatcher(
    db_sessionmaker: async_sessionmaker[AsyncSession],
    config: QueueConfig,
    resend: ResendConfig,
) -> EmailDispatcher:
    return EmailDispatcher(
        db_sessionmaker,
        ResendEmailSender(resend.api_key.get_secret_value()),
        link_ttl=timedelta(seconds=config.verification_ttl),
        now_factory=_utc_now,
    )


def _utc_now() -> datetime:
    return datetime.now(UTC)


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
