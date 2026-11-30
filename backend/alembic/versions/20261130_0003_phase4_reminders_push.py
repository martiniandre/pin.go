"""Phase 4 reminders and push_tokens tables.

Revision ID: 20261130_0003
Revises: 20261130_0002
Create Date: 2026-11-30 04:30:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261130_0003"
down_revision: str | None = "20261130_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reminders",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("kind", sa.String(length=16), nullable=False, server_default="fixed"),
        sa.Column("times", sa.JSON(), nullable=False),
        sa.Column("interval_minutes", sa.Integer(), nullable=False, server_default="120"),
        sa.Column("interval_start", sa.String(length=5), nullable=False, server_default="09:00"),
        sa.Column("interval_end", sa.String(length=5), nullable=False, server_default="20:00"),
        sa.Column("quiet_start", sa.String(length=5), nullable=False, server_default="22:00"),
        sa.Column("quiet_end", sa.String(length=5), nullable=False, server_default="08:00"),
        sa.Column("max_per_day", sa.Integer(), nullable=False, server_default="6"),
        sa.Column("sent_today_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("sent_today_date", sa.Date(), nullable=True),
        sa.Column("last_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_reminders_user_id"),
    )

    op.create_table(
        "push_tokens",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("token", sa.String(length=512), nullable=False),
        sa.Column("platform", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token", name="uq_push_tokens_token"),
    )
    op.create_index("ix_push_tokens_user_id", "push_tokens", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_push_tokens_user_id", table_name="push_tokens")
    op.drop_table("push_tokens")
    op.drop_table("reminders")
