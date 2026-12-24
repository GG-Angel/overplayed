import asyncio
import signal
from collections.abc import Awaitable, Callable, Coroutine
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from typing import Any

from aiohttp import ClientSession, ClientTimeout
from loguru import logger
from redis.asyncio import Redis

from src.cache.client import RedisClient
from src.core.config import Config, PostgresConfig
from src.core.database import build_engine, build_sessionmaker
from src.core.redis import build_redis_pool
from src.services.queue.dispatcher import EmailDispatcher, ResendEmailSender
from src.services.queue.lease import WorkerLeaseLostError, hold_worker_lease
from src.services.queue.processor import QueueProcessor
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

type Step = Callable[[], Awaitable[float]]


async def run_repeatedly(step: Step, wake_event: asyncio.Event) -> None:
    """Run a step forever, after each delay it returns or as soon as it is woken."""
    while True:
        wake_event.clear()

        try:
            delay_seconds = await step()
        except Exception as e:
            logger.exception(f"Worker step failed: {e!r}")
            delay_seconds = _ERROR_DELAY_SECONDS

        with suppress(TimeoutError):
            await asyncio.wait_for(wake_event.wait(), delay_seconds)


async def run_worker(
    postgres_config: PostgresConfig, run_queue_cycle: Step, send_due_emails: Step
) -> None:
    """Wait to become the only worker, then run both steps until the lease is lost."""
    queue_wake_event = asyncio.Event()
    email_wake_event = asyncio.Event()
    listeners = {
        QUEUE_CHANNEL: queue_wake_event.set,
        EMAIL_CHANNEL: email_wake_event.set,
    }

    logger.info("Waiting for the worker lease.")
    async with hold_worker_lease(postgres_config, listeners) as lease_lost:
        logger.info("Took the worker lease.")

        async with asyncio.TaskGroup() as loops:
            queue_loop = loops.create_task(
                run_repeatedly(run_queue_cycle, queue_wake_event)
            )
            email_loop = loops.create_task(
                run_repeatedly(send_due_emails, email_wake_event)
            )

            await lease_lost.wait()
            queue_loop.cancel()
            email_loop.cancel()

        raise WorkerLeaseLostError("Lost the worker lease.")


async def run_until_stopped(worker: Coroutine[Any, Any, None]) -> None:
    """Run a worker until it fails or the process is told to stop."""
    worker_task = asyncio.create_task(worker)
    asyncio.get_running_loop().add_signal_handler(signal.SIGTERM, worker_task.cancel)

    try:
        await worker_task
    except asyncio.CancelledError:
        logger.info("Stopped the worker.")


async def main() -> None:
    config = Config()
    db_engine = build_engine(config.postgres)
    db_sessionmaker = build_sessionmaker(db_engine)

    try:
        async with (
            Redis.from_pool(build_redis_pool(config.redis)) as redis,
            ClientSession(
                timeout=ClientTimeout(total=_HTTP_TIMEOUT_SECONDS)
            ) as http_session,
        ):
            access_token_provider = build_spotify_token_provider(
                http_session, db_sessionmaker, config.spotify, config.encryption_key
            )
            processor = QueueProcessor(
                AccessRequestRepository(db_sessionmaker),
                build_spotify_user_client(
                    http_session, access_token_provider, config.spotify
                ),
                build_spotify_cache(
                    RedisClient(redis), config.spotify, config.encryption_key
                ),
                user_limit=config.queue.user_limit,
                daily_add_limit=config.queue.daily_add_limit,
                access_duration=timedelta(seconds=config.queue.user_ttl),
                poll_interval=config.queue.poll_interval,
                now_factory=_utc_now,
            )
            dispatcher = EmailDispatcher(
                db_sessionmaker,
                ResendEmailSender(config.resend.api_key.get_secret_value()),
                link_ttl=timedelta(seconds=config.queue.verification_ttl),
                now_factory=_utc_now,
            )

            await run_until_stopped(
                run_worker(config.postgres, processor.run_cycle, dispatcher.send_due)
            )
    finally:
        await db_engine.dispose()


def _utc_now() -> datetime:
    return datetime.now(UTC)


if __name__ == "__main__":
    asyncio.run(main())
