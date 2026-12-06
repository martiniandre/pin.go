import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.account.schemas import AccountProfileResponse
from app.core.clock import ClockPort, get_clock
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError, ErrorCode
from app.core.security import require_consented_user
from app.pet.schemas import PetResponse
from app.subscription.providers import PaymentProviderPort, get_payment_provider
from app.subscription.schemas import (
    CheckoutRequest,
    CityUpdateRequest,
    DashboardResponse,
    PausePetRequest,
    PetCosmeticsUpdateRequest,
    RestoreSubscriptionRequest,
    SubscriptionResponse,
    WebhookAckResponse,
    WebhookPayload,
)
from app.subscription.service import SubscriptionService

subscription_router = APIRouter(prefix="/subscription", tags=["subscription"])
webhooks_router = APIRouter(prefix="/webhooks", tags=["subscription"])
premium_features_router = APIRouter(tags=["premium"])


@subscription_router.get("", response_model=SubscriptionResponse)
async def get_subscription(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> SubscriptionResponse:
    return await SubscriptionService(db, payment).get_subscription(current_user, clock.now_utc())


@subscription_router.post("/checkout", response_model=SubscriptionResponse)
async def checkout_subscription(
    payload: CheckoutRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> SubscriptionResponse:
    return await SubscriptionService(db, payment).checkout(current_user, payload, clock.now_utc())


@subscription_router.post("/restore", response_model=SubscriptionResponse)
async def restore_subscription(
    payload: RestoreSubscriptionRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> SubscriptionResponse:
    return await SubscriptionService(db, payment).restore(current_user, payload, clock.now_utc())


@subscription_router.post("/cancel", response_model=SubscriptionResponse)
async def cancel_subscription(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> SubscriptionResponse:
    return await SubscriptionService(db, payment).cancel(current_user, clock.now_utc())


@webhooks_router.post("/{provider}", response_model=WebhookAckResponse)
async def handle_payment_webhook(
    provider: str,
    payload: WebhookPayload,
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
    authorization: Annotated[str | None, Header()] = None,
) -> WebhookAckResponse:
    expected_secret = settings.revenuecat_webhook_secret
    if expected_secret:
        provided = (authorization or "").removeprefix("Bearer ").strip()
        if not hmac.compare_digest(provided, expected_secret):
            raise AppError(ErrorCode.UNAUTHORIZED, message="Invalid webhook authorization.")
    elif settings.app_env not in {"development", "test"}:
        raise AppError(
            ErrorCode.UNAUTHORIZED,
            message="Webhook secret is not configured for this environment.",
        )
    return await SubscriptionService(db, payment).process_webhook(
        provider, payload, clock.now_utc()
    )


@premium_features_router.post("/pet/pause", response_model=PetResponse)
async def pause_pet(
    payload: PausePetRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> PetResponse:
    return await SubscriptionService(db, payment).pause_pet(current_user, payload, clock.now_utc())


@premium_features_router.delete("/pet/pause", response_model=PetResponse)
async def unpause_pet(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> PetResponse:
    return await SubscriptionService(db, payment).unpause_pet(current_user, clock.now_utc())


@premium_features_router.patch("/pet/cosmetics", response_model=PetResponse)
async def update_pet_cosmetics(
    payload: PetCosmeticsUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> PetResponse:
    return await SubscriptionService(db, payment).update_cosmetics(
        current_user, payload, clock.now_utc()
    )


@premium_features_router.put("/me/city", response_model=AccountProfileResponse)
async def update_city(
    payload: CityUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
) -> AccountProfileResponse:
    return await SubscriptionService(db, payment).update_city(current_user, payload)


@premium_features_router.get("/dashboard", response_model=DashboardResponse)
async def get_consistency_dashboard(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    payment: Annotated[PaymentProviderPort, Depends(get_payment_provider)],
    month: Annotated[str | None, Query()] = None,
) -> DashboardResponse:
    return await SubscriptionService(db, payment).get_dashboard(
        current_user, month, clock.now_utc()
    )
