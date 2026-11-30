from datetime import date, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.config import settings
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.goal.repository import GoalRepository
from app.goal.schemas import (
    DEFAULT_GOAL_ML,
    GOAL_MIN_ML,
    GoalResponse,
    GoalUpdateRequest,
)
from app.pet.engine import local_day_for

logger = get_logger("goal")


class GoalService:
    """Business rules for daily hydration goals and safety caps."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = GoalRepository(session)

    async def resolve_goal_for_day(self, user: User, target_day: date) -> tuple[int, date]:
        """Return (goal_ml, valid_from) effective on target_day."""
        goal = await self._repo.get_effective_goal(user.id, target_day)
        if goal is None:
            return DEFAULT_GOAL_ML, target_day
        return goal.goal_ml, goal.valid_from

    async def get_goal(self, user: User, now_utc: datetime) -> GoalResponse:
        """Return the user's current daily hydration goal and limits."""
        today = local_day_for(now_utc, user.timezone)
        goal_ml, valid_from = await self.resolve_goal_for_day(user, today)
        return GoalResponse(
            goal_ml=goal_ml,
            min_goal_ml=GOAL_MIN_ML,
            safety_cap_ml=settings.goal_max_ml,
            valid_from=valid_from,
        )

    async def update_goal(
        self,
        user: User,
        payload: GoalUpdateRequest,
        now_utc: datetime,
    ) -> GoalResponse:
        """Validate and persist a new daily goal enforcing min and safety cap."""
        if payload.goal_ml < GOAL_MIN_ML:
            raise AppError(ErrorCode.GOAL_BELOW_MIN)
        if payload.goal_ml > settings.goal_max_ml:
            raise AppError(ErrorCode.GOAL_ABOVE_CAP)

        today = local_day_for(now_utc, user.timezone)
        goal = await self._repo.upsert_for_day(
            user_id=user.id,
            goal_ml=payload.goal_ml,
            valid_from=today,
            created_at=now_utc,
        )
        await self._session.commit()

        logger.info(
            "goal.updated",
            extra={"user_id": str(user.id), "goal_ml": goal.goal_ml},
        )
        return GoalResponse(
            goal_ml=goal.goal_ml,
            min_goal_ml=GOAL_MIN_ML,
            safety_cap_ml=settings.goal_max_ml,
            valid_from=goal.valid_from,
        )
