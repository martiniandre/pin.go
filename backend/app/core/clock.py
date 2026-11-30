from datetime import UTC, datetime, timedelta
from typing import Protocol


class ClockPort(Protocol):
    """Port for reading the current UTC timestamp."""

    def now_utc(self) -> datetime: ...


class SystemClock:
    """Production clock returning real UTC timestamps."""

    def now_utc(self) -> datetime:
        return datetime.now(tz=UTC)


class FakeClock:
    """Deterministic controllable clock for timezone and rollover tests."""

    def __init__(self, current: datetime) -> None:
        if current.tzinfo is None:
            self._current = current.replace(tzinfo=UTC)
        else:
            self._current = current.astimezone(UTC)

    def now_utc(self) -> datetime:
        return self._current

    def set_now(self, value: datetime) -> None:
        if value.tzinfo is None:
            self._current = value.replace(tzinfo=UTC)
        else:
            self._current = value.astimezone(UTC)

    def advance(self, delta: timedelta) -> datetime:
        self._current = self._current + delta
        return self._current


def get_clock() -> ClockPort:
    """FastAPI dependency returning the active clock implementation."""
    return SystemClock()
