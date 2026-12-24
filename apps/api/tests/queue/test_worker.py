import asyncio
import inspect
import signal
from collections.abc import AsyncIterator, Awaitable, Callable, Coroutine
from contextlib import asynccontextmanager
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import EmailConfig
from src.database.schemas import AccessStatus
from src.services.queue.dispatcher import EmailDispatcher
from src.services.queue.notifications import listen_for_notifications
from src.services.queue.processor import QueueProcessor
from src.services.queue.requests import QUEUE_CHANNEL
from src.worker import run_repeatedly, run_until_stopped, run_worker
from tests.queue.helpers import NOW, FakeSpotify, RecordingSender, queue_user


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


async def kill_listening_connection(
    db_sessionmaker: async_sessionmaker[AsyncSession],
) -> None:
    async with db_sessionmaker() as db_session:
        killed = await db_session.scalars(
            text(
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity"
                " WHERE query LIKE 'LISTEN %'"
            )
        )
        assert list(killed) == [True]


async def never_finish() -> float:
    await asyncio.Event().wait()
    return 300.0


class NoOpSessionTerminator:
    async def end_all_sessions(self, email: str) -> None:
        pass


async def test_clicking_a_link_wakes_the_worker(postgres_config, repo):
    woken = asyncio.Event()
    async with listen_for_notifications(postgres_config, {QUEUE_CHANNEL: woken.set}):
        await queue_user(repo, "a@x.com", NOW)
        await asyncio.wait_for(woken.wait(), timeout=5)


async def test_link_clicked_while_worker_is_down(
    postgres_config, db_sessionmaker, repo
):
    await queue_user(repo, "a@x.com", NOW)
    spotify = FakeSpotify()

    processor = QueueProcessor(
        repo,
        spotify,
        NoOpSessionTerminator(),
        user_limit=5,
        daily_add_limit=5,
        access_duration=timedelta(hours=24),
        poll_interval=300,
        recheck_delay=30,
        now_factory=lambda: NOW,
    )
    dispatcher = EmailDispatcher(
        db_sessionmaker,
        RecordingSender(),
        EmailConfig(),
        link_ttl=timedelta(minutes=15),
        now_factory=lambda: NOW,
    )

    async def is_active():
        return (await repo.get_by_email("a@x.com")).status == AccessStatus.ACTIVE

    async with running(
        run_worker(
            postgres_config, processor.run_cycle, dispatcher.send_due, error_delay=30
        )
    ):
        await eventually(is_active)


async def test_loop_continues_after_an_error():
    event_loop = asyncio.get_running_loop()
    called_at = []

    async def step():
        called_at.append(event_loop.time())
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


@pytest.mark.parametrize("blocked", ["queue", "emails"])
async def test_loops_do_not_wait_for_each_other(postgres_config, repo, blocked):
    calls = []

    async def step():
        calls.append(None)
        return 300.0

    steps = {"queue": step, "emails": step, blocked: never_finish}

    async with running(
        run_worker(postgres_config, steps["queue"], steps["emails"], error_delay=30)
    ):
        await eventually(lambda: len(calls) == 1)
        await queue_user(repo, "a@x.com", NOW)
        await eventually(lambda: len(calls) == 2)


async def test_lost_connection_stops_both_loops(postgres_config, db_sessionmaker):
    started = []
    stopped = []

    def build_step(name):
        async def step():
            started.append(name)
            try:
                return await never_finish()
            finally:
                await asyncio.sleep(0.05)
                stopped.append(name)

        return step

    async with running(
        run_worker(
            postgres_config, build_step("queue"), build_step("emails"), error_delay=30
        )
    ) as worker:
        await eventually(lambda: len(started) == 2)
        await kill_listening_connection(db_sessionmaker)
        with pytest.raises(ConnectionError):
            await asyncio.wait_for(worker, timeout=5)
        assert sorted(stopped) == ["emails", "queue"]


async def test_worker_stops_on_sigterm(postgres_config):
    started = asyncio.Event()

    async def step():
        started.set()
        return await never_finish()

    async with running(
        run_until_stopped(run_worker(postgres_config, step, step, error_delay=30))
    ) as worker:
        await asyncio.wait_for(started.wait(), timeout=5)
        signal.raise_signal(signal.SIGTERM)
        await asyncio.wait_for(worker, timeout=2)
