from datetime import datetime
from enum import StrEnum
from typing import Final
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.consent.schemas import ConsentRecord
from app.core.schemas import OptionalDisplayName, TimezoneStr

ACCOUNT_DELETION_GRACE_PERIOD_DAYS: Final[int] = 30


class AuthProvider(StrEnum):
    """Supported authentication providers for user accounts."""

    APPLE = "apple"
    GOOGLE = "google"
    EMAIL = "email"


class AccountProfileResponse(BaseModel):
    """Authenticated user's account profile and LGPD consent status."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    auth_provider: AuthProvider
    email: str | None = None
    display_name: str | None = None
    email_verified: bool
    timezone: str
    city: str | None = None
    created_at: datetime
    deleted_at: datetime | None = None
    deletion_scheduled_for: datetime | None = None
    has_required_consents: bool
    consents: list[ConsentRecord]


class AccountProfileUpdateRequest(BaseModel):
    """Request body for PATCH /v1/me to update timezone or display name."""

    model_config = ConfigDict(extra="forbid")

    timezone: TimezoneStr | None = None
    display_name: OptionalDisplayName = None


class AccountDeletionResponse(BaseModel):
    """Response body for DELETE /v1/me scheduling soft deletion."""

    model_config = ConfigDict(from_attributes=True)

    deleted_at: datetime
    deletion_scheduled_for: datetime
    grace_period_days: int = ACCOUNT_DELETION_GRACE_PERIOD_DAYS
