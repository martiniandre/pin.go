from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.account.schemas import AuthProvider
from app.consent.schemas import ConsentRecord
from app.core.schemas import UTCDateTimeField


class ExportAccountData(BaseModel):
    """User account fields included in LGPD JSON export (excludes credentials)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    auth_provider: AuthProvider
    email: str | None = None
    display_name: str | None = None
    email_verified: bool
    timezone: str
    city: str | None = None
    created_at: UTCDateTimeField
    deleted_at: UTCDateTimeField | None = None
    deletion_scheduled_for: UTCDateTimeField | None = None


class ExportPetData(BaseModel):
    """Pet data included in LGPD JSON export (null before pet creation)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    color: str
    lives: int
    points: int
    streak: int
    last_log_day: date | None = None
    pause_until: date | datetime | None = None


class ExportWaterLogItem(BaseModel):
    """Single water log entry included in LGPD JSON export."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    logged_at: UTCDateTimeField
    volume_ml: int
    container: str
    drink: str
    source: str


class ExportDailyGoalItem(BaseModel):
    """Daily hydration goal record included in LGPD JSON export."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    goal_ml: int
    valid_from: datetime | date


class ExportContainerPresetItem(BaseModel):
    """Saved cup/bottle container preset included in LGPD JSON export."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    kind: str
    volume_ml: int
    is_default: bool


class ExportReminderItem(BaseModel):
    """Reminder configuration included in LGPD JSON export."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    kind: str
    times: list[str]
    quiet_start: str | None = None
    quiet_end: str | None = None
    enabled: bool


class ExportPointsEventItem(BaseModel):
    """Points ledger event included in LGPD JSON export."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    reason: str
    points: int
    created_at: UTCDateTimeField


class AccountExportResponse(BaseModel):
    """Complete LGPD JSON data export returned by GET /v1/me/export."""

    model_config = ConfigDict(from_attributes=True)

    exported_at: UTCDateTimeField
    account: ExportAccountData
    consents: list[ConsentRecord] = Field(default_factory=list)
    pet: ExportPetData | None = None
    water_logs: list[ExportWaterLogItem] = Field(default_factory=list)
    daily_goals: list[ExportDailyGoalItem] = Field(default_factory=list)
    container_presets: list[ExportContainerPresetItem] = Field(default_factory=list)
    reminders: list[ExportReminderItem] = Field(default_factory=list)
    points_events: list[ExportPointsEventItem] = Field(default_factory=list)
