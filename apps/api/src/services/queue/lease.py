import asyncio
from collections.abc import AsyncGenerator, Callable, Mapping
from contextlib import asynccontextmanager

import asyncpg

from src.core.config import PostgresConfig

_ADVISORY_LOCK_KEY = 0x6F766572706C6179
_LOCK_RETRY_SECONDS = 1.0


class WorkerLeaseLostError(Exception):
    """Raised when this process may no longer be the only active worker."""


@asynccontextmanager
async def hold_worker_lease(
    config: PostgresConfig,
    listeners: Mapping[str, Callable[[], None]],
) -> AsyncGenerator[asyncio.Event]:
    """Wait to become the only worker, then listen for notifications on each channel.

    The yielded event is set when the connection, and with it the lease, is lost.
    """
    lease_lost = asyncio.Event()

    def report_lease_lost(_: object) -> None:
        lease_lost.set()

    connection = await _connect(config)
    connection.add_termination_listener(report_lease_lost)
    try:
        await _wait_for_lock(connection)

        for channel, on_notification in listeners.items():
            await connection.add_listener(channel, _discard_arguments(on_notification))

        yield lease_lost
    finally:
        connection.remove_termination_listener(report_lease_lost)
        connection.terminate()


async def _connect(config: PostgresConfig) -> asyncpg.Connection:
    return await asyncpg.connect(
        host=config.host,
        port=config.port,
        user=config.user,
        password=config.password.get_secret_value(),
        database=config.db,
    )


async def _wait_for_lock(connection: asyncpg.Connection) -> None:
    while True:
        has_lock = await connection.fetchval(
            "SELECT pg_try_advisory_lock($1)", _ADVISORY_LOCK_KEY
        )
        if has_lock:
            return

        await asyncio.sleep(_LOCK_RETRY_SECONDS)


def _discard_arguments(callback: Callable[[], None]) -> Callable[..., None]:
    """Adapt a callback to asyncpg, which passes details the callback ignores."""

    def call_without_arguments(*_: object) -> None:
        callback()

    return call_without_arguments
