from datetime import date as CalendarDate
from datetime import datetime
from typing import Annotated, Final, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

from app.core.schemas import UUIDStr, strip_non_empty

PetColor = Literal["blue", "teal", "lilac", "orange"]
PetState = Literal["happy", "tired", "sleepy", "fainted", "paused"]
PetEvent = Literal["wake_up", "life_gained", "life_lost", "celebrate"]

PET_INITIAL_LIVES: Final[int] = 2
PET_MAX_LIVES: Final[int] = 4
PET_DEFAULT_NAME: Final[str] = "Pingo"
PET_DEFAULT_COLOR: Final[PetColor] = "blue"

OptionalPetName = (
    Annotated[
        str,
        BeforeValidator(strip_non_empty),
        Field(min_length=1, max_length=20),
    ]
    | None
)


class PetTodaySummary(BaseModel):
    """Hydration summary for the user's current local day."""

    model_config = ConfigDict(from_attributes=True)

    date: CalendarDate
    total_ml: int = Field(ge=0)
    goal_ml: int = Field(gt=0)
    logs: int = Field(ge=0)
    last_log_at: datetime | None = None
    safety_cap_ml: int = Field(gt=0)
    safety_cap_reached: bool


class PetResponse(BaseModel):
    """Server-computed pet state and daily progress returned by GET/PATCH /v1/pet."""

    model_config = ConfigDict(from_attributes=True)

    id: UUIDStr
    name: str = Field(min_length=1, max_length=20)
    color: PetColor
    scene: str = "default"
    accessory: str = "none"
    state: PetState
    lives: int = Field(ge=0, le=PET_MAX_LIVES)
    max_lives: int = PET_MAX_LIVES
    streak: int = Field(ge=0)
    days_to_next_life: int = Field(ge=0, le=7)
    points: int = Field(ge=0)
    pause_until: CalendarDate | None = None
    needs_setup: bool
    today: PetTodaySummary
    pending_events: list[PetEvent] = Field(default_factory=list)


class PetUpdateRequest(BaseModel):
    """Request body for PATCH /v1/pet to customize pet name and color."""

    model_config = ConfigDict(extra="forbid")

    name: OptionalPetName = None
    color: PetColor | None = None


class PetEventsAckRequest(BaseModel):
    """Request body for POST /v1/pet/events/ack to clear acknowledged pending events."""

    model_config = ConfigDict(extra="forbid")

    events: list[PetEvent]
