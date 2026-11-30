from datetime import date, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.goal.models import DailyGoal


class GoalRepository:
    """Async SQLAlchemy repository for daily hydration goals."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_effective_goal(self, user_id: UUID, on_day: date) -> DailyGoal | None:
        stmt = (
            select(DailyGoal)
            .where(DailyGoal.user_id == user_id, DailyGoal.valid_from <= on_day)
            .order_by(DailyGoal.valid_from.desc(), DailyGoal.created_at.desc())
            .limit(1)
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_for_day(self, user_id: UUID, valid_from: date) -> DailyGoal | None:
        stmt = (
            select(DailyGoal)
            .where(DailyGoal.user_id == user_id, DailyGoal.valid_from == valid_from)
            .order_by(DailyGoal.created_at.desc())
            .limit(1)
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_for_user(self, user_id: UUID) -> list[DailyGoal]:
        stmt = (
            select(DailyGoal)
            .where(DailyGoal.user_id == user_id)
            .order_by(DailyGoal.valid_from.asc(), DailyGoal.created_at.asc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def upsert_for_day(
        self,
        *,
        user_id: UUID,
        goal_ml: int,
        valid_from: date,
        created_at: datetime,
    ) -> DailyGoal:
        existing = await self.get_for_day(user_id, valid_from)
        if existing is not None:
            existing.goal_ml = goal_ml
            await self._session.flush()
            return existing

        goal = DailyGoal(
            user_id=user_id,
            goal_ml=goal_ml,
            valid_from=valid_from,
            created_at=created_at,
        )
        self._session.add(goal)
        await self._session.flush()
        return goal
