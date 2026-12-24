import asyncio
import inspect
import signal
from collections.abc import AsyncIterator, Awaitable, Callable, Coroutine
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass
from datetime import timedelta
from types import CoroutineType
from typing import Any

import asyncpg
import pytest
from loguru import logger
from sqlalchemy import Row, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import PostgresConfig
from src.database.schemas import AccessStatus
from src.services.queue.dispatcher import EmailDispatcher
from src.services.queue.lease import WorkerLeaseLostError, hold_worker_lease
from src.services.queue.processor import QueueProcessor
from src.services.queue.requests import QUEUE_CHANNEL
from src.worker import run_repeatedly, run_until_stopped, run_worker
from tests.queue.helpers import NOW, FakeSpotify, RecordingSender, queue_user

type Step = Callable[[], CoroutineType[Any, Any, float]]


async def eventually(predicate: Callable[[], bool | Awaitable[bool]]) -> None:
    async with asyncio.timeout(5):
        while True:
            outcome = predicate()
            if inspect.isawaitable(outcome):
                outcome = await outcome
            if outcome:
                return
            await asyncio.sleep(0.01)


@asynccontextmanager
async def running[T](
    coroutine: Coroutine[Any, Any, T],
) -> AsyncIterator[asyncio.Task[T]]:
    task = asyncio.create_task(coroutine)
    try:
        yield task
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def kill_lease_connection(sessions: async_sessionmaker[AsyncSession]) -> None:
    async with sessions() as session:
        killed = await session.scalars(
            text(
                "SELECT pg_terminate_backend(pid) FROM pg_locks"
                " WHERE locktype = 'advisory' AND granted"
            )
        )
        assert list(killed) == [True]


async def lease_is_free(sessions: async_sessionmaker[AsyncSession]) -> bool:
    async with sessions() as session:
        locks = await session.execute(
            text(
                "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted"
            )
        )
        return locks.scalar_one() == 0


async def get_standbys(sessions: async_sessionmaker[AsyncSession]) -> list[Row]:
    async with sessions() as session:
        standbys = await session.execute(
            text(
                "SELECT pid, state, backend_xmin FROM pg_stat_activity"
                " WHERE query LIKE '%advisory_lock%' AND pid != pg_backend_pid()"
                " AND pid NOT IN (SELECT pid FROM pg_locks"
                " WHERE locktype = 'advisory' AND granted)"
            )
        )
        return list(standbys)


async def standby_is_waiting(sessions: async_sessionmaker[AsyncSession]) -> bool:
    return len(await get_standbys(sessions)) == 1


async def has_no_standby(sessions: async_sessionmaker[AsyncSession]) -> bool:
    return await get_standbys(sessions) == []


@asynccontextmanager
async def freezable_proxy(
    config: PostgresConfig,
) -> AsyncIterator[tuple[PostgresConfig, asyncio.Event]]:
    """Forward to Postgres until frozen, then drop all data but stay connected."""
    frozen = asyncio.Event()

    async def forward(
        reader: asyncio.StreamReader, writer: asyncio.StreamWriter
    ) -> None:
        with suppress(ConnectionError):
            while data := await reader.read(65536):
                if not frozen.is_set():
                    writer.write(data)
        writer.close()

    async def connect(
        client_reader: asyncio.StreamReader, client_writer: asyncio.StreamWriter
    ) -> None:
        reader, writer = await asyncio.open_connection(config.host, config.port)
        await asyncio.gather(
            forward(client_reader, writer), forward(reader, client_writer)
        )

    async with await asyncio.start_server(connect, "127.0.0.1", 0) as server:
        host, port = server.sockets[0].getsockname()
        try:
            yield config.model_copy(update={"host": host, "port": port}), frozen
        finally:
            await asyncio.sleep(0.05)
            server.close_clients()


async def do_nothing() -> None:
    pass


async def idle() -> float:
    return 300.0


async def block() -> float:
    await asyncio.Event().wait()
    return 300.0


@dataclass
class FakeWork:
    """Stands in for the processor and the dispatcher."""

    run_cycle: Step = idle
    send_due: Step = idle


async def wait_for_lease(config: PostgresConfig, **options: float) -> None:
    async with hold_worker_lease(config, {}, **options):
        pass


class NoSessions:
    async def end_all_sessions(self, email: str) -> None:
        pass


async def test_only_one_worker_holds_the_lease(postgres_config):
    order = []
    release = asyncio.Event()

    async def worker(name):
        async with hold_worker_lease(postgres_config, {}):
            order.append(name)
            await release.wait()

    first = asyncio.create_task(worker("first"))
    await eventually(lambda: order == ["first"])
    second = asyncio.create_task(worker("second"))
    await asyncio.sleep(0.3)
    assert order == ["first"]
    release.set()
    await asyncio.gather(first, second)
    assert order == ["first", "second"]


