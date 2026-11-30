from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import ClockPort, get_clock
from app.core.database import get_db
from app.core.security import require_consented_user
from app.reminders.schemas import (
    PushTokenDeleteResponse,
    PushTokenRegisterRequest,
    PushTokenResponse,
    ReminderSettingsResponse,
    ReminderSettingsUpdateRequest,
)
from app.reminders.service import ReminderService

reminders_router = APIRouter(prefix="/reminders", tags=["reminders"])
push_tokens_router = APIRouter(prefix="/push-tokens", tags=["reminders"])


@reminders_router.get("", response_model=ReminderSettingsResponse)
async def get_reminders(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> ReminderSettingsResponse:
    """Return user's hydration reminder preferences."""
    service = ReminderService(db)
    return await service.get_settings(current_user, clock.now_utc())


@reminders_router.put("", response_model=ReminderSettingsResponse)
async def update_reminders(
    payload: ReminderSettingsUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> ReminderSettingsResponse:
    """Update user's hydration reminder preferences."""
    service = ReminderService(db)
    return await service.update_settings(current_user, payload, clock.now_utc())


@push_tokens_router.post("", response_model=PushTokenResponse)
async def register_push_token(
    payload: PushTokenRegisterRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> PushTokenResponse:
    """Register or refresh an Expo push token for the authenticated user."""
    service = ReminderService(db)
    return await service.register_push_token(current_user, payload, clock.now_utc())


@push_tokens_router.delete("/{token:path}", response_model=PushTokenDeleteResponse)
async def delete_push_token(
    token: str,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PushTokenDeleteResponse:
    """Remove a registered Expo push token idempotently."""
    service = ReminderService(db)
    return await service.delete_push_token(current_user, token)
