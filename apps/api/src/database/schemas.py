from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    DateTime,
    Enum,
    ForeignKey,
    Index,
    PrimaryKeyConstraint,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database.base import Base


class AccessStatus(StrEnum):
    PENDING = "pending"
    QUEUED = "queued"
    ACTIVATING = "activating"
    ACTIVE = "active"
    EXPIRED = "expired"
    FAILED = "failed"


class EmailKind(StrEnum):
    VERIFICATION = "verification"
    ONBOARDED = "onboarded"


class EmailJobStatus(StrEnum):
    PENDING = "pending"
    SENT = "sent"
    FAILED = "failed"


def _string_enum(enum_class: type[StrEnum], constraint_name: str) -> Enum:
    return Enum(
        enum_class,
        name=constraint_name,
        native_enum=False,
        create_constraint=True,
        length=20,
        values_callable=lambda members: [member.value for member in members],
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(255), nullable=True)
    spotify_url: Mapped[str] = mapped_column(String(255), nullable=False)
    picture_url: Mapped[str] = mapped_column(String(255), nullable=True)


class SwipeSession(Base):
    __tablename__ = "swipe_sessions"
    __table_args__ = (
        UniqueConstraint("submission_id", name="uq_swipe_sessions_submission_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    submission_id: Mapped[UUID] = mapped_column(nullable=False)
    user_id: Mapped[str] = mapped_column(
        String(255), ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False
    )
    playlist_id: Mapped[str] = mapped_column(String(255), nullable=False)
    snapshot_id: Mapped[str] = mapped_column(String(255), nullable=False)
    total_tracks: Mapped[int] = mapped_column(nullable=False)
    tracks_swiped: Mapped[int] = mapped_column(nullable=False)
    tracks_cut: Mapped[int] = mapped_column(nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
    swiped_tracks: Mapped[list["SwipedTrack"]] = relationship()


class SwipedTrack(Base):
    __tablename__ = "swiped_tracks"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        ForeignKey(SwipeSession.id, ondelete="CASCADE"), index=True, nullable=False
    )
    uri: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    artist: Mapped[str] = mapped_column(Text, nullable=False)
    cover_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_ms: Mapped[int] = mapped_column(nullable=False)
    release_year: Mapped[int | None] = mapped_column(nullable=True)
    was_cut: Mapped[bool] = mapped_column(nullable=False)


class AccessRequestRow(Base):
    __tablename__ = "access_requests"
    __table_args__ = (
        PrimaryKeyConstraint("id", name="pk_access_requests"),
        UniqueConstraint("email", name="uq_access_requests_email"),
        UniqueConstraint("token", name="uq_access_requests_token"),
        Index(
            "ix_access_requests_queued",
            "queued_at",
            "id",
            postgresql_where=text("status = 'queued'"),
        ),
    )

    id: Mapped[int] = mapped_column(autoincrement=True)
    email: Mapped[str] = mapped_column(String(320))
    status: Mapped[AccessStatus] = mapped_column(
        _string_enum(AccessStatus, "ck_access_requests_status")
    )
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    token: Mapped[str | None] = mapped_column(String(64))
    token_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    queued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UserAdditionRow(Base):
    __tablename__ = "user_additions"
    __table_args__ = (
        PrimaryKeyConstraint("id", name="pk_user_additions"),
        Index("ix_user_additions_added_at", "added_at"),
    )

    id: Mapped[int] = mapped_column(autoincrement=True)
    email: Mapped[str] = mapped_column(String(320))
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class EmailJobRow(Base):
    __tablename__ = "email_jobs"
    __table_args__ = (
        PrimaryKeyConstraint("id", name="pk_email_jobs"),
        Index(
            "ix_email_jobs_pending",
            "next_attempt_at",
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[int] = mapped_column(autoincrement=True)
    access_request_id: Mapped[int] = mapped_column(
        ForeignKey(
            AccessRequestRow.id,
            name="fk_email_jobs_access_request_id_access_requests",
            ondelete="CASCADE",
        )
    )
    kind: Mapped[EmailKind] = mapped_column(
        _string_enum(EmailKind, "ck_email_jobs_kind")
    )
    variables: Mapped[dict[str, str]] = mapped_column(JSONB)
    status: Mapped[EmailJobStatus] = mapped_column(
        _string_enum(EmailJobStatus, "ck_email_jobs_status")
    )
    attempts: Mapped[int] = mapped_column(default=0, server_default=text("0"))
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SpotifyCredentialRow(Base):
    __tablename__ = "spotify_credentials"
    __table_args__ = (PrimaryKeyConstraint("id", name="pk_spotify_credentials"),)

    id: Mapped[int] = mapped_column(autoincrement=False)
    refresh_token: Mapped[str] = mapped_column(Text)