async def test_waiting_standby_holds_no_snapshot(postgres_config, sessions):
    async def standby_is_idle():
        return [
            (row.state, row.backend_xmin) for row in await get_standbys(sessions)
        ] == [("idle", None)]

    async with (
        hold_worker_lease(postgres_config, {}),
        running(wait_for_lease(postgres_config)),
    ):
        await eventually(standby_is_idle)


async def test_killed_standby_ends_with_an_error(postgres_config, sessions):
    async with (
        hold_worker_lease(postgres_config, {}),
        running(wait_for_lease(postgres_config)) as standby,
    ):
        await eventually(lambda: standby_is_waiting(sessions))
        [row] = await get_standbys(sessions)
        async with sessions() as session:
            await session.execute(
                text("SELECT pg_terminate_backend(:pid)"), {"pid": row.pid}
            )
        await asyncio.wait([standby], timeout=5)
        assert standby.done()
        assert isinstance(
            standby.exception(), (asyncpg.PostgresError, asyncpg.InterfaceError)
        )


async def test_unresponsive_standby_ends_with_an_error(postgres_config, sessions):
    async with (
        hold_worker_lease(postgres_config, {}),
        freezable_proxy(postgres_config) as (proxied_config, frozen),
        running(
            wait_for_lease(proxied_config, retry_interval=0.05, response_timeout=0.2)
        ) as standby,
    ):
        await eventually(lambda: standby_is_waiting(sessions))
        frozen.set()
        await asyncio.wait([standby], timeout=5)
        assert standby.done()
        assert isinstance(standby.exception(), TimeoutError)


async def test_lease_connection_uses_tcp_keepalives(postgres_config, monkeypatch):
    connections = []
    connect = asyncpg.connect

    async def recording_connect(**options):
        connections.append(await connect(**options))
        return connections[-1]

    monkeypatch.setattr(asyncpg, "connect", recording_connect)
    async with hold_worker_lease(postgres_config, {}):
        [connection] = connections
        settings = await connection.fetch(
            "SELECT name, setting FROM pg_settings WHERE name LIKE 'tcp_keepalives_%'"
        )

    assert dict(settings) == {
        "tcp_keepalives_idle": "30",
        "tcp_keepalives_interval": "10",
        "tcp_keepalives_count": "3",
    }


async def test_killed_connection_reports_the_lease_lost(postgres_config, sessions):
    async with hold_worker_lease(postgres_config, {}) as lost:
        await kill_lease_connection(sessions)
        await asyncio.wait_for(lost.wait(), timeout=5)


async def test_unresponsive_connection_reports_the_lease_lost(
    postgres_config, sessions
):
    async with freezable_proxy(postgres_config) as (proxied_config, frozen):
        async with hold_worker_lease(
            proxied_config, {}, health_check_interval=0.05, response_timeout=0.2
        ) as lost:
            await asyncio.sleep(0.3)
            assert not lost.is_set()
            frozen.set()
            await asyncio.wait_for(lost.wait(), timeout=5)
        await eventually(lambda: lease_is_free(sessions))


async def test_releasing_the_lease_is_not_reported_as_losing_it(
    postgres_config, sessions
):
    warnings = []
    sink = logger.add(warnings.append, level="WARNING")
    try:
        async with hold_worker_lease(postgres_config, {}) as lost:
            pass
    finally:
        logger.remove(sink)

    await eventually(lambda: lease_is_free(sessions))
    assert not lost.is_set()
    assert warnings == []


async def test_clicking_a_link_wakes_the_worker(postgres_config, repo):
    woken = asyncio.Event()
    async with hold_worker_lease(postgres_config, {QUEUE_CHANNEL: woken.set}):
        await queue_user(repo, "a@x.com", NOW)
        await asyncio.wait_for(woken.wait(), timeout=5)


async def test_link_clicked_while_worker_is_down(postgres_config, sessions, repo):
    await queue_user(repo, "a@x.com", NOW)
    spotify = FakeSpotify()

    processor = QueueProcessor(
        repo,
        spotify,
        NoSessions(),
        user_limit=5,
        daily_add_limit=5,
        access_duration=timedelta(hours=24),
        poll_interval=300,
        now_factory=lambda: NOW,
    )
    dispatcher = EmailDispatcher(
        sessions,
        RecordingSender(),
        link_ttl=timedelta(minutes=15),
        now_factory=lambda: NOW,
    )

    async def is_active():
        return (await repo.get("a@x.com")).status == AccessStatus.ACTIVE

    async with running(
        run_worker(postgres_config, processor, dispatcher, on_leader=do_nothing)
    ):
        await eventually(is_active)


