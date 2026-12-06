import asyncio
from collections import defaultdict
from datetime import date
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import ClockPort, SystemClock
from app.core.database import async_session_factory
from app.core.logging import get_logger
from app.pet.engine import compute_pet_state, local_day_for
from app.pet.models import Pet
from app.pet.schemas import PET_DEFAULT_NAME, PetState
from app.pet.service import PetService
from app.reminders.dependencies import get_push_provider, get_weather_provider
from app.reminders.engine import (
    build_due_reminder_times,
    build_reminder_copy,
    build_smart_reminder_times,
    find_due_slot_start,
    should_send_reminder,
)
from app.reminders.models import PushToken, Reminder
from app.reminders.ports import PushMessage, PushProviderPort, WeatherProviderPort
from app.water.models import WaterLog

logger = get_logger("reminders.jobs")


WEATHER_PREFETCH_CONCURRENCY = 10


async def dispatch_reminders_for_session(
    session: AsyncSession,
    push_provider: PushProviderPort,
    clock: ClockPort | None = None,
    weather_provider: WeatherProviderPort | None = None,
) -> dict[str, int]:
    """Evaluate due reminders across user timezones and dispatch via PushProviderPort."""
    active_clock = clock or SystemClock()
    now_utc = active_clock.now_utc()

    stmt = (
        select(Reminder, User)
        .join(User, Reminder.user_id == User.id)
        .where(User.deleted_at.is_(None), Reminder.enabled.is_(True))
    )
    if session.bind is not None and session.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update(of=Reminder, skip_locked=True)
    rows = (await session.execute(stmt)).all()
    if not rows:
        return {"processed_reminders": 0, "sent_messages": 0, "skipped_count": 0}

    user_ids = [user.id for _, user in rows]

    tokens_stmt = select(PushToken).where(PushToken.user_id.in_(user_ids))
    tokens_by_user: dict[UUID, list[PushToken]] = defaultdict(list)
    for pt in (await session.execute(tokens_stmt)).scalars().all():
        tokens_by_user[pt.user_id].append(pt)

    pets_stmt = select(Pet).where(Pet.user_id.in_(user_ids))
    pets_by_user = {pet.user_id: pet for pet in (await session.execute(pets_stmt)).scalars().all()}

    logs_stmt = select(WaterLog).where(WaterLog.user_id.in_(user_ids))
    logs_by_user: dict[UUID, list[WaterLog]] = defaultdict(list)
    for log in (await session.execute(logs_stmt)).scalars().all():
        logs_by_user[log.user_id].append(log)

    # Pre-fetch unique (city, local_day) temperatures concurrently with bounded parallelism
    # so smart-reminder users do not trigger an O(N) serial HTTP waterfall.
    weather_by_key: dict[tuple[str, date], float | None] = {}
    if weather_provider is not None:
        unique_lookups: dict[tuple[str, date], str] = {}
        for reminder, user in rows:
            if (
                reminder.kind == "smart"
                and user.city
                and user.city.strip()
                and tokens_by_user.get(user.id)
            ):
                local_day = now_utc.astimezone(ZoneInfo(user.timezone)).date()
                normalized_city = user.city.strip().lower()
                unique_lookups.setdefault((normalized_city, local_day), user.city.strip())

        if unique_lookups:
            sem = asyncio.Semaphore(WEATHER_PREFETCH_CONCURRENCY)

            async def _fetch_weather(
                key: tuple[str, date],
                raw_city: str,
            ) -> tuple[tuple[str, date], float | None]:
                async with sem:
                    temp = await weather_provider.get_daily_max_temp_c(
                        city=raw_city,
                        local_day=key[1],
                    )
                    return key, temp

            fetched = await asyncio.gather(
                *(_fetch_weather(key, raw_city) for key, raw_city in unique_lookups.items())
            )
            weather_by_key = dict(fetched)

    pet_service = PetService(session)
    messages: list[PushMessage] = []
    processed_reminders = 0
    skipped_count = 0
    any_db_change = False

    for reminder, user in rows:
        processed_reminders += 1
        user_tokens = tokens_by_user.get(user.id, [])
        if not user_tokens:
            skipped_count += 1
            continue

        tz = ZoneInfo(user.timezone)
        local_now = now_utc.astimezone(tz)
        local_day = local_now.date()

        sent_today_count = reminder.sent_today_count if reminder.sent_today_date == local_day else 0

        pet = pets_by_user.get(user.id)
        if pet is not None:
            logged_days = {
                local_day_for(log.logged_at, user.timezone) for log in logs_by_user[user.id]
            }
            if pet_service.sync_rollover_and_streak(
                user=user,
                pet=pet,
                logged_days=logged_days,
                today=local_day,
                now_utc=now_utc,
            ):
                any_db_change = True
            pet_state: PetState = compute_pet_state(
                last_log_day=pet.last_log_day,
                pause_until=pet.pause_until,
                lives=pet.lives,
                today=local_day,
                created_local_day=local_day_for(pet.created_at, user.timezone),
            )
            pet_name = pet.name
        else:
            pet_state = "happy"
            pet_name = PET_DEFAULT_NAME

        if reminder.kind == "smart":
            user_logs = logs_by_user.get(user.id, [])
            recent_log_at_local = (
                max((log.logged_at.astimezone(tz) for log in user_logs), default=None)
                if user_logs
                else None
            )
            routine_hours = [log.logged_at.astimezone(tz).hour for log in user_logs]
            max_temp_c: float | None = None
            if weather_provider is not None and user.city and user.city.strip():
                max_temp_c = weather_by_key.get((user.city.strip().lower(), local_day))
            due_times = build_smart_reminder_times(
                base_times=reminder.times,
                max_temp_c=max_temp_c,
                quiet_start=reminder.quiet_start,
                quiet_end=reminder.quiet_end,
                max_per_day=reminder.max_per_day,
                recent_log_at_local=recent_log_at_local,
                local_now=local_now,
                routine_hours=routine_hours,
            )
        else:
            due_times = build_due_reminder_times(
                kind=reminder.kind,
                times=reminder.times,
                interval_minutes=reminder.interval_minutes,
                interval_start=reminder.interval_start,
                interval_end=reminder.interval_end,
                max_per_day=reminder.max_per_day,
            )
        last_sent_local = (
            reminder.last_sent_at.astimezone(tz) if reminder.last_sent_at is not None else None
        )
        due_slot = find_due_slot_start(
            due_times=due_times,
            local_now=local_now,
            last_sent_local=last_sent_local,
        )
        is_life_warning = pet_state in {"tired", "sleepy"}

        if due_slot is None or not should_send_reminder(
            reminder,
            pet_state,
            local_now,
            sent_today_count,
            is_life_warning=is_life_warning,
        ):
            skipped_count += 1
            continue

        title, body = build_reminder_copy(pet_name, is_life_warning=is_life_warning)
        for pt in user_tokens:
            messages.append(
                PushMessage(
                    to_token=pt.token,
                    title=title,
                    body=body,
                    data={"type": "hydration_reminder"},
                )
            )

        reminder.sent_today_count = sent_today_count + 1
        reminder.sent_today_date = local_day
        reminder.last_sent_at = now_utc
        reminder.updated_at = now_utc
        any_db_change = True

    # Commit reminder state before dispatching pushes (at-most-once delivery)
    # so a DB commit failure or overlapping worker never causes duplicate pushes.
    if any_db_change:
        await session.commit()

    if messages:
        await push_provider.send_batch(messages)

    stats = {
        "processed_reminders": processed_reminders,
        "sent_messages": len(messages),
        "skipped_count": skipped_count,
    }
    logger.info("reminders.dispatch_job.completed", extra=stats)
    return stats


async def dispatch_reminders_job(ctx: dict[Any, Any]) -> dict[str, int]:
    """ARQ cron entrypoint dispatching due hydration reminders."""
    _ = ctx
    push_provider = get_push_provider()
    weather_provider = get_weather_provider()
    async with async_session_factory() as session:
        return await dispatch_reminders_for_session(
            session,
            push_provider,
            weather_provider=weather_provider,
        )
