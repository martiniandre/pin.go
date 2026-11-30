from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.consent.schemas import ConsentListResponse, ConsentSubmitRequest
from app.consent.service import ConsentService
from app.core.database import get_db
from app.core.security import get_current_user

router = APIRouter(prefix="/consents", tags=["consent"])


@router.post("", response_model=ConsentListResponse)
async def submit_consents(
    payload: ConsentSubmitRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ConsentListResponse:
    """Record LGPD terms/privacy and hydration data consents."""
    service = ConsentService()
    return await service.submit_consents(db, current_user, payload)
