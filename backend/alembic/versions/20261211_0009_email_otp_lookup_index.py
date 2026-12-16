"""Add composite lookup index on email_otp_codes (email, purpose, created_at).

Revision ID: 20261211_0009
Revises: 20261211_0008
Create Date: 2026-12-11 22:15:00+00:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261211_0009"
down_revision: str | None = "20261211_0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "ix_email_otp_codes_lookup",
        "email_otp_codes",
        ["email", "purpose", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_email_otp_codes_lookup", table_name="email_otp_codes")
