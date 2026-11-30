from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import ClockPort, get_clock
from app.core.database import get_db
from app.core.security import require_consented_user
from app.pet.schemas import PetEventsAckRequest, PetResponse, PetUpdateRequest
from app.pet.service import PetService

router = APIRouter(prefix="/pet", tags=["pet"])


@router.get("", response_model=PetResponse)
async def get_pet(
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> PetResponse:
    """Return the authenticated user's pet with server-computed state."""
    service = PetService(db)
    return await service.get_pet(current_user, clock.now_utc())


@router.patch("", response_model=PetResponse)
async def update_pet(
    payload: PetUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> PetResponse:
    """Customize pet name and color and mark initial setup complete."""
    service = PetService(db)
    return await service.update_pet(current_user, payload, clock.now_utc())


@router.post("/events/ack", response_model=PetResponse)
async def ack_pet_events(
    payload: PetEventsAckRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> PetResponse:
    """Acknowledge and remove shown pending events from the user's pet."""
    service = PetService(db)
    return await service.ack_events(current_user, payload, clock.now_utc())
