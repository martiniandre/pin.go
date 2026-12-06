import re
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Path
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import ClockPort, get_clock
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError, ErrorCode
from app.observability.models import FeatureFlag
from app.observability.schemas import (
    AdminMetricsResponse,
    FeatureFlagsResponse,
    FeatureFlagUpdateRequest,
)
from app.pet.models import Pet, PointsEvent
from app.water.models import WaterLog

DEFAULT_FEATURE_FLAGS: dict[str, bool] = {
    "widget_quick_log": True,
    "shareable_pet_card": True,
    "premium_enabled": True,
    "smart_reminders_enabled": True,
    "pet_pause_enabled": True,
    "consistency_dashboard_enabled": True,
    "pet_cosmetics_enabled": True,
}

flags_router = APIRouter(prefix="/flags", tags=["observability"])
admin_router = APIRouter(prefix="/admin", tags=["admin"])


def _require_admin_key(
    x_admin_key: Annotated[str | None, Header(alias="X-Admin-Key")] = None,
) -> None:
    expected = settings.admin_api_key
    if not expected or not x_admin_key or not secrets.compare_digest(x_admin_key, expected):
        raise AppError(ErrorCode.UNAUTHORIZED)


async def _load_merged_flags(db: AsyncSession) -> dict[str, bool]:
    merged = dict(DEFAULT_FEATURE_FLAGS)
    rows = (await db.execute(select(FeatureFlag))).scalars().all()
    for row in rows:
        merged[row.key] = row.enabled
    return merged


@flags_router.get("", response_model=FeatureFlagsResponse)
async def get_feature_flags(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> FeatureFlagsResponse:
    """Return active feature flags without requiring an app update (RF-91)."""
    return FeatureFlagsResponse(flags=await _load_merged_flags(db))


_FLAG_KEY_PATTERN = re.compile(r"^[a-z][a-z0-9_]{1,63}$")


@admin_router.put(
    "/flags/{flag_key}",
    response_model=FeatureFlagsResponse,
    dependencies=[Depends(_require_admin_key)],
)
async def update_feature_flag(
    flag_key: Annotated[str, Path(min_length=2, max_length=64)],
    payload: FeatureFlagUpdateRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> FeatureFlagsResponse:
    """Toggle a feature flag at runtime (RF-91)."""
    if not _FLAG_KEY_PATTERN.fullmatch(flag_key):
        raise AppError(ErrorCode.VALIDATION_ERROR, message="Invalid feature flag key format.")
    existing = await db.get(FeatureFlag, flag_key)
    now_utc = clock.now_utc()
    if existing is None:
        db.add(
            FeatureFlag(
                key=flag_key,
                enabled=payload.enabled,
                description=payload.description,
                updated_at=now_utc,
            )
        )
    else:
        existing.enabled = payload.enabled
        if payload.description:
            existing.description = payload.description
        existing.updated_at = now_utc
    await db.commit()
    return FeatureFlagsResponse(flags=await _load_merged_flags(db))


@admin_router.get(
    "/metrics",
    response_model=AdminMetricsResponse,
    dependencies=[Depends(_require_admin_key)],
)
async def get_admin_metrics(
    db: Annotated[AsyncSession, Depends(get_db)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> AdminMetricsResponse:
    """Return anonymized aggregate activation, widget, and wake-up KPIs (RF-90, RNF-22)."""
    now_utc = clock.now_utc()
    today_utc = now_utc.date()

    total_active_users = int(
        (
            await db.execute(select(func.count(User.id)).where(User.deleted_at.is_(None)))
        ).scalar_one()
    )
    users_with_pet_setup = int(
        (
            await db.execute(select(func.count(Pet.id)).where(Pet.setup_completed.is_(True)))
        ).scalar_one()
    )
    users_logged_today = int(
        (
            await db.execute(select(func.count(Pet.id)).where(Pet.last_log_day == today_utc))
        ).scalar_one()
    )
    widget_logs_count = int(
        (
            await db.execute(select(func.count(WaterLog.id)).where(WaterLog.source == "widget"))
        ).scalar_one()
    )
    shortcut_logs_count = int(
        (
            await db.execute(select(func.count(WaterLog.id)).where(WaterLog.source == "shortcut"))
        ).scalar_one()
    )
    wake_ups_count = int(
        (
            await db.execute(
                select(func.count(PointsEvent.id)).where(PointsEvent.reason == "wake_up")
            )
        ).scalar_one()
    )

    return AdminMetricsResponse(
        computed_at=now_utc,
        total_active_users=total_active_users,
        users_with_pet_setup=users_with_pet_setup,
        users_logged_today=users_logged_today,
        widget_logs_count=widget_logs_count,
        shortcut_logs_count=shortcut_logs_count,
        wake_ups_count=wake_ups_count,
    )
