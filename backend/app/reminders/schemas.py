import re
from typing import Annotated, Final, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.schemas import NonEmptyStr, UTCDateTimeField, UUIDStr

REMINDER_MAX_PER_DAY: Final[int] = 6
DEFAULT_REMINDER_TIMES: Final[tuple[str, ...]] = ("09:00", "11:30", "14:00", "16:30", "19:00")
DEFAULT_INTERVAL_MINUTES: Final[int] = 120
DEFAULT_INTERVAL_START: Final[str] = "09:00"
DEFAULT_INTERVAL_END: Final[str] = "20:00"
DEFAULT_QUIET_START: Final[str] = "22:00"
DEFAULT_QUIET_END: Final[str] = "08:00"

ReminderKind = Literal["fixed", "interval", "smart"]
ReminderInputKind = Literal["fixed", "interval", "smart"]
PushPlatform = Literal["ios", "android", "web"]

_HHMM_PATTERN = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")


def validate_hhmm(value: str) -> str:
    """Validate strict 24-hour HH:MM time format."""
    stripped = value.strip()
    if not _HHMM_PATTERN.fullmatch(stripped):
        raise ValueError("Time must be in 24-hour HH:MM format.")
    return stripped


TimeHHMM = Annotated[str, AfterValidator(validate_hhmm)]


class ReminderSettingsResponse(BaseModel):
    """Response body for GET and PUT /v1/reminders."""

    model_config = ConfigDict(from_attributes=True)

    enabled: bool
    kind: ReminderKind
    times: list[str]
    interval_minutes: int
    interval_start: str
    interval_end: str
    quiet_start: str
    quiet_end: str
    max_per_day: int
    max_allowed_per_day: int = REMINDER_MAX_PER_DAY


class ReminderSettingsUpdateRequest(BaseModel):
    """Request body for PUT /v1/reminders."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool
    kind: ReminderInputKind
    times: list[TimeHHMM]
    interval_minutes: int = Field(ge=30, le=720)
    interval_start: TimeHHMM
    interval_end: TimeHHMM
    quiet_start: TimeHHMM
    quiet_end: TimeHHMM
    max_per_day: int = Field(ge=1)

    @field_validator("times")
    @classmethod
    def ensure_unique_times(cls, value: list[str]) -> list[str]:
        """Reject duplicate HH:MM reminder slots and sort chronologically."""
        if len(set(value)) != len(value):
            raise ValueError("Duplicate reminder times are not allowed.")
        return sorted(value)

    @model_validator(mode="after")
    def validate_schedule_bounds(self) -> "ReminderSettingsUpdateRequest":
        """Validate fixed and interval consistency."""
        if self.kind == "fixed" and self.enabled and not self.times:
            raise ValueError("At least one time is required for enabled fixed reminders.")
        if self.kind == "interval" and self.interval_start >= self.interval_end:
            raise ValueError("interval_start must be earlier than interval_end.")
        return self


class PushTokenRegisterRequest(BaseModel):
    """Request body for POST /v1/push-tokens."""

    model_config = ConfigDict(extra="forbid")

    token: NonEmptyStr = Field(min_length=1, max_length=256)
    platform: PushPlatform

    @field_validator("token")
    @classmethod
    def ensure_safe_token(cls, value: str) -> str:
        """Reject whitespace or control characters in push notification tokens."""
        if any(ch.isspace() or ord(ch) < 32 or ord(ch) == 127 for ch in value):
            raise ValueError("Push token must not contain whitespace or control characters.")
        return value


class PushTokenResponse(BaseModel):
    """Response body for POST /v1/push-tokens."""

    model_config = ConfigDict(from_attributes=True)

    id: UUIDStr
    token: str
    platform: PushPlatform
    created_at: UTCDateTimeField


class PushTokenDeleteResponse(BaseModel):
    """Response body for DELETE /v1/push-tokens/{token}."""

    deleted: bool = True
