from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.consent.service import ConsentService
from app.core.database import utc_now
from app.core.logging import get_logger
from app.export.schemas import (
    AccountExportResponse,
    ExportAccountData,
    ExportContainerPresetItem,
    ExportDailyGoalItem,
    ExportPetData,
    ExportPointsEventItem,
    ExportReminderItem,
    ExportWaterLogItem,
)
from app.goal.repository import GoalRepository
from app.pet.repository import PetRepository
from app.reminders.repository import ReminderRepository
from app.water.repository import WaterRepository

logger = get_logger("export")


class ExportService:
    """LGPD JSON export assembly without secrets or coordinates."""

    async def export_account_data(
        self,
        session: AsyncSession,
        user: User,
    ) -> AccountExportResponse:
        """Build a complete JSON export including Phase 1 and Phase 2 user data."""
        exported_at = utc_now()
        account_data = ExportAccountData.model_validate(user)
        consent_records = ConsentService.to_records(user.consents)

        pet_repo = PetRepository(session)
        water_repo = WaterRepository(session)
        goal_repo = GoalRepository(session)
        reminder_repo = ReminderRepository(session)

        pet = await pet_repo.get_by_user_id(user.id)
        water_logs = await water_repo.list_all_for_user(user.id)
        daily_goals = await goal_repo.list_for_user(user.id)
        container_presets = await water_repo.list_container_presets(user.id)
        reminder = await reminder_repo.get_by_user_id(user.id)
        points_events = await pet_repo.list_points_events(pet.id) if pet is not None else []

        logger.info("account.exported", extra={"user_id": str(user.id)})
        return AccountExportResponse(
            exported_at=exported_at,
            account=account_data,
            consents=consent_records,
            pet=ExportPetData.model_validate(pet) if pet is not None else None,
            water_logs=[ExportWaterLogItem.model_validate(item) for item in water_logs],
            daily_goals=[ExportDailyGoalItem.model_validate(item) for item in daily_goals],
            container_presets=[
                ExportContainerPresetItem.model_validate(item) for item in container_presets
            ],
            reminders=[ExportReminderItem.model_validate(reminder)] if reminder is not None else [],
            points_events=[ExportPointsEventItem.model_validate(item) for item in points_events],
        )
