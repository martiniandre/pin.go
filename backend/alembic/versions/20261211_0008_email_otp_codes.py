"""Add email_otp_codes table for passwordless 6-digit email OTP authentication (RF-01).

Revision ID: 20261211_0008
Revises: 20261206_0007
Create Date: 2026-12-11 20:50:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261211_0008"
down_revision: str | None = "20261206_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "email_otp_codes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("purpose", sa.String(length=16), nullable=False),
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_email_otp_codes_email", "email_otp_codes", ["email"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_email_otp_codes_email", table_name="email_otp_codes")
    op.drop_table("email_otp_codes")
