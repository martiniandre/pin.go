from collections import defaultdict
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import ClockPort, SystemClock
from app.core.database import async_session_factory
from app.core.logging import get_logger
from app.pet.engine import local_day_for
from app.pet.models import Pet
from app.pet.service import PetService
from app.water.models import WaterLog

logger = get_logger("pet.jobs")


async def run_day_rollover_for_session(
    session: AsyncSession,
    clock: ClockPort | None = None,
) -> dict[str, int]:
    """Evaluate day rollover idempotently for all active users with a pet."""
    active_clock = clock or SystemClock()
    now_utc = active_clock.now_utc()

    stmt = select(Pet, User).join(User, Pet.user_id == User.id).where(User.deleted_at.is_(None))
    rows = (await session.execute(stmt)).all()
    if not rows:
        return {"processed_pets": 0, "lives_lost_count": 0, "fainted_count": 0}

    user_ids = [user.id for _, user in rows]
    logs_stmt = select(WaterLog).where(WaterLog.user_id.in_(user_ids))
    all_logs = list((await session.execute(logs_stmt)).scalars().all())
    logs_by_user: dict[UUID, list[WaterLog]] = defaultdict(list)
    for log in all_logs:
        logs_by_user[log.user_id].append(log)

    pet_service = PetService(session)
    processed_pets = 0
    lives_lost_count = 0
    fainted_count = 0
    any_changed = False

    for pet, user in rows:
        processed_pets += 1
        today = local_day_for(now_utc, user.timezone)
        prev_lives = pet.lives
        logged_days = {local_day_for(log.logged_at, user.timezone) for log in logs_by_user[user.id]}
        changed = pet_service.sync_rollover_and_streak(
            user=user,
            pet=pet,
            logged_days=logged_days,
            today=today,
            now_utc=now_utc,
        )
        if changed:
            any_changed = True
        if pet.lives < prev_lives:
            lives_lost_count += prev_lives - pet.lives
            if pet.lives == 0:
                fainted_count += 1

    if any_changed:
        await session.commit()

    stats = {
        "processed_pets": processed_pets,
        "lives_lost_count": lives_lost_count,
        "fainted_count": fainted_count,
    }
    logger.info("pet.rollover_job.completed", extra=stats)
    return stats


async def run_day_rollover_job(ctx: dict[Any, Any]) -> dict[str, int]:
    """ARQ cron entrypoint running day rollover across user timezones."""
    _ = ctx
    async with async_session_factory() as session:
        return await run_day_rollover_for_session(session)
