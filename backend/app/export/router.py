from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.database import get_db
from app.core.security import get_current_user
from app.export.schemas import AccountExportResponse
from app.export.service import ExportService

router = APIRouter(prefix="/me/export", tags=["export"])


@router.get("", response_model=AccountExportResponse)
async def export_me(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccountExportResponse:
    """Export all user data in JSON format (always free, LGPD RF-04)."""
    service = ExportService()
    return await service.export_account_data(db, current_user)
