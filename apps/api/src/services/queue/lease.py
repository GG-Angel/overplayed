import asyncio
from collections.abc import AsyncGenerator, Callable, Mapping
from contextlib import asynccontextmanager

import asyncpg
from loguru import logger

from src.core.config import PostgresConfig

_LEASE_KEY = 0x6F766572706C6179
_HEALTH_CHECK_INTERVAL = 10.0
_RESPONSE_TIMEOUT = 5.0
_RETRY_INTERVAL = 1.0
_TCP_KEEPALIVES = {
    "tcp_keepalives_idle": "30",
    "tcp_keepalives_interval": "10",
    "tcp_keepalives_count": "3",
}


class WorkerLeaseLostError(Exception):
    """Raised when this process may no longer be the only active worker."""


@asynccontextmanager
async def hold_worker_lease(
    config: PostgresConfig,
    listeners: Mapping[str, Callable[[], None]],
    *,
    health_check_interval: float = _HEALTH_CHECK_INTERVAL,
    response_timeout: float = _RESPONSE_TIMEOUT,
    retry_interval: float = _RETRY_INTERVAL,
) -> AsyncGenerator[asyncio.Event]:
    """Wait to become the only worker, then listen for notifications on each channel.

    The yielded event is set when the connection, and with it the lease, is lost.
    """
    lost = asyncio.Event()

    def report_lost(_: object) -> None:
        lost.set()

    connection = await asyncpg.connect(
        host=config.host,
        port=config.port,
        user=config.user,
        password=config.password.get_secret_value(),
        database=config.db,
        server_settings=_TCP_KEEPALIVES,
    )
    connection.add_termination_listener(report_lost)
    try:
        while not await connection.fetchval(
            "SELECT pg_try_advisory_lock($1)", _LEASE_KEY, timeout=response_timeout
        ):
            await asyncio.sleep(retry_interval)
        for channel, notify in listeners.items():
            await connection.add_listener(channel, _ignore_arguments(notify))

        health_checks = asyncio.create_task(
            _check_health(
                connection,
                lost,
                interval=health_check_interval,
                timeout=response_timeout,
            )
        )
        try:
            yield lost
        finally:
            health_checks.cancel()
            await asyncio.gather(health_checks, return_exceptions=True)
    finally:
        connection.remove_termination_listener(report_lost)
        connection.terminate()


async def _check_health(
    connection: asyncpg.Connection,
    lost: asyncio.Event,
    *,
    interval: float,
    timeout: float,
) -> None:
    """Report the lease lost once the connection stops answering."""
    while not lost.is_set():
        await asyncio.sleep(interval)
        try:
            await connection.execute("SELECT 1", timeout=timeout)
        except Exception as e:
            logger.warning(f"Worker lease connection failed a health check: {e!r}")
            lost.set()


def _ignore_arguments(callback: Callable[[], None]) -> Callable[..., None]:
    def call(*_: object) -> None:
        callback()

    return call
