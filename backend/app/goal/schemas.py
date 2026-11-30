from datetime import date
from typing import Final

from pydantic import BaseModel, ConfigDict, Field

GOAL_MIN_ML: Final[int] = 500
DEFAULT_GOAL_ML: Final[int] = 2000


class GoalUpdateRequest(BaseModel):
    """Request body for PUT /v1/goal (min/cap rules return stable service errors)."""

    model_config = ConfigDict(extra="forbid")

    goal_ml: int = Field(gt=0)


class GoalResponse(BaseModel):
    """Response body for GET/PUT /v1/goal."""

    model_config = ConfigDict(from_attributes=True)

    goal_ml: int = Field(gt=0)
    min_goal_ml: int = Field(gt=0)
    safety_cap_ml: int = Field(gt=0)
    valid_from: date
