from collections.abc import Sequence
from datetime import date, datetime
from typing import cast

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.config import settings
from app.core.logging import get_logger
from app.goal.service import GoalService
from app.pet.engine import (
    build_today_summary,
    compute_days_to_next_life,
    compute_pet_state,
    compute_streak,
    evaluate_rollover_days,
    local_day_for,
)
from app.pet.models import Pet
from app.pet.repository import PetRepository
from app.pet.schemas import (
    PET_MAX_LIVES,
    PetColor,
    PetEvent,
    PetEventsAckRequest,
    PetResponse,
    PetUpdateRequest,
)
from app.water.models import WaterLog

logger = get_logger("pet")


class PetService:
    """Orchestration for pet provisioning, state evaluation, and customization."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._pet_repo = PetRepository(session)
        self._goal_service = GoalService(session)

    async def get_or_provision_pet(
        self,
        user: User,
        today: date,
        now_utc: datetime,
        *,
        for_update: bool = False,
    ) -> tuple[Pet, bool]:
        """Return the user's pet, provisioning a default one lazily if needed."""
        pet = await self._pet_repo.get_by_user_id(user.id, for_update=for_update)
        if pet is not None:
            return pet, False

        try:
            async with self._session.begin_nested():
                pet = await self._pet_repo.create_default_pet(
                    user_id=user.id,
                    today=today,
                    now_utc=now_utc,
                )
            logger.info("pet.provisioned", extra={"user_id": str(user.id)})
            return pet, True
        except IntegrityError:
            existing = await self._pet_repo.get_by_user_id(user.id, for_update=for_update)
            if existing is not None:
                return existing, False
            raise

    def sync_rollover_and_streak(
        self,
        *,
        user: User,
        pet: Pet,
        logged_days: set[date],
        today: date,
        now_utc: datetime,
    ) -> bool:
        """Apply lazy rollover for completed local days and sync streak/last_log_day."""
        changed = False
        created_local_day = local_day_for(pet.created_at, user.timezone)
        rollover = evaluate_rollover_days(
            current_lives=pet.lives,
            last_rollover_day=pet.last_rollover_day,
            pause_until=pet.pause_until,
            logged_days=logged_days,
            today=today,
            created_local_day=created_local_day,
        )
        if rollover.lives != pet.lives:
            pet.lives = rollover.lives
            changed = True
        if rollover.last_rollover_day != pet.last_rollover_day:
            pet.last_rollover_day = rollover.last_rollover_day
            changed = True
        if rollover.events:
            existing_events = list(pet.pending_events)
            for event in rollover.events:
                if event not in existing_events:
                    existing_events.append(event)
            pet.pending_events = existing_events
            changed = True
        if rollover.lost_days:
            updated_loss_days = list(pet.life_loss_days)
            for lost_day in rollover.lost_days:
                iso_day = lost_day.isoformat()
                if iso_day not in updated_loss_days:
                    updated_loss_days.append(iso_day)
            pet.life_loss_days = updated_loss_days
            changed = True

        new_last_log_day = max(logged_days) if logged_days else None
        if new_last_log_day != pet.last_log_day:
            pet.last_log_day = new_last_log_day
            changed = True

        new_streak = compute_streak(logged_days, today)
        if new_streak != pet.streak:
            pet.streak = new_streak
            changed = True

        if changed:
            pet.updated_at = now_utc
        return changed

    @staticmethod
    def build_pet_response(
        *,
        user: User,
        pet: Pet,
        all_logs: Sequence[WaterLog],
        goal_ml: int,
        today: date,
    ) -> PetResponse:
        """Build the serialized PetResponse with server-computed state."""
        today_logs = [
            log for log in all_logs if local_day_for(log.logged_at, user.timezone) == today
        ]
        day_volumes = [log.volume_ml for log in today_logs]
        last_log_at = max((log.logged_at for log in today_logs), default=None)
        summary = build_today_summary(
            today=today,
            day_volumes=day_volumes,
            last_log_at=last_log_at,
            goal_ml=goal_ml,
            safety_cap_ml=settings.goal_max_ml,
        )
        created_local_day = local_day_for(pet.created_at, user.timezone)
        state = compute_pet_state(
            last_log_day=pet.last_log_day,
            pause_until=pet.pause_until,
            lives=pet.lives,
            today=today,
            created_local_day=created_local_day,
        )
        days_to_next_life = compute_days_to_next_life(pet.streak, pet.lives, PET_MAX_LIVES)
        return PetResponse(
            id=str(pet.id),
            name=pet.name,
            color=cast(PetColor, pet.color),
            scene=pet.scene,
            accessory=pet.accessory,
            state=state,
            lives=pet.lives,
            max_lives=PET_MAX_LIVES,
            streak=pet.streak,
            days_to_next_life=days_to_next_life,
            points=pet.points,
            pause_until=pet.pause_until,
            needs_setup=not pet.setup_completed,
            today=summary,
            pending_events=cast(list[PetEvent], list(pet.pending_events)),
        )

    async def get_pet(self, user: User, now_utc: datetime) -> PetResponse:
        """Return the user's pet, provisioning if missing and applying missed-day rollover."""
        today = local_day_for(now_utc, user.timezone)
        pet, created = await self.get_or_provision_pet(user, today, now_utc)
        all_logs = await self._list_user_logs(user.id)
        logged_days = {local_day_for(log.logged_at, user.timezone) for log in all_logs}
        changed = self.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=logged_days,
            today=today,
            now_utc=now_utc,
        )
        if created or changed:
            await self._session.commit()

        goal_ml, _ = await self._goal_service.resolve_goal_for_day(user, today)
        return self.build_pet_response(
            user=user,
            pet=pet,
            all_logs=all_logs,
            goal_ml=goal_ml,
            today=today,
        )

    async def update_pet(
        self,
        user: User,
        payload: PetUpdateRequest,
        now_utc: datetime,
    ) -> PetResponse:
        """Customize pet name and/or color and mark initial setup complete."""
        today = local_day_for(now_utc, user.timezone)
        pet, _ = await self.get_or_provision_pet(user, today, now_utc)
        all_logs = await self._list_user_logs(user.id)
        logged_days = {local_day_for(log.logged_at, user.timezone) for log in all_logs}
        self.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=logged_days,
            today=today,
            now_utc=now_utc,
        )

        if payload.name is not None:
            pet.name = payload.name
        if payload.color is not None:
            pet.color = payload.color
        pet.setup_completed = True
        pet.updated_at = now_utc
        await self._session.commit()

        logger.info("pet.updated", extra={"user_id": str(user.id)})
        goal_ml, _ = await self._goal_service.resolve_goal_for_day(user, today)
        return self.build_pet_response(
            user=user,
            pet=pet,
            all_logs=all_logs,
            goal_ml=goal_ml,
            today=today,
        )

    async def ack_events(
        self,
        user: User,
        payload: PetEventsAckRequest,
        now_utc: datetime,
    ) -> PetResponse:
        """Remove acknowledged events from pet.pending_events and return updated pet state."""
        today = local_day_for(now_utc, user.timezone)
        pet, created = await self.get_or_provision_pet(user, today, now_utc)
        all_logs = await self._list_user_logs(user.id)
        logged_days = {local_day_for(log.logged_at, user.timezone) for log in all_logs}
        changed = self.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=logged_days,
            today=today,
            now_utc=now_utc,
        )

        ack_set = set(payload.events)
        remaining_events = [item for item in pet.pending_events if item not in ack_set]
        if remaining_events != pet.pending_events:
            pet.pending_events = remaining_events
            pet.updated_at = now_utc
            changed = True

        if created or changed:
            await self._session.commit()

        logger.info(
            "pet.events.acked",
            extra={"user_id": str(user.id), "acked_count": len(ack_set)},
        )
        goal_ml, _ = await self._goal_service.resolve_goal_for_day(user, today)
        return self.build_pet_response(
            user=user,
            pet=pet,
            all_logs=all_logs,
            goal_ml=goal_ml,
            today=today,
        )

    async def _list_user_logs(self, user_id: object) -> list[WaterLog]:
        stmt = (
            select(WaterLog)
            .where(WaterLog.user_id == user_id)
            .order_by(WaterLog.logged_at.asc(), WaterLog.created_at.asc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())
