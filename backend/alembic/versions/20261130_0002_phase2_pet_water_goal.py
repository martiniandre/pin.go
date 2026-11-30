"""Phase 2 pet, water logs, container presets, and daily goal tables.

Revision ID: 20261130_0002
Revises: 20261130_0001
Create Date: 2026-11-30 03:15:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261130_0002"
down_revision: str | None = "20261130_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "pets",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=20), nullable=False),
        sa.Column("color", sa.String(length=16), nullable=False),
        sa.Column("lives", sa.Integer(), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("streak", sa.Integer(), nullable=False),
        sa.Column("last_log_day", sa.Date(), nullable=True),
        sa.Column("pause_until", sa.Date(), nullable=True),
        sa.Column("setup_completed", sa.Boolean(), nullable=False),
        sa.Column("pending_events", sa.JSON(), nullable=False),
        sa.Column("life_gain_days", sa.JSON(), nullable=False),
        sa.Column("life_loss_days", sa.JSON(), nullable=False),
        sa.Column("last_rollover_day", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_pets_user_id"),
    )

    op.create_table(
        "points_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("pet_id", sa.Uuid(), nullable=False),
        sa.Column("reason", sa.String(length=32), nullable=False),
        sa.Column("event_day", sa.Date(), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["pet_id"], ["pets.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_points_events_pet_day", "points_events", ["pet_id", "event_day"], unique=False
    )
    op.create_index("ix_points_events_pet_id", "points_events", ["pet_id"], unique=False)

    op.create_table(
        "water_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("volume_ml", sa.Integer(), nullable=False),
        sa.Column("container", sa.String(length=16), nullable=False),
        sa.Column("drink", sa.String(length=16), nullable=False),
        sa.Column("source", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_water_logs_user_id", "water_logs", ["user_id"], unique=False)
    op.create_index(
        "ix_water_logs_user_logged_at",
        "water_logs",
        ["user_id", "logged_at"],
        unique=False,
    )

    op.create_table(
        "container_presets",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("volume_ml", sa.Integer(), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "kind", name="uq_container_presets_user_kind"),
    )
    op.create_index("ix_container_presets_user_id", "container_presets", ["user_id"], unique=False)

    op.create_table(
        "daily_goals",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("goal_ml", sa.Integer(), nullable=False),
        sa.Column("valid_from", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_daily_goals_user_id", "daily_goals", ["user_id"], unique=False)
    op.create_index(
        "ix_daily_goals_user_valid", "daily_goals", ["user_id", "valid_from"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_daily_goals_user_valid", table_name="daily_goals")
    op.drop_index("ix_daily_goals_user_id", table_name="daily_goals")
    op.drop_table("daily_goals")

    op.drop_index("ix_container_presets_user_id", table_name="container_presets")
    op.drop_table("container_presets")

    op.drop_index("ix_water_logs_user_logged_at", table_name="water_logs")
    op.drop_index("ix_water_logs_user_id", table_name="water_logs")
    op.drop_table("water_logs")

    op.drop_index("ix_points_events_pet_id", table_name="points_events")
    op.drop_index("ix_points_events_pet_day", table_name="points_events")
    op.drop_table("points_events")

    op.drop_table("pets")
