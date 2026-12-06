"""Add unique constraint on points_events (pet_id, reason, event_day) for concurrency idempotency.

Revision ID: 20261206_0007
Revises: 20261206_0006
Create Date: 2026-12-06 14:35:00+00:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261206_0007"
down_revision: str | None = "20261206_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Remove any historical duplicates before enforcing the unique constraint.
    # Uses ROW_NUMBER() + CAST(id AS TEXT) so it works on both PostgreSQL (uuid) and SQLite.
    op.execute(
        """
        DELETE FROM points_events
        WHERE id IN (
            SELECT id FROM (
                SELECT
                    id,
                    ROW_NUMBER() OVER (
                        PARTITION BY pet_id, reason, event_day
                        ORDER BY created_at ASC, CAST(id AS TEXT) ASC
                    ) AS rn
                FROM points_events
            ) dedup
            WHERE dedup.rn > 1
        )
        """
    )
    with op.batch_alter_table("points_events") as batch_op:
        batch_op.create_unique_constraint(
            "uq_points_events_pet_reason_day",
            ["pet_id", "reason", "event_day"],
        )


def downgrade() -> None:
    with op.batch_alter_table("points_events") as batch_op:
        batch_op.drop_constraint("uq_points_events_pet_reason_day", type_="unique")
