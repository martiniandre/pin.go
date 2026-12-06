from collections.abc import Sequence
from datetime import UTC, datetime, time, timedelta
from typing import Protocol

from app.pet.schemas import PetState
from app.reminders.schemas import REMINDER_MAX_PER_DAY


class ReminderConfigLike(Protocol):
    """Minimal reminder configuration surface evaluated by pure scheduling rules."""

    enabled: bool
    quiet_start: str
    quiet_end: str
    max_per_day: int


def parse_hhmm(value: str) -> time:
    """Parse an HH:MM string into a datetime.time."""
    hours_str, minutes_str = value.split(":", maxsplit=1)
    return time(hour=int(hours_str), minute=int(minutes_str))


def is_within_quiet_hours(local_time: time, quiet_start: str, quiet_end: str) -> bool:
    """Return True when local_time falls inside [quiet_start, quiet_end)."""
    start = parse_hhmm(quiet_start)
    end = parse_hhmm(quiet_end)
    if start == end:
        return False
    if start < end:
        return start <= local_time < end
    return local_time >= start or local_time < end


def is_madrugada(local_time: time) -> bool:
    """Return True during late-night hours (22:00-08:00) where life warnings are blocked."""
    return is_within_quiet_hours(local_time, "22:00", "08:00")


def build_due_reminder_times(
    *,
    kind: str,
    times: Sequence[str],
    interval_minutes: int,
    interval_start: str,
    interval_end: str,
    max_per_day: int,
) -> list[str]:
    """Compute scheduled HH:MM slots for the day capped at REMINDER_MAX_PER_DAY."""
    effective_limit = min(max(max_per_day, 0), REMINDER_MAX_PER_DAY)
    if effective_limit == 0:
        return []

    if kind == "fixed":
        unique_sorted = sorted(set(times))
        return unique_sorted[:effective_limit]

    start_time = parse_hhmm(interval_start)
    end_time = parse_hhmm(interval_end)
    start_minutes = start_time.hour * 60 + start_time.minute
    end_minutes = end_time.hour * 60 + end_time.minute
    if start_minutes >= end_minutes:
        return []

    step = max(interval_minutes, 1)
    slots: list[str] = []
    cursor = start_minutes
    while cursor <= end_minutes and len(slots) < effective_limit:
        slots.append(f"{cursor // 60:02d}:{cursor % 60:02d}")
        cursor += step
    return slots


def should_send_reminder(
    reminder: ReminderConfigLike,
    pet_state: PetState,
    local_now: datetime,
    sent_today_count: int,
    *,
    is_life_warning: bool = False,
) -> bool:
    """Enforce quiet hours, madrugada protection, daily cap, and fainted/paused rules."""
    if not reminder.enabled:
        return False
    if pet_state in {"fainted", "paused"}:
        return False

    local_time = local_now.time()
    if is_within_quiet_hours(local_time, reminder.quiet_start, reminder.quiet_end):
        return False
    if is_life_warning and is_madrugada(local_time):
        return False

    effective_cap = min(reminder.max_per_day, REMINDER_MAX_PER_DAY)
    return sent_today_count < effective_cap


def find_due_slot_start(
    *,
    due_times: Sequence[str],
    local_now: datetime,
    last_sent_local: datetime | None,
    window_minutes: int = 15,
) -> datetime | None:
    """Return the latest scheduled slot within [slot, slot + window) not yet dispatched."""
    local_day = local_now.date()
    now_utc = local_now.astimezone(UTC)
    last_sent_utc = last_sent_local.astimezone(UTC) if last_sent_local is not None else None
    window = timedelta(minutes=window_minutes)
    matched_slot: datetime | None = None

    for hhmm in due_times:
        slot_time = parse_hhmm(hhmm)
        slot_dt = datetime.combine(local_day, slot_time, tzinfo=local_now.tzinfo)
        slot_utc = slot_dt.astimezone(UTC)
        if slot_utc <= now_utc < slot_utc + window and (
            last_sent_utc is None or last_sent_utc < slot_utc
        ):
            matched_slot = slot_dt
    return matched_slot


def build_smart_reminder_times(
    *,
    base_times: Sequence[str],
    max_temp_c: float | None,
    quiet_start: str,
    quiet_end: str,
    max_per_day: int,
    recent_log_at_local: datetime | None = None,
    local_now: datetime | None = None,
    routine_hours: Sequence[int] = (),
) -> list[str]:
    """Adapt schedule for routine hours, hot weather (>= 30C), and recent logs (RF-44/45)."""
    effective_limit = min(max(max_per_day, 0), REMINDER_MAX_PER_DAY)
    if effective_limit == 0:
        return []

    slots = list(dict.fromkeys(sorted(base_times)))

    # Learn up to 2 frequent user routine hours (RF-45) while respecting quiet hours & cap.
    if routine_hours and len(slots) < effective_limit:
        hour_counts: dict[int, int] = {}
        for hour in routine_hours:
            if 0 <= hour <= 23:
                hour_counts[hour] = hour_counts.get(hour, 0) + 1
        top_hours = sorted(hour_counts.items(), key=lambda item: (-item[1], item[0]))
        for hour, _ in top_hours:
            candidate = f"{hour:02d}:00"
            if candidate not in slots and not is_within_quiet_hours(
                parse_hhmm(candidate), quiet_start, quiet_end
            ):
                slots.append(candidate)
                if len(slots) >= effective_limit:
                    break

    if max_temp_c is not None and max_temp_c >= 30.0 and len(slots) < effective_limit:
        for extra in ("13:00", "15:30", "17:30"):
            if extra not in slots and not is_within_quiet_hours(
                parse_hhmm(extra), quiet_start, quiet_end
            ):
                slots.append(extra)
                if len(slots) >= effective_limit:
                    break

    filtered = [
        hhmm
        for hhmm in sorted(slots)
        if not is_within_quiet_hours(parse_hhmm(hhmm), quiet_start, quiet_end)
    ]

    if (
        recent_log_at_local is not None
        and local_now is not None
        and (local_now - recent_log_at_local) < timedelta(minutes=45)
    ):
        current_hhmm = f"{local_now.hour:02d}:{local_now.minute:02d}"
        filtered = [hhmm for hhmm in filtered if hhmm > current_hhmm]

    return filtered[:effective_limit]


def build_reminder_copy(pet_name: str, *, is_life_warning: bool = False) -> tuple[str, str]:
    """Return gentle, guilt-free Portuguese notification copy (RF-43)."""
    safe_name = pet_name.strip() or "Pingo"
    if is_life_warning:
        return (
            "pin.go",
            f"O {safe_name} tá te esperando com carinho. Que tal registrar um copo hoje?",
        )
    return (
        "pin.go",
        f"Hora de um copinho? O {safe_name} topa te acompanhar.",
    )
