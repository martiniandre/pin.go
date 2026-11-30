from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class FeatureFlagsResponse(BaseModel):
    """Response body for GET /v1/flags and PUT /v1/admin/flags/{key} (RF-91)."""

    flags: dict[str, bool]


class FeatureFlagUpdateRequest(BaseModel):
    """Request body for PUT /v1/admin/flags/{key}."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool
    description: str = Field(default="", max_length=255)


class AdminMetricsResponse(BaseModel):
    """Anonymized aggregate product metrics for internal monitoring (RF-90, RNF-22)."""

    computed_at: datetime
    total_active_users: int
    users_with_pet_setup: int
    users_logged_today: int
    widget_logs_count: int
    shortcut_logs_count: int
    wake_ups_count: int
