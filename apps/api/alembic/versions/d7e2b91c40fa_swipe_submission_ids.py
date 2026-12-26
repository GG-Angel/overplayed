"""swipe submission ids

Revision ID: d7e2b91c40fa
Revises: c41f0a7d92be
Create Date: 2026-12-24 03:15:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d7e2b91c40fa"
down_revision: str | Sequence[str] | None = "c41f0a7d92be"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "swipe_sessions",
        sa.Column(
            "submission_id",
            sa.Uuid(),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
    )
    op.alter_column("swipe_sessions", "submission_id", server_default=None)
    op.create_unique_constraint(
        "uq_swipe_sessions_submission_id", "swipe_sessions", ["submission_id"]
    )
    op.drop_constraint(
        "swipe_sessions_snapshot_id_key", "swipe_sessions", type_="unique"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.create_unique_constraint(
        "swipe_sessions_snapshot_id_key", "swipe_sessions", ["snapshot_id"]
    )
    op.drop_constraint(
        "uq_swipe_sessions_submission_id", "swipe_sessions", type_="unique"
    )
    op.drop_column("swipe_sessions", "submission_id")
