from app.account.models import User
from app.consent.service import ConsentService
from app.core.database import utc_now
from app.core.logging import get_logger
from app.export.schemas import AccountExportResponse, ExportAccountData

logger = get_logger("export")


class ExportService:
    """LGPD JSON export assembly without secrets or coordinates."""

    def export_account_data(self, user: User) -> AccountExportResponse:
        """Build a complete JSON export for the authenticated user."""
        exported_at = utc_now()
        account_data = ExportAccountData.model_validate(user)
        consent_records = ConsentService.to_records(user.consents)

        logger.info("account.exported", extra={"user_id": str(user.id)})
        return AccountExportResponse(
            exported_at=exported_at,
            account=account_data,
            consents=consent_records,
        )
