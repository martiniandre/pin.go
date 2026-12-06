from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.pet.schemas import PET_MAX_LIVES, PetEvent, PetState, PetTodaySummary


@dataclass(frozen=True, slots=True)
class RolloverResult:
    """Outcome of evaluating completed local days for missed-day life loss."""

    lives: int
    last_rollover_day: date
    events: list[PetEvent]
    lost_days: list[date]


def local_day_for(dt: datetime, timezone_name: str) -> date:
    """Convert a timestamp into the local calendar date for an IANA timezone."""
    aware = dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt
    return aware.astimezone(ZoneInfo(timezone_name)).date()


def local_day_bounds_utc(
    start_day: date,
    end_day: date,
    timezone_name: str,
) -> tuple[datetime, datetime]:
    """Return half-open [start_utc, end_utc) bounds across DST transitions."""
    tz = ZoneInfo(timezone_name)
    start_local = datetime.combine(start_day, time.min, tzinfo=tz)
    end_local = datetime.combine(end_day + timedelta(days=1), time.min, tzinfo=tz)
    return start_local.astimezone(UTC), end_local.astimezone(UTC)


def compute_pet_state(
    last_log_day: date | None,
    pause_until: date | None,
    lives: int,
    today: date,
    created_local_day: date,
) -> PetState:
    """Compute the pet state on read (never persisted)."""
    if pause_until is not None and today <= pause_until:
        return "paused"
    if lives <= 0:
        return "fainted"
    reference_day = last_log_day if last_log_day is not None else created_local_day
    if reference_day >= today:
        return "happy"
    days_without_log = (today - reference_day).days
    if days_without_log == 1:
        return "tired"
    return "sleepy"


def compute_days_to_next_life(
    streak: int,
    lives: int,
    max_lives: int = PET_MAX_LIVES,
) -> int:
    """Compute logged days remaining until earning +1 life (1 per logged day, 0 when maxed)."""
    _ = streak
    if lives >= max_lives:
        return 0
    return 1


def consecutive_streak_ending_on(logged_days: set[date], target_day: date) -> int:
    """Count consecutive logged days ending specifically on target_day."""
    if target_day not in logged_days:
        return 0
    streak = 0
    cursor = target_day
    while cursor in logged_days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def compute_streak(logged_days: set[date], today: date) -> int:
    """Count consecutive days with at least one log up to today (or yesterday)."""
    if not logged_days:
        return 0

    latest = max(logged_days)
    if latest >= today:
        cursor = latest
    elif (today - timedelta(days=1)) in logged_days:
        cursor = today - timedelta(days=1)
    else:
        return 0

    return consecutive_streak_ending_on(logged_days, cursor)


def evaluate_rollover_days(
    *,
    current_lives: int,
    last_rollover_day: date | None,
    pause_until: date | None,
    logged_days: set[date],
    today: date,
    created_local_day: date,
) -> RolloverResult:
    """Evaluate missed completed days up to yesterday and deduct up to 1 life per day."""
    end_day = today - timedelta(days=1)
    start_day = (
        last_rollover_day + timedelta(days=1)
        if last_rollover_day is not None
        else created_local_day
    )

    if start_day > end_day:
        resolved_rollover = last_rollover_day if last_rollover_day is not None else end_day
        return RolloverResult(
            lives=current_lives,
            last_rollover_day=resolved_rollover,
            events=[],
            lost_days=[],
        )

    lives = current_lives
    events: list[PetEvent] = []
    lost_days: list[date] = []
    cursor = start_day
    while cursor <= end_day:
        is_paused = pause_until is not None and cursor <= pause_until
        if not is_paused and cursor not in logged_days and lives > 0:
            lives -= 1
            lost_days.append(cursor)
            if "life_lost" not in events:
                events.append("life_lost")
        cursor += timedelta(days=1)

    return RolloverResult(
        lives=lives,
        last_rollover_day=end_day,
        events=events,
        lost_days=lost_days,
    )


def build_today_summary(
    *,
    today: date,
    day_volumes: list[int],
    last_log_at: datetime | None,
    goal_ml: int,
    safety_cap_ml: int,
) -> PetTodaySummary:
    """Aggregate today's hydration summary and safety-cap status."""
    total_ml = sum(day_volumes)
    return PetTodaySummary(
        date=today,
        total_ml=total_ml,
        goal_ml=goal_ml,
        logs=len(day_volumes),
        last_log_at=last_log_at,
        safety_cap_ml=safety_cap_ml,
        safety_cap_reached=total_ml > safety_cap_ml,
    )
