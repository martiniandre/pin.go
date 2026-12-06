from collections import defaultdict
from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.auth.ports import RateLimiterPort
from app.core.config import settings
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.goal.models import DailyGoal
from app.goal.repository import GoalRepository
from app.goal.schemas import DEFAULT_GOAL_ML
from app.goal.service import GoalService
from app.pet.engine import (
    compute_streak,
    local_day_bounds_utc,
    local_day_for,
)
from app.pet.models import Pet
from app.pet.repository import PetRepository
from app.pet.schemas import PET_MAX_LIVES, PetEvent, PetResponse
from app.pet.service import PetService
from app.subscription.service import is_user_premium
from app.water.models import WaterLog
from app.water.repository import WaterRepository
from app.water.schemas import (
    ContainerPresetItem,
    ContainerPresetsResponse,
    ContainerPresetsUpdateRequest,
    HistoryDayItem,
    HistoryResponse,
    WaterLogCreateRequest,
    WaterLogCreateResponse,
    WaterLogDeleteResponse,
    WaterLogListResponse,
    WaterLogMutationResponse,
    WaterLogResponse,
    WaterLogUpdateRequest,
)

logger = get_logger("water")

DAILY_LOG_POINTS = 10
DAILY_GOAL_POINTS = 5
WAKE_UP_POINTS = 5


