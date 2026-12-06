import calendar
from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Literal, cast
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.account.schemas import AccountProfileResponse
from app.account.service import AccountService
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.pet.engine import local_day_for
from app.pet.schemas import PetResponse
from app.pet.service import PetService
from app.reminders.models import Reminder
from app.subscription.models import Subscription, WebhookEvent
from app.subscription.providers import PaymentProviderPort
from app.subscription.schemas import (
    CheckoutRequest,
    CityUpdateRequest,
    DashboardCalendarDay,
    DashboardPeriodStat,
    DashboardResponse,
    PausePetRequest,
    PaymentProviderName,
    PetCosmeticsUpdateRequest,
    RestoreSubscriptionRequest,
    SubscriptionPlan,
    SubscriptionResponse,
    SubscriptionStatus,
    WebhookAckResponse,
    WebhookPayload,
)
from app.water.models import WaterLog
from app.water.repository import WaterRepository

logger = get_logger("subscription")

PeriodName = Literal["morning", "lunch", "afternoon", "evening"]


async def is_user_premium(session: AsyncSession, user_id: UUID, now_utc: datetime) -> bool:
    """Server-side authoritative Premium validation (never trust client)."""
    sub = (
        await session.execute(select(Subscription).where(Subscription.user_id == user_id))
    ).scalar_one_or_none()
    if sub is None or sub.status != "active":
        return False
    return not (sub.expires_at is not None and sub.expires_at <= now_utc)


def _compute_best_streak(logged_days: set[date]) -> int:
    if not logged_days:
        return 0
    sorted_days = sorted(logged_days)
    best = 1
    current = 1
    for idx in range(1, len(sorted_days)):
        if (sorted_days[idx] - sorted_days[idx - 1]).days == 1:
            current += 1
            best = max(best, current)
        else:
            current = 1
    return best


def _classify_period(hour: int) -> PeriodName:
    if hour < 11:
        return "morning"
    if hour < 14:
        return "lunch"
    if hour < 18:
        return "afternoon"
    return "evening"


