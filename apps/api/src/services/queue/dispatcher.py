import asyncio
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any, Protocol

import resend
from loguru import logger
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import EmailConfig
from src.database.schemas import (
    AccessRequestRow,
    AccessStatus,
    EmailJobRow,
    EmailJobStatus,
    EmailKind,
)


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
        db_sessionmaker: async_sessionmaker[AsyncSession],
        sender: EmailSender,
        email_config: EmailConfig,
        *,
        link_ttl: timedelta,
        now_factory: Callable[[], datetime],
    ):
        self._db_sessionmaker = db_sessionmaker
        self._sender = sender
        self._email_config = email_config
        self._link_ttl = link_ttl
        self._now_factory = now_factory

        self._template_ids = {
            EmailKind.VERIFICATION: email_config.verification_template_id,
            EmailKind.ONBOARDED: email_config.onboarded_template_id,
        }
        self._retry_windows = {
            EmailKind.VERIFICATION: timedelta(
                seconds=email_config.verification_retry_window
            ),
            EmailKind.ONBOARDED: timedelta(seconds=email_config.onboarded_retry_window),
        }

    async def send_due(self) -> float:
        """Send every due email and return the seconds until the next run."""
        may_have_more = True
        while may_have_more:
            may_have_more = await self._send_next_due_email()

        return self._email_config.poll_interval

    async def _send_next_due_email(self) -> bool:
        """Try to send one due email. Returns False if none was due."""
        next_due_job = (
            select(EmailJobRow, AccessRequestRow.email)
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

        async with self._db_sessionmaker.begin() as db_session:
            job_and_recipient = (await db_session.execute(next_due_job)).first()
            if job_and_recipient is None:
                return False

            job, recipient = job_and_recipient
            await self._attempt_delivery(db_session, job, recipient)

        return True

    async def _attempt_delivery(
        self, db_session: AsyncSession, job: EmailJobRow, recipient: str
    ) -> None:
        try:
            async with asyncio.timeout(self._email_config.send_timeout):
                await self._sender.send_async(
                    to=recipient,
                    template_id=self._template_ids[job.kind],
                    variables=job.variables,
                    idempotency_key=_build_idempotency_key(job),
                )
        except Exception as e:
            await self._record_failure(db_session, job, e)
        else:
            await self._record_success(db_session, job)

    async def _record_success(self, db_session: AsyncSession, job: EmailJobRow) -> None:
        job.status = EmailJobStatus.SENT

        if job.kind == EmailKind.VERIFICATION:
            await self._update_pending_request(
                db_session, job, token_expires_at=self._now_factory() + self._link_ttl
            )

        logger.info(f"Sent email job {job.id}")

    async def _record_failure(
        self, db_session: AsyncSession, job: EmailJobRow, error: Exception
    ) -> None:
        now = self._now_factory()
        job.attempts += 1

        if now - job.created_at >= self._retry_windows[job.kind]:
            await self._give_up(db_session, job, error)
        else:
            self._schedule_retry(job, error, now=now)

    async def _give_up(
        self, db_session: AsyncSession, job: EmailJobRow, error: Exception
    ) -> None:
        job.status = EmailJobStatus.FAILED

        if job.kind == EmailKind.VERIFICATION:
            await self._update_pending_request(
                db_session, job, status=AccessStatus.FAILED
            )

        logger.error(
            f"Gave up on email job {job.id} after {job.attempts} attempts: {error!r}"
        )

    def _schedule_retry(
        self, job: EmailJobRow, error: Exception, *, now: datetime
    ) -> None:
        delay_seconds = min(
            self._email_config.first_retry_delay * 2 ** (job.attempts - 1),
            self._email_config.max_retry_delay,
        )
        job.next_attempt_at = now + timedelta(seconds=delay_seconds)

        logger.warning(f"Retrying email job {job.id} in {delay_seconds}s: {error!r}")

    async def _update_pending_request(
        self, db_session: AsyncSession, job: EmailJobRow, **values: Any
    ) -> None:
        """Update the request behind a job, unless it has moved on from pending."""
        await db_session.execute(
            update(AccessRequestRow)
            .where(
                AccessRequestRow.id == job.access_request_id,
                AccessRequestRow.status == AccessStatus.PENDING,
            )
            .values(**values)
        )


def _build_idempotency_key(job: EmailJobRow) -> str:
    return f"access-email-{job.id}-{int(job.created_at.timestamp())}"