async def test_loop_continues_after_an_error():
    loop = asyncio.get_running_loop()
    called_at = []

    async def step():
        called_at.append(loop.time())
        if len(called_at) == 1:
            raise RuntimeError("Spotify is down")
        return 300.0

    async with running(run_repeatedly(step, asyncio.Event(), error_delay=0.1)):
        await eventually(lambda: len(called_at) == 2)

    assert called_at[1] - called_at[0] >= 0.09


async def test_wake_during_a_step_is_not_lost():
    wake = asyncio.Event()
    calls = []

    async def step():
        calls.append(None)
        if len(calls) == 1:
            wake.set()
        return 300.0

    async with running(run_repeatedly(step, wake, error_delay=300)):
        await eventually(lambda: len(calls) == 2)
        await asyncio.sleep(0.05)
        assert len(calls) == 2


@pytest.mark.parametrize("blocked", ["run_cycle", "send_due"])
async def test_loops_do_not_wait_for_each_other(postgres_config, repo, blocked):
    calls = []

    async def step():
        calls.append(None)
        return 300.0

    work = FakeWork(run_cycle=step, send_due=step)
    setattr(work, blocked, block)

    async with running(run_worker(postgres_config, work, work, on_leader=do_nothing)):
        await eventually(lambda: len(calls) == 1)
        await queue_user(repo, "a@x.com", NOW)
        await eventually(lambda: len(calls) == 2)


async def test_standby_takes_over_after_a_lost_lease(postgres_config, sessions):
    started = []
    stopped = []

    def build_work(worker):
        def build_step(name):
            async def step():
                started.append((worker, name))
                try:
                    return await block()
                finally:
                    await asyncio.sleep(0.05)
                    stopped.append((worker, name))

            return step

        return FakeWork(run_cycle=build_step("queue"), send_due=build_step("emails"))

    def start(worker):
        work = build_work(worker)
        return running(run_worker(postgres_config, work, work, on_leader=do_nothing))

    async with start("first") as first:
        await eventually(lambda: len(started) == 2)
        async with start("second"):
            await eventually(lambda: standby_is_waiting(sessions))
            assert len(started) == 2

            await kill_lease_connection(sessions)
            with pytest.raises(WorkerLeaseLostError):
                await asyncio.wait_for(first, timeout=5)
            assert sorted(stopped) == [("first", "emails"), ("first", "queue")]
            await eventually(
                lambda: (
                    sorted(started[2:]) == [("second", "emails"), ("second", "queue")]
                )
            )


async def test_lease_lost_while_preparing_to_lead(postgres_config, sessions):
    async def on_leader():
        await kill_lease_connection(sessions)
        await block()

    work = FakeWork()
    with pytest.raises(WorkerLeaseLostError):
        async with asyncio.timeout(5):
            await run_worker(postgres_config, work, work, on_leader=on_leader)


async def test_failure_while_preparing_to_lead_ends_the_worker(
    postgres_config, sessions
):
    calls = []

    async def step():
        calls.append(None)
        return 300.0

    async def on_leader():
        raise RuntimeError("no refresh token")

    work = FakeWork(run_cycle=step, send_due=step)
    with pytest.raises(RuntimeError, match="no refresh token"):
        await run_worker(postgres_config, work, work, on_leader=on_leader)

    assert calls == []
    await eventually(lambda: lease_is_free(sessions))


async def test_loop_that_ends_unexpectedly_stops_the_other(postgres_config):
    stopped = []

    async def run_cycle():
        try:
            return await block()
        finally:
            stopped.append("queue")

    async def send_due():
        raise asyncio.CancelledError

    work = FakeWork(run_cycle=run_cycle, send_due=send_due)
    with pytest.raises(RuntimeError, match="cancelled from within"):
        async with asyncio.timeout(5):
            await run_worker(postgres_config, work, work, on_leader=do_nothing)
    assert stopped == ["queue"]


async def test_waiting_standby_stops_on_sigterm(postgres_config, sessions):
    work = FakeWork()
    async with (
        hold_worker_lease(postgres_config, {}),
        running(
            run_until_stopped(
                run_worker(postgres_config, work, work, on_leader=do_nothing)
            )
        ) as standby,
    ):
        await eventually(lambda: standby_is_waiting(sessions))
        signal.raise_signal(signal.SIGTERM)
        assert await asyncio.wait_for(standby, timeout=2) == 0
        await eventually(lambda: has_no_standby(sessions))


async def test_lost_lease_exits_with_1():
    async def lose_the_lease():
        raise WorkerLeaseLostError

    assert await run_until_stopped(lose_the_lease()) == 1