class SubscriptionService:
    """Server-validated Premium subscription, pause, cosmetics, city, and consistency dashboard."""

    def __init__(self, session: AsyncSession, payment_provider: PaymentProviderPort) -> None:
        self._session = session
        self._payment = payment_provider

    async def get_subscription(self, user: User, now_utc: datetime) -> SubscriptionResponse:
        sub = (
            await self._session.execute(select(Subscription).where(Subscription.user_id == user.id))
        ).scalar_one_or_none()
        if sub is None:
            return SubscriptionResponse(
                plan="free",
                status="expired",
                is_premium=False,
                provider="fake",
                expires_at=None,
            )
        active = sub.status == "active" and (sub.expires_at is None or sub.expires_at > now_utc)
        status: SubscriptionStatus = (
            "active"
            if active
            else cast(SubscriptionStatus, sub.status if sub.status != "active" else "expired")
        )
        return SubscriptionResponse(
            plan=cast(SubscriptionPlan, sub.plan if active else "free"),
            status=status,
            is_premium=active,
            provider=cast(PaymentProviderName, sub.provider),
            expires_at=sub.expires_at,
        )

    async def checkout(
        self,
        user: User,
        payload: CheckoutRequest,
        now_utc: datetime,
    ) -> SubscriptionResponse:
        verified = await self._payment.verify_checkout(
            user_id=str(user.id),
            plan=payload.plan,
            provider=payload.provider,
            now_utc=now_utc,
        )
        if not verified.valid:
            raise AppError(ErrorCode.VALIDATION_ERROR, message="Payment verification failed.")

        sub = await self._upsert_active_subscription(
            user_id=user.id,
            plan=verified.plan,
            provider=payload.provider,
            external_sub_id=verified.external_subscription_id,
            expires_at=verified.expires_at,
            now_utc=now_utc,
        )
        await self._session.commit()
        logger.info("subscription.activated", extra={"user_id": str(user.id), "plan": sub.plan})
        return await self.get_subscription(user, now_utc)

    async def restore(
        self,
        user: User,
        payload: RestoreSubscriptionRequest,
        now_utc: datetime,
    ) -> SubscriptionResponse:
        verified = await self._payment.verify_restore(
            user_id=str(user.id),
            provider=payload.provider,
            receipt_token=payload.receipt_token,
            now_utc=now_utc,
        )
        if not verified.valid:
            raise AppError(ErrorCode.VALIDATION_ERROR, message="Could not restore subscription.")

        await self._upsert_active_subscription(
            user_id=user.id,
            plan=verified.plan,
            provider=payload.provider,
            external_sub_id=verified.external_subscription_id,
            expires_at=verified.expires_at,
            now_utc=now_utc,
        )
        await self._session.commit()
        logger.info("subscription.restored", extra={"user_id": str(user.id)})
        return await self.get_subscription(user, now_utc)

    async def cancel(self, user: User, now_utc: datetime) -> SubscriptionResponse:
        """Cancel Premium preserving pet, points, and history; revert smart reminders (RF-82)."""
        sub = (
            await self._session.execute(select(Subscription).where(Subscription.user_id == user.id))
        ).scalar_one_or_none()
        if sub is not None:
            sub.status = "canceled"
            sub.expires_at = now_utc
            sub.updated_at = now_utc

        reminder = (
            await self._session.execute(select(Reminder).where(Reminder.user_id == user.id))
        ).scalar_one_or_none()
        if reminder is not None and reminder.kind == "smart":
            reminder.kind = "fixed"
            reminder.updated_at = now_utc

        await self._session.commit()
        logger.info("subscription.canceled", extra={"user_id": str(user.id)})
        return await self.get_subscription(user, now_utc)

    async def process_webhook(
        self,
        provider: str,
        payload: WebhookPayload,
        now_utc: datetime,
    ) -> WebhookAckResponse:
        """Idempotent webhook ingestion deduplicated by event_id (RNF-24)."""
        existing = await self._session.get(WebhookEvent, payload.event_id)
        if existing is not None:
            return WebhookAckResponse(processed=True, duplicate=True)

        try:
            async with self._session.begin_nested():
                self._session.add(
                    WebhookEvent(
                        event_id=payload.event_id,
                        provider=provider,
                        event_type=payload.event_type,
                        processed_at=now_utc,
                    )
                )
                await self._session.flush()
        except IntegrityError:
            return WebhookAckResponse(processed=True, duplicate=True)

        user_uuid = UUID(payload.user_id)
        user = await self._session.get(User, user_uuid)
        if user is not None:
            if payload.event_type == "subscription.activated":
                expires = payload.expires_at or (
                    now_utc + timedelta(days=365 if payload.plan == "annual" else 30)
                )
                await self._upsert_active_subscription(
                    user_id=user.id,
                    plan=payload.plan,
                    provider=cast(
                        PaymentProviderName,
                        provider if provider in {"apple", "google", "stripe", "fake"} else "stripe",
                    ),
                    external_sub_id=payload.event_id,
                    expires_at=expires,
                    now_utc=now_utc,
                )
            else:
                sub = (
                    await self._session.execute(
                        select(Subscription).where(Subscription.user_id == user.id)
                    )
                ).scalar_one_or_none()
                if sub is not None:
                    sub.status = (
                        "canceled" if payload.event_type == "subscription.canceled" else "expired"
                    )
                    sub.expires_at = now_utc
                    sub.updated_at = now_utc
                reminder = (
                    await self._session.execute(select(Reminder).where(Reminder.user_id == user.id))
                ).scalar_one_or_none()
                if reminder is not None and reminder.kind == "smart":
                    reminder.kind = "fixed"
                    reminder.updated_at = now_utc

        await self._session.commit()
        return WebhookAckResponse(processed=True, duplicate=False)

    async def pause_pet(
        self,
        user: User,
        payload: PausePetRequest,
        now_utc: datetime,
    ) -> PetResponse:
        if not await is_user_premium(self._session, user.id, now_utc):
            raise AppError(ErrorCode.PREMIUM_REQUIRED)

        pet_service = PetService(self._session)
        today = local_day_for(now_utc, user.timezone)
        pet, _ = await pet_service.get_or_provision_pet(user, today, now_utc)
        pet.pause_until = today + timedelta(days=payload.days)
        pet.updated_at = now_utc
        await self._session.commit()
        return await pet_service.get_pet(user, now_utc)

    async def unpause_pet(self, user: User, now_utc: datetime) -> PetResponse:
        pet_service = PetService(self._session)
        today = local_day_for(now_utc, user.timezone)
        pet, _ = await pet_service.get_or_provision_pet(user, today, now_utc)
        pet.pause_until = None
        pet.updated_at = now_utc
        await self._session.commit()
        return await pet_service.get_pet(user, now_utc)

    async def update_cosmetics(
        self,
        user: User,
        payload: PetCosmeticsUpdateRequest,
        now_utc: datetime,
    ) -> PetResponse:
        if not await is_user_premium(self._session, user.id, now_utc):
            raise AppError(ErrorCode.PREMIUM_REQUIRED)

        pet_service = PetService(self._session)
        today = local_day_for(now_utc, user.timezone)
        pet, _ = await pet_service.get_or_provision_pet(user, today, now_utc)
        if payload.scene is not None:
            pet.scene = payload.scene
        if payload.accessory is not None:
            pet.accessory = payload.accessory
        pet.updated_at = now_utc
        await self._session.commit()
        return await pet_service.get_pet(user, now_utc)

    async def update_city(
        self,
        user: User,
        payload: CityUpdateRequest,
    ) -> AccountProfileResponse:
        """Save only city name string for weather lookup — never coordinates (RF-47, RNF-11)."""
        clean_city = payload.city.strip() if payload.city else None
        user.city = clean_city or None
        await self._session.commit()
        return AccountService.build_profile(user)

    async def get_dashboard(
        self,
        user: User,
        month: str | None,
        now_utc: datetime,
    ) -> DashboardResponse:
        if not await is_user_premium(self._session, user.id, now_utc):
            raise AppError(ErrorCode.PREMIUM_REQUIRED)

        tz = ZoneInfo(user.timezone)
        today = now_utc.astimezone(tz).date()
        if month:
            try:
                year_str, month_str = month.split("-", maxsplit=1)
                year_val, month_val = int(year_str), int(month_str)
                if not (1 <= month_val <= 12):
                    raise ValueError
            except ValueError as exc:
                raise AppError(
                    ErrorCode.VALIDATION_ERROR,
                    message="Month must be formatted as YYYY-MM.",
                ) from exc
        else:
            year_val, month_val = today.year, today.month

        month_key = f"{year_val:04d}-{month_val:02d}"
        days_in_month = calendar.monthrange(year_val, month_val)[1]
        pet_service = PetService(self._session)
        pet_response = await pet_service.get_pet(user, now_utc)

        water_repo = WaterRepository(self._session)
        all_logs: list[WaterLog] = await water_repo.list_all_for_user(user.id)

        all_logged_days: set[date] = set()
        month_logged_days: set[date] = set()
        prev_year = year_val - 1 if month_val == 1 else year_val
        prev_month = 12 if month_val == 1 else month_val - 1
        prev_month_days: set[date] = set()
        period_days: dict[PeriodName, set[date]] = defaultdict(set)
        weekday_counts: dict[int, int] = defaultdict(int)

        for log in all_logs:
            local_dt = log.logged_at.astimezone(tz)
            day = local_dt.date()
            all_logged_days.add(day)
            if day.year == year_val and day.month == month_val:
                month_logged_days.add(day)
                period_days[_classify_period(local_dt.hour)].add(day)
                weekday_counts[day.weekday()] += 1
            elif day.year == prev_year and day.month == prev_month:
                prev_month_days.add(day)

        calendar_days: list[DashboardCalendarDay] = []
        elapsed_days = 0
        for day_num in range(1, days_in_month + 1):
            d = date(year_val, month_val, day_num)
            if d > today:
                day_status: Literal["logged", "missed", "future"] = "future"
            else:
                elapsed_days += 1
                day_status = "logged" if d in month_logged_days else "missed"
            calendar_days.append(
                DashboardCalendarDay(day=day_num, date=d.isoformat(), status=day_status)
            )

        denom = max(len(month_logged_days), 1)
        period_order: tuple[PeriodName, ...] = ("morning", "lunch", "afternoon", "evening")
        periods = [
            DashboardPeriodStat(
                period=p,
                percentage=round((len(period_days[p]) / denom) * 100) if month_logged_days else 0,
            )
            for p in period_order
        ]
        weakest_period = (
            min(periods, key=lambda item: item.percentage).period
            if len(month_logged_days) >= 3
            else None
        )
        weakest_weekday = (
            min(range(7), key=lambda wd: weekday_counts.get(wd, 0))
            if len(month_logged_days) >= 3
            else None
        )

        return DashboardResponse(
            month=month_key,
            current_streak=pet_response.streak,
            best_streak=_compute_best_streak(all_logged_days),
            logged_days_in_month=len(month_logged_days),
            elapsed_days_in_month=elapsed_days,
            previous_month_delta=len(month_logged_days) - len(prev_month_days),
            has_enough_data=len(all_logged_days) >= 3,
            calendar_days=calendar_days,
            periods=periods,
            weakest_period=weakest_period,
            weakest_weekday=weakest_weekday,
        )

    async def _upsert_active_subscription(
        self,
        *,
        user_id: UUID,
        plan: str,
        provider: PaymentProviderName,
        external_sub_id: str,
        expires_at: datetime,
        now_utc: datetime,
    ) -> Subscription:
        sub = (
            await self._session.execute(select(Subscription).where(Subscription.user_id == user_id))
        ).scalar_one_or_none()
        if sub is None:
            try:
                async with self._session.begin_nested():
                    sub = Subscription(
                        user_id=user_id,
                        plan=plan,
                        status="active",
                        provider=provider,
                        external_subscription_id=external_sub_id,
                        expires_at=expires_at,
                        created_at=now_utc,
                        updated_at=now_utc,
                    )
                    self._session.add(sub)
                    await self._session.flush()
                return sub
            except IntegrityError:
                sub = (
                    await self._session.execute(
                        select(Subscription).where(Subscription.user_id == user_id)
                    )
                ).scalar_one()

        sub.plan = plan
        sub.status = "active"
        sub.provider = provider
        sub.external_subscription_id = external_sub_id
        sub.expires_at = expires_at
        sub.updated_at = now_utc
        await self._session.flush()
        return sub
