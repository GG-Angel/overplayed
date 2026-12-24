import asyncio
from collections.abc import AsyncGenerator, Callable, Mapping
from contextlib import asynccontextmanager

import asyncpg

from src.core.config import PostgresConfig

_LEASE_KEY = 0x6F766572706C6179
_RETRY_INTERVAL = 1.0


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
    lost = asyncio.Event()

    def report_lost(_: object) -> None:
        lost.set()

    connection = await asyncpg.connect(
        host=config.host,
        port=config.port,
        user=config.user,
        password=config.password.get_secret_value(),
        database=config.db,
    )
    connection.add_termination_listener(report_lost)
    try:
        while not await connection.fetchval(
            "SELECT pg_try_advisory_lock($1)", _LEASE_KEY
        ):
            await asyncio.sleep(_RETRY_INTERVAL)
        for channel, notify in listeners.items():
            await connection.add_listener(channel, _ignore_arguments(notify))

        yield lost
    finally:
        connection.remove_termination_listener(report_lost)
        connection.terminate()


def _ignore_arguments(callback: Callable[[], None]) -> Callable[..., None]:
    def call(*_: object) -> None:
        callback()

    return call
