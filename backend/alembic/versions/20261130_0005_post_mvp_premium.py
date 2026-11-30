"""Post-MVP Premium subscriptions, webhooks, and pet cosmetics columns.

Revision ID: 20261130_0005
Revises: 20261130_0004
Create Date: 2026-11-30 09:00:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261130_0005"
down_revision: str | None = "20261130_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "subscriptions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("plan", sa.String(length=16), nullable=False, server_default="free"),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="expired"),
        sa.Column("provider", sa.String(length=16), nullable=False, server_default="fake"),
        sa.Column("external_customer_id", sa.String(length=128), nullable=True),
        sa.Column("external_subscription_id", sa.String(length=128), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_subscriptions_user_id"),
    )

    op.create_table(
        "webhook_events",
        sa.Column("event_id", sa.String(length=128), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("event_type", sa.String(length=64), nullable=False),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("event_id"),
    )

    with op.batch_alter_table("pets") as batch_op:
        batch_op.add_column(
            sa.Column("scene", sa.String(length=32), nullable=False, server_default="default")
        )
        batch_op.add_column(
            sa.Column("accessory", sa.String(length=32), nullable=False, server_default="none")
        )


def downgrade() -> None:
    with op.batch_alter_table("pets") as batch_op:
        batch_op.drop_column("accessory")
        batch_op.drop_column("scene")
    op.drop_table("webhook_events")
    op.drop_table("subscriptions")
