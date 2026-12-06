from datetime import UTC, date, datetime
from uuid import uuid4

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import FakeClock
from app.pet.models import Pet
from app.reminders.engine import build_smart_reminder_times
from app.reminders.jobs import dispatch_reminders_for_session
from app.reminders.models import PushToken, Reminder
from app.reminders.providers import (
    FakePushProvider,
    FakeWeatherProvider,
    OpenMeteoWeatherProvider,
)
from app.water.models import WaterLog


async def test_open_meteo_weather_provider_fetches_city_temp_and_caches() -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.host)
        if "geocoding-api.open-meteo.com" in str(request.url):
            return httpx.Response(
                200,
                json={"results": [{"name": "Curitiba", "latitude": -25.43, "longitude": -49.27}]},
            )
        return httpx.Response(
            200,
            json={"daily": {"temperature_2m_max": [32.4]}},
        )

    provider = OpenMeteoWeatherProvider(transport=httpx.MockTransport(handler))
    day = date(2026, 12, 6)

    temp_first = await provider.get_daily_max_temp_c(city="Curitiba", local_day=day)
    temp_cached = await provider.get_daily_max_temp_c(city=" curitiba ", local_day=day)

    assert temp_first == 32.4
    assert temp_cached == 32.4
    assert len(calls) == 2  # Cached on second call


async def test_open_meteo_weather_provider_fails_open_on_error() -> None:
    def failing_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("network down")

    provider = OpenMeteoWeatherProvider(transport=httpx.MockTransport(failing_handler))
    temp = await provider.get_daily_max_temp_c(city="Recife", local_day=date(2026, 12, 6))
    assert temp is None


def test_smart_reminders_learn_routine_add_hot_slot_and_skip_after_recent_log() -> None:
    slots = build_smart_reminder_times(
        base_times=["09:00", "16:00"],
        max_temp_c=33.0,
        quiet_start="22:00",
        quiet_end="08:00",
        max_per_day=5,
        routine_hours=[11, 11, 14],
    )
    assert "11:00" in slots
    assert "13:00" in slots  # Hot day extra slot
    assert len(slots) <= 5

    # Recent log 10 minutes ago suppresses current/past slots
    local_now = datetime(2026, 12, 6, 13, 5, tzinfo=UTC)
    recent_log = datetime(2026, 12, 6, 12, 55, tzinfo=UTC)
    cooled = build_smart_reminder_times(
        base_times=["09:00", "13:00", "16:00"],
        max_temp_c=33.0,
        quiet_start="22:00",
        quiet_end="08:00",
        max_per_day=5,
        recent_log_at_local=recent_log,
        local_now=local_now,
    )
    assert "13:00" not in cooled
    assert "16:00" in cooled


async def test_dispatch_smart_reminder_uses_city_weather_without_coordinates(
    db_session: AsyncSession,
) -> None:
    # 2026-12-06 13:05 America/Sao_Paulo == 16:05 UTC (matches hot-day extra slot 13:00!)
    clock = FakeClock(datetime(2026, 12, 6, 16, 5, tzinfo=UTC))
    user = User(
        auth_provider="email",
        email="hotcity@example.com",
        display_name="Sol",
        timezone="America/Sao_Paulo",
        city="Fortaleza",
    )
    db_session.add(user)
    await db_session.flush()

    pet = Pet(user_id=user.id, name="Pingo", lives=3, created_at=clock.now_utc())
    reminder = Reminder(
        user_id=user.id,
        enabled=True,
        kind="smart",
        times=["09:00", "18:00"],
        quiet_start="22:00",
        quiet_end="08:00",
        max_per_day=4,
    )
    token = PushToken(user_id=user.id, token="ExponentPushToken[hot-1]", platform="android")
    old_log = WaterLog(
        id=str(uuid4()),
        user_id=user.id,
        logged_at=datetime(2026, 12, 6, 12, 0, tzinfo=UTC),  # 09:00 local (>45 min ago)
        volume_ml=250,
        container="cup",
        drink="water",
        source="tap",
    )
    db_session.add_all([pet, reminder, token, old_log])
    await db_session.commit()

    push = FakePushProvider()
    weather = FakeWeatherProvider({"Fortaleza": 34.0})
    stats = await dispatch_reminders_for_session(
        db_session,
        push,
        clock=clock,
        weather_provider=weather,
    )

    assert stats["sent_messages"] == 1
    assert len(push.sent_messages) == 1
    assert push.sent_messages[0].to_token == "ExponentPushToken[hot-1]"