class WaterService:
    """Hydration logging, idempotency, pet recalculation, and container presets."""

    def __init__(
        self,
        *,
        session: AsyncSession,
        rate_limiter: RateLimiterPort,
    ) -> None:
        self._session = session
        self._water_repo = WaterRepository(session)
        self._pet_repo = PetRepository(session)
        self._pet_service = PetService(session)
        self._goal_service = GoalService(session)
        self._rate_limiter = rate_limiter

    async def create_log(
        self,
        user: User,
        payload: WaterLogCreateRequest,
        now_utc: datetime,
    ) -> WaterLogCreateResponse:
        """Create a water log idempotently by device UUID and update pet state/points."""
        await self._rate_limiter.check_and_increment(f"water:create:{user.id}")

        log_id = str(payload.id)
        existing = await self._water_repo.get_by_id(log_id)
        if existing is not None:
            return await self._handle_existing_log(user, existing, now_utc)

        logged_utc, log_local_day, today = self._validate_log_timestamp(
            payload.logged_at,
            now_utc,
            user.timezone,
        )

        pet, _ = await self._pet_service.get_or_provision_pet(
            user, today, now_utc, for_update=True
        )
        all_logs = await self._water_repo.list_all_for_user(user.id)
        existing_logged_days = {local_day_for(item.logged_at, user.timezone) for item in all_logs}
        prev_streak = compute_streak(existing_logged_days, today)

        self._pet_service.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=existing_logged_days | {log_local_day},
            today=today,
            now_utc=now_utc,
        )

        yesterday = today - timedelta(days=1)
        yesterday_iso = yesterday.isoformat()
        if log_local_day == yesterday and yesterday_iso in pet.life_loss_days:
            pet.life_loss_days = [day for day in pet.life_loss_days if day != yesterday_iso]
            pet.lives = min(PET_MAX_LIVES, pet.lives + 1)

        pet.pending_events = []
        was_fainted = pet.lives == 0

        try:
            new_log = await self._water_repo.create_log(
                log_id=log_id,
                user_id=user.id,
                logged_at=logged_utc,
                volume_ml=payload.volume_ml,
                container=payload.container,
                drink=payload.drink,
                source=payload.source,
                created_at=now_utc,
            )
        except IntegrityError:
            await self._session.rollback()
            concurrent = await self._water_repo.get_by_id(log_id)
            if concurrent is not None:
                return await self._handle_existing_log(user, concurrent, now_utc)
            raise

        all_logs.append(new_log)
        updated_logged_days = existing_logged_days | {log_local_day}
        pet.last_log_day = max(updated_logged_days)
        pet.streak = compute_streak(updated_logged_days, today)

        events, points_awarded, resolved_goal_ml = await self._award_points_and_events(
            user=user,
            pet=pet,
            all_logs=all_logs,
            log_local_day=log_local_day,
            was_fainted=was_fainted,
            prev_streak=prev_streak,
            now_utc=now_utc,
        )
        pet.points = max(0, await self._pet_repo.sum_points(pet.id))
        pet.updated_at = now_utc
        await self._session.commit()

        logger.info(
            "water.log.created",
            extra={
                "user_id": str(user.id),
                "container": payload.container,
                "drink": payload.drink,
                "source": payload.source,
                "points_awarded": points_awarded,
            },
        )
        pet_resp = await self._build_current_pet_response(
            user,
            pet,
            all_logs,
            today,
            resolved_today_goal_ml=resolved_goal_ml if log_local_day == today else None,
        )
        return WaterLogCreateResponse(
            log=WaterLogResponse.model_validate(new_log),
            pet=pet_resp,
            events=events,
            points_awarded=points_awarded,
            duplicate=False,
        )

    async def list_logs(
        self,
        user: User,
        *,
        from_date: date | None,
        to_date: date | None,
        now_utc: datetime,
    ) -> WaterLogListResponse:
        """List user's water logs filtered by local calendar dates (defaults to today)."""
        today = local_day_for(now_utc, user.timezone)
        if from_date is None and to_date is None:
            start_day = today
            end_day = today
        elif from_date is not None and to_date is None:
            start_day = from_date
            end_day = max(from_date, today)
        elif from_date is None and to_date is not None:
            start_day = to_date
            end_day = to_date
        else:
            assert from_date is not None and to_date is not None
            start_day = from_date
            end_day = to_date

        if start_day > end_day:
            raise AppError(
                ErrorCode.VALIDATION_ERROR,
                message="'from' date must not be after 'to' date.",
            )

        start_utc, end_utc = local_day_bounds_utc(start_day, end_day, user.timezone)
        logs = await self._water_repo.list_in_range(
            user_id=user.id,
            start_utc=start_utc,
            end_utc=end_utc,
        )
        return WaterLogListResponse(items=[WaterLogResponse.model_validate(item) for item in logs])

    async def update_log(
        self,
        user: User,
        log_id: UUID,
        payload: WaterLogUpdateRequest,
        now_utc: datetime,
    ) -> WaterLogMutationResponse:
        """Edit an existing water log and recalculate pet state, streak, and points."""
        log = await self._water_repo.get_by_id_for_user(str(log_id), user.id)
        if log is None:
            raise AppError(ErrorCode.WATER_LOG_NOT_FOUND)

        today = local_day_for(now_utc, user.timezone)
        old_day = local_day_for(log.logged_at, user.timezone)
        affected_days = {old_day}

        if payload.logged_at is not None:
            new_logged_utc, new_day, today = self._validate_log_timestamp(
                payload.logged_at,
                now_utc,
                user.timezone,
            )
            log.logged_at = new_logged_utc
            affected_days.add(new_day)
        if payload.volume_ml is not None:
            log.volume_ml = payload.volume_ml
        if payload.container is not None:
            log.container = payload.container
        if payload.drink is not None:
            log.drink = payload.drink

        await self._session.flush()
        pet, _ = await self._pet_service.get_or_provision_pet(
            user, today, now_utc, for_update=True
        )
        all_logs = await self._water_repo.list_all_for_user(user.id)
        await self._reconcile_pet_after_mutation(
            user=user,
            pet=pet,
            all_logs=all_logs,
            affected_days=affected_days,
            today=today,
            now_utc=now_utc,
        )
        await self._session.commit()

        logger.info("water.log.updated", extra={"user_id": str(user.id)})
        pet_resp = await self._build_current_pet_response(user, pet, all_logs, today)
        return WaterLogMutationResponse(
            log=WaterLogResponse.model_validate(log),
            pet=pet_resp,
        )

    async def delete_log(
        self,
        user: User,
        log_id: UUID,
        now_utc: datetime,
    ) -> WaterLogDeleteResponse:
        """Delete a water log and recalculate pet state, streak, and points."""
        deleted_id = str(log_id)
        log = await self._water_repo.get_by_id_for_user(deleted_id, user.id)
        if log is None:
            raise AppError(ErrorCode.WATER_LOG_NOT_FOUND)

        today = local_day_for(now_utc, user.timezone)
        deleted_day = local_day_for(log.logged_at, user.timezone)
        await self._water_repo.delete_log(log)

        pet, _ = await self._pet_service.get_or_provision_pet(
            user, today, now_utc, for_update=True
        )
        all_logs = await self._water_repo.list_all_for_user(user.id)
        await self._reconcile_pet_after_mutation(
            user=user,
            pet=pet,
            all_logs=all_logs,
            affected_days={deleted_day},
            today=today,
            now_utc=now_utc,
        )
        await self._session.commit()

        logger.info("water.log.deleted", extra={"user_id": str(user.id)})
        pet_resp = await self._build_current_pet_response(user, pet, all_logs, today)
        return WaterLogDeleteResponse(deleted_id=deleted_id, pet=pet_resp)

    async def get_containers(self, user: User) -> ContainerPresetsResponse:
        """Return user's container presets, lazily provisioning cup/bottle defaults."""
        presets, created = await self._water_repo.ensure_default_presets(user.id)
        if created:
            await self._session.commit()
        return ContainerPresetsResponse(
            items=[ContainerPresetItem.model_validate(item) for item in presets]
        )

    async def update_containers(
        self,
        user: User,
        payload: ContainerPresetsUpdateRequest,
    ) -> ContainerPresetsResponse:
        """Replace user's cup and bottle container presets."""
        presets = await self._water_repo.replace_container_presets(user.id, payload.items)
        await self._session.commit()
        logger.info("water.containers.updated", extra={"user_id": str(user.id)})
        return ContainerPresetsResponse(
            items=[ContainerPresetItem.model_validate(item) for item in presets]
        )

    async def get_history(
        self,
        user: User,
        *,
        days: int,
        now_utc: datetime,
    ) -> HistoryResponse:
        """Return chronological hydration history for the last N days (free up to 7)."""
        if days > 7 and not await is_user_premium(self._session, user.id, now_utc):
            raise AppError(ErrorCode.PREMIUM_REQUIRED)

        today = local_day_for(now_utc, user.timezone)
        start_day = today - timedelta(days=days - 1)

        pet, created = await self._pet_service.get_or_provision_pet(user, today, now_utc)
        all_logs = await self._water_repo.list_all_for_user(user.id)
        logged_days = {local_day_for(item.logged_at, user.timezone) for item in all_logs}
        changed = self._pet_service.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=logged_days,
            today=today,
            now_utc=now_utc,
        )
        if created or changed:
            await self._session.commit()

        logs_by_day: dict[date, list[WaterLog]] = defaultdict(list)
        for item in all_logs:
            item_day = local_day_for(item.logged_at, user.timezone)
            if start_day <= item_day <= today:
                logs_by_day[item_day].append(item)

        goals = await GoalRepository(self._session).list_for_user(user.id)
        loss_days = set(pet.life_loss_days)

        items: list[HistoryDayItem] = []
        for offset in range(days):
            day = start_day + timedelta(days=offset)
            day_logs = logs_by_day.get(day, [])
            total_ml = sum(entry.volume_ml for entry in day_logs)
            day_goal_ml = self._resolve_goal_ml_from_history(goals, day)
            has_log = len(day_logs) > 0
            items.append(
                HistoryDayItem(
                    date=day,
                    total_ml=total_ml,
                    logs_count=len(day_logs),
                    goal_ml=day_goal_ml,
                    has_log=has_log,
                    goal_met=total_ml >= day_goal_ml,
                    life_lost=day.isoformat() in loss_days,
                    is_today=day == today,
                )
            )

        today_logs_sorted = sorted(
            logs_by_day.get(today, []),
            key=lambda entry: (entry.logged_at, entry.created_at),
            reverse=True,
        )
        today_goal_ml = self._resolve_goal_ml_from_history(goals, today)
        logged_days_count = sum(1 for item in items if item.has_log)
        return HistoryResponse(
            days=days,
            goal_ml=today_goal_ml,
            logged_days_count=logged_days_count,
            items=items,
            today_logs=[WaterLogResponse.model_validate(entry) for entry in today_logs_sorted],
        )

    @staticmethod
    def _resolve_goal_ml_from_history(goals: Sequence[DailyGoal], target_day: date) -> int:
        effective = DEFAULT_GOAL_ML
        for goal in goals:
            if goal.valid_from <= target_day:
                effective = goal.goal_ml
            else:
                break
        return effective

    async def _handle_existing_log(
        self,
        user: User,
        existing: WaterLog,
        now_utc: datetime,
    ) -> WaterLogCreateResponse:
        if existing.user_id != user.id:
            raise AppError(
                ErrorCode.VALIDATION_ERROR,
                message="Water log ID conflicts with an existing resource.",
                status_code=409,
            )

        today = local_day_for(now_utc, user.timezone)
        pet, created = await self._pet_service.get_or_provision_pet(user, today, now_utc)
        all_logs = await self._water_repo.list_all_for_user(user.id)
        logged_days = {local_day_for(item.logged_at, user.timezone) for item in all_logs}
        changed = self._pet_service.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=logged_days,
            today=today,
            now_utc=now_utc,
        )
        if created or changed:
            await self._session.commit()

        pet_resp = await self._build_current_pet_response(user, pet, all_logs, today)
        return WaterLogCreateResponse(
            log=WaterLogResponse.model_validate(existing),
            pet=pet_resp,
            events=[],
            points_awarded=0,
            duplicate=True,
        )

    async def _award_points_and_events(
        self,
        *,
        user: User,
        pet: Pet,
        all_logs: Sequence[WaterLog],
        log_local_day: date,
        was_fainted: bool,
        prev_streak: int,
        now_utc: datetime,
    ) -> tuple[list[PetEvent], int, int]:
        events: list[PetEvent] = []
        points_awarded = 0

        if was_fainted:
            pet.lives = 1
            created_wake = await self._pet_repo.add_points_event(
                pet_id=pet.id,
                reason="wake_up",
                event_day=log_local_day,
                points=WAKE_UP_POINTS,
                created_at=now_utc,
            )
            if created_wake is not None:
                points_awarded += WAKE_UP_POINTS
            events.append("wake_up")

        existing_day_events = await self._pet_repo.list_points_events_for_day(pet.id, log_local_day)
        existing_reasons = {item.reason for item in existing_day_events}

        if "daily_log" not in existing_reasons:
            created_daily = await self._pet_repo.add_points_event(
                pet_id=pet.id,
                reason="daily_log",
                event_day=log_local_day,
                points=DAILY_LOG_POINTS,
                created_at=now_utc,
            )
            if created_daily is not None:
                points_awarded += DAILY_LOG_POINTS

        day_total_ml = sum(
            item.volume_ml
            for item in all_logs
            if local_day_for(item.logged_at, user.timezone) == log_local_day
        )
        goal_ml, _ = await self._goal_service.resolve_goal_for_day(user, log_local_day)
        if goal_ml <= day_total_ml <= settings.goal_max_ml and "daily_goal" not in existing_reasons:
            created_goal = await self._pet_repo.add_points_event(
                pet_id=pet.id,
                reason="daily_goal",
                event_day=log_local_day,
                points=DAILY_GOAL_POINTS,
                created_at=now_utc,
            )
            if created_goal is not None:
                points_awarded += DAILY_GOAL_POINTS
                events.append("celebrate")

        log_day_iso = log_local_day.isoformat()
        if (
            not was_fainted
            and "wake_up" not in existing_reasons
            and pet.lives < PET_MAX_LIVES
            and log_day_iso not in pet.life_gain_days
        ):
            pet.lives += 1
            pet.life_gain_days = [*pet.life_gain_days, log_day_iso]
            events.append("life_gained")

        if (
            pet.streak > prev_streak
            and pet.streak > 0
            and pet.streak % 7 == 0
            and "celebrate" not in events
        ):
            events.append("celebrate")

        return events, points_awarded, goal_ml

    async def _reconcile_pet_after_mutation(
        self,
        *,
        user: User,
        pet: Pet,
        all_logs: Sequence[WaterLog],
        affected_days: set[date],
        today: date,
        now_utc: datetime,
    ) -> None:
        created_local_day = local_day_for(pet.created_at, user.timezone)
        yesterday = today - timedelta(days=1)

        for affected_day in sorted(affected_days):
            day_logs = [
                item
                for item in all_logs
                if local_day_for(item.logged_at, user.timezone) == affected_day
            ]
            existing_events = await self._pet_repo.list_points_events_for_day(pet.id, affected_day)
            existing_reasons = {item.reason for item in existing_events}

            if not day_logs:
                await self._pet_repo.delete_day_points_events_by_reasons(
                    pet_id=pet.id,
                    event_day=affected_day,
                    reasons=("daily_log", "daily_goal", "wake_up"),
                )
                if "wake_up" in existing_reasons:
                    pet.lives = max(0, pet.lives - 1)
                elif (
                    affected_day <= yesterday
                    and affected_day >= created_local_day
                    and pet.last_rollover_day is not None
                    and affected_day <= pet.last_rollover_day
                    and (pet.pause_until is None or affected_day > pet.pause_until)
                    and affected_day.isoformat() not in pet.life_loss_days
                    and pet.lives > 0
                ):
                    pet.lives -= 1
                    pet.life_loss_days = [*pet.life_loss_days, affected_day.isoformat()]
                continue

            if "daily_log" not in existing_reasons:
                await self._pet_repo.add_points_event(
                    pet_id=pet.id,
                    reason="daily_log",
                    event_day=affected_day,
                    points=DAILY_LOG_POINTS,
                    created_at=now_utc,
                )

            day_total_ml = sum(item.volume_ml for item in day_logs)
            goal_ml, _ = await self._goal_service.resolve_goal_for_day(user, affected_day)
            if goal_ml <= day_total_ml <= settings.goal_max_ml:
                if "daily_goal" not in existing_reasons:
                    await self._pet_repo.add_points_event(
                        pet_id=pet.id,
                        reason="daily_goal",
                        event_day=affected_day,
                        points=DAILY_GOAL_POINTS,
                        created_at=now_utc,
                    )
            elif "daily_goal" in existing_reasons:
                await self._pet_repo.delete_day_points_events_by_reasons(
                    pet_id=pet.id,
                    event_day=affected_day,
                    reasons=("daily_goal",),
                )

        logged_days = {local_day_for(item.logged_at, user.timezone) for item in all_logs}
        retained_gain_days: list[str] = []
        for gain_iso in pet.life_gain_days:
            gain_day = date.fromisoformat(gain_iso)
            if gain_day in logged_days:
                retained_gain_days.append(gain_iso)
            else:
                pet.lives = max(0, pet.lives - 1)
        pet.life_gain_days = retained_gain_days

        for affected_day in sorted(affected_days):
            day_iso = affected_day.isoformat()
            if (
                affected_day in logged_days
                and day_iso not in pet.life_gain_days
                and pet.lives < PET_MAX_LIVES
            ):
                day_events = await self._pet_repo.list_points_events_for_day(pet.id, affected_day)
                day_reasons = {item.reason for item in day_events}
                if "wake_up" not in day_reasons:
                    pet.lives += 1
                    pet.life_gain_days = [*pet.life_gain_days, day_iso]

        pet.last_log_day = max(logged_days) if logged_days else None
        pet.streak = compute_streak(logged_days, today)
        pet.points = max(0, await self._pet_repo.sum_points(pet.id))
        pet.updated_at = now_utc

    async def _build_current_pet_response(
        self,
        user: User,
        pet: Pet,
        all_logs: Sequence[WaterLog],
        today: date,
        *,
        resolved_today_goal_ml: int | None = None,
    ) -> PetResponse:
        goal_ml = (
            resolved_today_goal_ml
            if resolved_today_goal_ml is not None
            else (await self._goal_service.resolve_goal_for_day(user, today))[0]
        )
        return PetService.build_pet_response(
            user=user,
            pet=pet,
            all_logs=all_logs,
            goal_ml=goal_ml,
            today=today,
        )

    @staticmethod
    def _validate_log_timestamp(
        logged_at: datetime,
        now_utc: datetime,
        timezone_name: str,
    ) -> tuple[datetime, date, date]:
        logged_utc = logged_at.astimezone(UTC)
        max_clock_skew = timedelta(minutes=2)
        if logged_utc > now_utc:
            if logged_utc - now_utc <= max_clock_skew:
                logged_utc = now_utc
            else:
                raise AppError(ErrorCode.FUTURE_DATE)
        today = local_day_for(now_utc, timezone_name)
        log_local_day = local_day_for(logged_utc, timezone_name)
        if log_local_day > today:
            raise AppError(ErrorCode.FUTURE_DATE)
        if log_local_day < today - timedelta(days=1):
            raise AppError(ErrorCode.RETRO_LIMIT)
        return logged_utc, log_local_day, today
