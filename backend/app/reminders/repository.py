from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.reminders.models import PushToken, Reminder
from app.reminders.schemas import (
    DEFAULT_INTERVAL_END,
    DEFAULT_INTERVAL_MINUTES,
    DEFAULT_INTERVAL_START,
    DEFAULT_QUIET_END,
    DEFAULT_QUIET_START,
    DEFAULT_REMINDER_TIMES,
    REMINDER_MAX_PER_DAY,
)

MAX_PUSH_TOKENS_PER_USER = 10


class ReminderRepository:
    """Async SQLAlchemy repository for Reminder settings and PushToken devices."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_user_id(self, user_id: UUID) -> Reminder | None:
        stmt = select(Reminder).where(Reminder.user_id == user_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_default_reminder(self, user_id: UUID, now_utc: datetime) -> Reminder:
        reminder = Reminder(
            user_id=user_id,
            enabled=True,
            kind="fixed",
            times=list(DEFAULT_REMINDER_TIMES),
            interval_minutes=DEFAULT_INTERVAL_MINUTES,
            interval_start=DEFAULT_INTERVAL_START,
            interval_end=DEFAULT_INTERVAL_END,
            quiet_start=DEFAULT_QUIET_START,
            quiet_end=DEFAULT_QUIET_END,
            max_per_day=REMINDER_MAX_PER_DAY,
            sent_today_count=0,
            sent_today_date=None,
            last_sent_at=None,
            created_at=now_utc,
            updated_at=now_utc,
        )
        self._session.add(reminder)
        await self._session.flush()
        return reminder

    async def list_push_tokens_for_user(self, user_id: UUID) -> list[PushToken]:
        stmt = select(PushToken).where(PushToken.user_id == user_id)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def upsert_push_token(
        self,
        *,
        user_id: UUID,
        token: str,
        platform: str,
        now_utc: datetime,
    ) -> PushToken:
        stmt = select(PushToken).where(PushToken.token == token)
        existing = (await self._session.execute(stmt)).scalar_one_or_none()
        if existing is not None:
            existing.user_id = user_id
            existing.platform = platform
            existing.updated_at = now_utc
            await self._session.flush()
            return existing

        push_token = PushToken(
            user_id=user_id,
            token=token,
            platform=platform,
            created_at=now_utc,
            updated_at=now_utc,
        )
        self._session.add(push_token)
        await self._session.flush()

        # Cap registered devices per user to prevent push fan-out abuse.
        user_tokens = sorted(
            await self.list_push_tokens_for_user(user_id),
            key=lambda item: item.updated_at,
            reverse=True,
        )
        for stale in user_tokens[MAX_PUSH_TOKENS_PER_USER:]:
            await self._session.delete(stale)
        if len(user_tokens) > MAX_PUSH_TOKENS_PER_USER:
            await self._session.flush()
        return push_token

    async def delete_push_token(self, *, user_id: UUID, token: str) -> bool:
        stmt = delete(PushToken).where(
            PushToken.user_id == user_id,
            PushToken.token == token,
        )
        result = await self._session.execute(stmt)
        return getattr(result, "rowcount", 0) > 0
