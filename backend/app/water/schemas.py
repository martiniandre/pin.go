from datetime import date as CalendarDate
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.core.schemas import UTCDateTimeField, UUIDStr
from app.pet.schemas import PetEvent, PetResponse

ContainerKind = Literal["cup", "bottle", "custom"]
PresetContainerKind = Literal["cup", "bottle"]
DrinkKind = Literal["water", "tea", "coffee", "juice"]
LogSource = Literal["tap", "widget", "shortcut"]


class WaterLogCreateRequest(BaseModel):
    """Request body for idempotent POST /v1/water-logs."""

    model_config = ConfigDict(extra="forbid")

    id: UUID
    logged_at: AwareDatetime
    volume_ml: int = Field(ge=1, le=2000)
    container: ContainerKind = "cup"
    drink: DrinkKind = "water"
    source: LogSource = "tap"


class WaterLogUpdateRequest(BaseModel):
    """Request body for PATCH /v1/water-logs/{id}."""

    model_config = ConfigDict(extra="forbid")

    volume_ml: int | None = Field(default=None, ge=1, le=2000)
    logged_at: AwareDatetime | None = None
    container: ContainerKind | None = None
    drink: DrinkKind | None = None


class WaterLogResponse(BaseModel):
    """Serialized hydration log entry."""

    model_config = ConfigDict(from_attributes=True)

    id: UUIDStr
    logged_at: UTCDateTimeField
    volume_ml: int = Field(ge=1, le=2000)
    container: ContainerKind
    drink: DrinkKind
    source: LogSource
    created_at: UTCDateTimeField


class WaterLogCreateResponse(BaseModel):
    """Response body for POST /v1/water-logs including recalculated pet state."""

    model_config = ConfigDict(from_attributes=True)

    log: WaterLogResponse
    pet: PetResponse
    events: list[PetEvent] = Field(default_factory=list)
    points_awarded: int = Field(ge=0)
    duplicate: bool


class WaterLogListResponse(BaseModel):
    """Response body for GET /v1/water-logs."""

    model_config = ConfigDict(from_attributes=True)

    items: list[WaterLogResponse] = Field(default_factory=list)


class WaterLogMutationResponse(BaseModel):
    """Response body for PATCH /v1/water-logs/{id}."""

    model_config = ConfigDict(from_attributes=True)

    log: WaterLogResponse
    pet: PetResponse


class WaterLogDeleteResponse(BaseModel):
    """Response body for DELETE /v1/water-logs/{id}."""

    model_config = ConfigDict(from_attributes=True)

    deleted_id: UUIDStr
    pet: PetResponse


class ContainerPresetItem(BaseModel):
    """Saved cup or bottle preset size in milliliters."""

    model_config = ConfigDict(extra="forbid", from_attributes=True)

    kind: PresetContainerKind
    volume_ml: int = Field(ge=50, le=2000)
    is_default: bool


class ContainerPresetsUpdateRequest(BaseModel):
    """Request body for PUT /v1/containers requiring cup and bottle with one default."""

    model_config = ConfigDict(extra="forbid")

    items: list[ContainerPresetItem]

    @field_validator("items")
    @classmethod
    def validate_cup_and_bottle_with_single_default(
        cls,
        value: list[ContainerPresetItem],
    ) -> list[ContainerPresetItem]:
        """Ensure exactly one cup and one bottle preset with a single default."""
        kinds = [item.kind for item in value]
        if len(value) != 2 or set(kinds) != {"cup", "bottle"}:
            raise ValueError("Container presets must include exactly one 'cup' and one 'bottle'.")
        if sum(1 for item in value if item.is_default) != 1:
            raise ValueError("Exactly one container preset must be marked as default.")
        return value


class ContainerPresetsResponse(BaseModel):
    """Response body for GET/PUT /v1/containers."""

    model_config = ConfigDict(from_attributes=True)

    items: list[ContainerPresetItem]


class HistoryDayItem(BaseModel):
    """Daily hydration summary item in GET /v1/history."""

    model_config = ConfigDict(from_attributes=True)

    date: CalendarDate
    total_ml: int = Field(ge=0)
    logs_count: int = Field(ge=0)
    goal_ml: int = Field(gt=0)
    has_log: bool
    goal_met: bool
    life_lost: bool
    is_today: bool


class HistoryResponse(BaseModel):
    """Response body for GET /v1/history?days=7."""

    model_config = ConfigDict(from_attributes=True)

    days: int = Field(ge=1, le=90)
    goal_ml: int = Field(gt=0)
    logged_days_count: int = Field(ge=0)
    items: list[HistoryDayItem] = Field(default_factory=list)
    today_logs: list[WaterLogResponse] = Field(default_factory=list)
