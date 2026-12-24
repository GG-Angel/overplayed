import asyncio
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any, Protocol

import resend
from loguru import logger
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.database.schemas import (
    AccessRequestRow,
    AccessStatus,
    EmailJobRow,
    EmailJobStatus,
    EmailKind,
)

EMAIL_POLL_INTERVAL = 30.0

_SEND_TIMEOUT = 15.0
_FIRST_RETRY_DELAY = 30
_MAX_RETRY_DELAY = 3600
_TEMPLATE_IDS = {
    EmailKind.VERIFICATION: "email-verification",
    EmailKind.ONBOARDED: "onboarded-email",
}
_GIVE_UP_AFTER = {
    EmailKind.VERIFICATION: timedelta(minutes=15),
    EmailKind.ONBOARDED: timedelta(hours=20),
}


class EmailSender(Protocol):
    """Structural interface for a client that can send a templated email."""

    async def send_async(
        self,
        *,
        to: str,
        template_id: str,
        variables: dict[str, str],
        idempotency_key: str,
    ) -> None: ...


class ResendEmailSender:
    """Adapter that sends a templated email through the Resend API."""

    def __init__(self, api_key: str):
        resend.api_key = api_key

    async def send_async(
        self,
        *,
        to: str,
        template_id: str,
        variables: dict[str, str],
        idempotency_key: str,
    ) -> None:
        await resend.Emails.send_async(
            {
                "to": to,
                "template": {
                    "id": template_id,
                    "variables": {**variables},
                },
            },
            {"idempotency_key": idempotency_key},
        )


class EmailDispatcher:
    """Sends the emails saved in Postgres, retrying the ones that fail."""

    def __init__(
        self,
        sessions: async_sessionmaker[AsyncSession],
        sender: EmailSender,
        *,
        link_ttl: timedelta,
        now_factory: Callable[[], datetime],
    ):
        self._sessions = sessions
        self._sender = sender
        self._link_ttl = link_ttl
        self._now_factory = now_factory

    async def send_due(self) -> float:
        """Send every due email and return the seconds until the next run."""
        while await self._process_next_job():
            pass
        return EMAIL_POLL_INTERVAL

    async def _process_next_job(self) -> bool:
        next_due = (
            select(EmailJobRow, AccessRequestRow)
            .join(
                AccessRequestRow, AccessRequestRow.id == EmailJobRow.access_request_id
            )
            .where(
                EmailJobRow.status == EmailJobStatus.PENDING,
                EmailJobRow.next_attempt_at <= self._now_factory(),
            )
            .order_by(EmailJobRow.next_attempt_at, EmailJobRow.id)
            .limit(1)
            .with_for_update(of=EmailJobRow, skip_locked=True)
        )

        async with self._sessions.begin() as session:
            due = (await session.execute(next_due)).first()
            if due is None:
                return False

            job, request = due
            if job.created_at < request.requested_at:
                await self._update_job(session, job, status=EmailJobStatus.FAILED)
                logger.info(f"Dropped superseded email job {job.id}")
            else:
                await self._send(session, job, request.email)
        return True

    async def _send(
        self, session: AsyncSession, job: EmailJobRow, recipient: str
    ) -> None:
        try:
            async with asyncio.timeout(_SEND_TIMEOUT):
                await self._sender.send_async(
                    to=recipient,
                    template_id=_TEMPLATE_IDS[job.kind],
                    variables=job.variables,
                    idempotency_key=(
                        f"access-email-{job.id}-{int(job.created_at.timestamp())}"
                    ),
                )
        except Exception as e:
            await self._record_failure(session, job, e)
        else:
            await self._record_success(session, job)

    async def _record_success(self, session: AsyncSession, job: EmailJobRow) -> None:
        await self._update_job(session, job, status=EmailJobStatus.SENT)
        if job.kind == EmailKind.VERIFICATION:
            await self._update_pending_request(
                session, job, token_expires_at=self._now_factory() + self._link_ttl
            )
        logger.info(f"Sent email job {job.id}")

    async def _record_failure(
        self, session: AsyncSession, job: EmailJobRow, error: Exception
    ) -> None:
        now = self._now_factory()
        attempts = job.attempts + 1

        if now - job.created_at >= _GIVE_UP_AFTER[job.kind]:
            await self._update_job(
                session, job, status=EmailJobStatus.FAILED, attempts=attempts
            )
            if job.kind == EmailKind.VERIFICATION:
                await self._update_pending_request(
                    session, job, status=AccessStatus.FAILED
                )
            logger.error(
                f"Gave up on email job {job.id} after {attempts} attempts: {error!r}"
            )
            return

        delay = min(_FIRST_RETRY_DELAY * 2 ** (attempts - 1), _MAX_RETRY_DELAY)
        await self._update_job(
            session,
            job,
            attempts=attempts,
            next_attempt_at=now + timedelta(seconds=delay),
        )
        logger.warning(f"Retrying email job {job.id} in {delay}s: {error!r}")

    async def _update_job(
        self, session: AsyncSession, job: EmailJobRow, **values: Any
    ) -> None:
        await session.execute(
            update(EmailJobRow)
            .where(
                EmailJobRow.id == job.id,
                EmailJobRow.status == EmailJobStatus.PENDING,
            )
            .values(**values)
        )

    async def _update_pending_request(
        self, session: AsyncSession, job: EmailJobRow, **values: Any
    ) -> None:
        await session.execute(
            update(AccessRequestRow)
            .where(
                AccessRequestRow.id == job.access_request_id,
                AccessRequestRow.status == AccessStatus.PENDING,
                AccessRequestRow.requested_at <= job.created_at,
            )
            .values(**values)
        )
