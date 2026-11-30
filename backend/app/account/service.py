from datetime import datetime, timedelta

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.account.schemas import (
    ACCOUNT_DELETION_GRACE_PERIOD_DAYS,
    AccountDeletionResponse,
    AccountProfileResponse,
    AuthProvider,
)
from app.auth.models import RefreshToken
from app.consent.service import ConsentService
from app.core.database import utc_now
from app.core.logging import get_logger

logger = get_logger("account")


class AccountService:
    """Business rules for reading profile status and scheduling deletion."""

    @staticmethod
    def build_profile(user: User) -> AccountProfileResponse:
        """Build the public AccountProfileResponse from a User ORM instance."""
        consent_records = ConsentService.to_records(user.consents)
        has_required = ConsentService.has_required_consents(user.consents)
        return AccountProfileResponse(
            id=user.id,
            auth_provider=AuthProvider(user.auth_provider),
            email=user.email,
            display_name=user.display_name,
            email_verified=user.email_verified,
            timezone=user.timezone,
            city=user.city,
            created_at=user.created_at,
            deleted_at=user.deleted_at,
            deletion_scheduled_for=user.deletion_scheduled_for,
            has_required_consents=has_required,
            consents=consent_records,
        )

    async def schedule_deletion(
        self,
        session: AsyncSession,
        user: User,
        now: datetime | None = None,
    ) -> AccountDeletionResponse:
        """Mark account for deletion with a 30-day reactivation grace period."""
        deleted_at = now or utc_now()
        scheduled_for = deleted_at + timedelta(days=ACCOUNT_DELETION_GRACE_PERIOD_DAYS)

        user.deleted_at = deleted_at
        user.deletion_scheduled_for = scheduled_for

        revoke_stmt = (
            update(RefreshToken)
            .where(
                RefreshToken.user_id == user.id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=deleted_at)
        )
        await session.execute(revoke_stmt)
        await session.commit()

        logger.info(
            "account.deletion_scheduled",
            extra={
                "user_id": str(user.id),
                "grace_period_days": ACCOUNT_DELETION_GRACE_PERIOD_DAYS,
            },
        )
        return AccountDeletionResponse(
            deleted_at=deleted_at,
            deletion_scheduled_for=scheduled_for,
            grace_period_days=ACCOUNT_DELETION_GRACE_PERIOD_DAYS,
        )
