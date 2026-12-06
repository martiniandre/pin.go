from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.schemas import UTCDateTimeField

SubscriptionPlan = Literal["free", "monthly", "annual"]
CheckoutPlan = Literal["monthly", "annual"]
SubscriptionStatus = Literal["active", "canceled", "expired"]
PaymentProviderName = Literal["apple", "google", "stripe", "fake"]


class SubscriptionResponse(BaseModel):
    plan: SubscriptionPlan
    status: SubscriptionStatus
    is_premium: bool
    provider: PaymentProviderName
    expires_at: UTCDateTimeField | None = None


class CheckoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan: CheckoutPlan
    provider: PaymentProviderName = "apple"


class RestoreSubscriptionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: PaymentProviderName = "apple"
    receipt_token: str = Field(min_length=1, max_length=256)


class WebhookPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: str = Field(min_length=1, max_length=128)
    event_type: Literal["subscription.activated", "subscription.canceled", "subscription.expired"]
    user_id: str = Field(min_length=1, max_length=64)
    plan: CheckoutPlan = "annual"
    expires_at: datetime | None = None

    @field_validator("user_id")
    @classmethod
    def ensure_valid_uuid(cls, value: str) -> str:
        """Validate user_id as a canonical UUID string to prevent 500 errors."""
        try:
            return str(UUID(value))
        except ValueError as exc:
            raise ValueError("user_id must be a valid UUID.") from exc


class WebhookAckResponse(BaseModel):
    processed: bool
    duplicate: bool


class PausePetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    days: Literal[1, 3, 7]


PetScene = Literal["default", "beach", "forest", "night"]
PetAccessory = Literal["none", "sunglasses", "hat", "scarf"]


class PetCosmeticsUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scene: PetScene | None = None
    accessory: PetAccessory | None = None


class CityUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    city: str | None = Field(default=None, max_length=120)


class DashboardCalendarDay(BaseModel):
    day: int
    date: str
    status: Literal["logged", "missed", "future"]


class DashboardPeriodStat(BaseModel):
    period: Literal["morning", "lunch", "afternoon", "evening"]
    percentage: int


class DashboardResponse(BaseModel):
    month: str
    current_streak: int
    best_streak: int
    logged_days_in_month: int
    elapsed_days_in_month: int
    previous_month_delta: int
    has_enough_data: bool
    calendar_days: list[DashboardCalendarDay]
    periods: list[DashboardPeriodStat]
    weakest_period: Literal["morning", "lunch", "afternoon", "evening"] | None = None
    weakest_weekday: int | None = None
