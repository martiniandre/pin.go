from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.account.schemas import (
    AccountDeletionResponse,
    AccountProfileResponse,
    AccountProfileUpdateRequest,
)
from app.account.service import AccountService
from app.core.database import get_db
from app.core.security import get_current_user

router = APIRouter(prefix="/me", tags=["account"])


@router.get("", response_model=AccountProfileResponse)
async def get_me(
    current_user: Annotated[User, Depends(get_current_user)],
) -> AccountProfileResponse:
    """Return the authenticated user's profile and consent status."""
    return AccountService.build_profile(current_user)


@router.patch("", response_model=AccountProfileResponse)
async def update_me(
    payload: AccountProfileUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccountProfileResponse:
    """Update the authenticated user's timezone or display name."""
    service = AccountService()
    return await service.update_profile(db, current_user, payload)


@router.delete("", response_model=AccountDeletionResponse)
async def delete_me(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccountDeletionResponse:
    """Schedule account deletion with a 30-day grace period."""
    service = AccountService()
    return await service.schedule_deletion(db, current_user)
