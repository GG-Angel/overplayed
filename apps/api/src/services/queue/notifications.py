import asyncio
from collections.abc import AsyncGenerator, Callable, Mapping
from contextlib import asynccontextmanager

import asyncpg

from src.core.config import PostgresConfig


@asynccontextmanager
async def listen_for_notifications(
    config: PostgresConfig,
    listeners: Mapping[str, Callable[[], None]],
) -> AsyncGenerator[asyncio.Event]:
    """Call each channel's listener whenever Postgres sends it a notification.

    The yielded event is set when the connection is lost.
    """
    connection_lost = asyncio.Event()

    def report_connection_lost(_: object) -> None:
        connection_lost.set()

    connection = await asyncpg.connect(
        host=config.host,
        port=config.port,
        user=config.user,
        password=config.password.get_secret_value(),
        database=config.db,
    )
    connection.add_termination_listener(report_connection_lost)
    try:
        for channel, on_notification in listeners.items():
            await connection.add_listener(channel, _discard_arguments(on_notification))

        yield connection_lost
    finally:
        connection.remove_termination_listener(report_connection_lost)
        connection.terminate()


def _discard_arguments(callback: Callable[[], None]) -> Callable[..., None]:
    """Adapt a callback to asyncpg, which passes details the callback ignores."""

    def call_without_arguments(*_: object) -> None:
        callback()

    return call_without_arguments
