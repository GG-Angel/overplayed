"""spotify credentials

Revision ID: c41f0a7d92be
Revises: bd9dee4f4527
Create Date: 2026-12-23 22:10:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c41f0a7d92be"
down_revision: str | Sequence[str] | None = "bd9dee4f4527"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "spotify_credentials",
        sa.Column("id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("refresh_token", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_spotify_credentials"),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("spotify_credentials")
