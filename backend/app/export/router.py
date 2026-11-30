from typing import Annotated

from fastapi import APIRouter, Depends

from app.account.models import User
from app.core.security import get_current_user
from app.export.schemas import AccountExportResponse
from app.export.service import ExportService

router = APIRouter(prefix="/me/export", tags=["export"])


@router.get("", response_model=AccountExportResponse)
async def export_me(
    current_user: Annotated[User, Depends(get_current_user)],
) -> AccountExportResponse:
    """Export all user data in JSON format (always free, LGPD RF-04)."""
    service = ExportService()
    return service.export_account_data(current_user)
