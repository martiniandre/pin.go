from datetime import datetime
from typing import cast

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.reminders.models import Reminder
from app.reminders.repository import ReminderRepository
from app.reminders.schemas import (
    REMINDER_MAX_PER_DAY,
    PushTokenDeleteResponse,
    PushTokenRegisterRequest,
    PushTokenResponse,
    ReminderKind,
    ReminderSettingsResponse,
    ReminderSettingsUpdateRequest,
)
from app.subscription.service import is_user_premium

logger = get_logger("reminders")


class ReminderService:
    """Orchestration for user hydration reminder preferences and push tokens."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = ReminderRepository(session)

    async def get_or_provision_reminder(
        self,
        user: User,
        now_utc: datetime,
    ) -> tuple[Reminder, bool]:
        """Return user's reminder configuration, provisioning defaults lazily."""
        reminder = await self._repo.get_by_user_id(user.id)
        if reminder is not None:
            return reminder, False

        try:
            reminder = await self._repo.create_default_reminder(user.id, now_utc)
            logger.info("reminders.provisioned", extra={"user_id": str(user.id)})
            return reminder, True
        except IntegrityError:
            await self._session.rollback()
            existing = await self._repo.get_by_user_id(user.id)
            if existing is not None:
                return existing, False
            raise

    async def get_settings(self, user: User, now_utc: datetime) -> ReminderSettingsResponse:
        """Return user's reminder preferences."""
        reminder, created = await self.get_or_provision_reminder(user, now_utc)
        if created:
            await self._session.commit()
        return self._to_response(reminder)

    async def update_settings(
        self,
        user: User,
        payload: ReminderSettingsUpdateRequest,
        now_utc: datetime,
    ) -> ReminderSettingsResponse:
        """Validate and persist user's reminder preferences."""
        if payload.kind == "smart" and not await is_user_premium(self._session, user.id, now_utc):
            raise AppError(ErrorCode.PREMIUM_REQUIRED)
        if payload.max_per_day > REMINDER_MAX_PER_DAY or len(payload.times) > REMINDER_MAX_PER_DAY:
            raise AppError(ErrorCode.REMINDER_LIMIT_EXCEEDED)

        reminder, _ = await self.get_or_provision_reminder(user, now_utc)
        reminder.enabled = payload.enabled
        reminder.kind = payload.kind
        reminder.times = list(payload.times)
        reminder.interval_minutes = payload.interval_minutes
        reminder.interval_start = payload.interval_start
        reminder.interval_end = payload.interval_end
        reminder.quiet_start = payload.quiet_start
        reminder.quiet_end = payload.quiet_end
        reminder.max_per_day = payload.max_per_day
        reminder.updated_at = now_utc
        await self._session.commit()

        logger.info(
            "reminders.settings.updated",
            extra={
                "user_id": str(user.id),
                "kind": payload.kind,
                "enabled": payload.enabled,
            },
        )
        return self._to_response(reminder)

    async def register_push_token(
        self,
        user: User,
        payload: PushTokenRegisterRequest,
        now_utc: datetime,
    ) -> PushTokenResponse:
        """Register or update an Expo push token idempotently."""
        push_token = await self._repo.upsert_push_token(
            user_id=user.id,
            token=payload.token,
            platform=payload.platform,
            now_utc=now_utc,
        )
        await self._session.commit()

        logger.info(
            "reminders.push_token.registered",
            extra={"user_id": str(user.id), "platform": payload.platform},
        )
        return PushTokenResponse.model_validate(push_token)

    async def delete_push_token(self, user: User, token: str) -> PushTokenDeleteResponse:
        """Remove a user's registered push token idempotently."""
        deleted = await self._repo.delete_push_token(user_id=user.id, token=token)
        if deleted:
            await self._session.commit()
            logger.info("reminders.push_token.deleted", extra={"user_id": str(user.id)})
        return PushTokenDeleteResponse(deleted=True)

    @staticmethod
    def _to_response(reminder: Reminder) -> ReminderSettingsResponse:
        return ReminderSettingsResponse(
            enabled=reminder.enabled,
            kind=cast(ReminderKind, reminder.kind),
            times=list(reminder.times),
            interval_minutes=reminder.interval_minutes,
            interval_start=reminder.interval_start,
            interval_end=reminder.interval_end,
            quiet_start=reminder.quiet_start,
            quiet_end=reminder.quiet_end,
            max_per_day=reminder.max_per_day,
            max_allowed_per_day=REMINDER_MAX_PER_DAY,
        )
