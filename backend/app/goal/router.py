from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import ClockPort, get_clock
from app.core.database import get_db
from app.core.security import require_consented_user
from app.goal.schemas import GoalResponse, GoalUpdateRequest
from app.goal.service import GoalService

router = APIRouter(prefix="/goal", tags=["goal"])


@router.get("", response_model=GoalResponse)
async def get_goal(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> GoalResponse:
    """Return the user's current daily hydration goal and safety cap."""
    service = GoalService(db)
    return await service.get_goal(current_user, clock.now_utc())


@router.put("", response_model=GoalResponse)
async def update_goal(
    payload: GoalUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> GoalResponse:
    """Update the user's daily hydration goal enforcing min and safety cap."""
    service = GoalService(db)
    return await service.update_goal(current_user, payload, clock.now_utc())
