import asyncio
from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.auth.providers import FakeEmailSender, FakeOAuthVerifier, InMemoryRateLimiter
from app.auth.repository import AuthRepository
from app.auth.schemas import PasswordResetConfirmRequest
from app.auth.service import AuthService
from app.core.clock import FakeClock
from app.core.errors import AppError, ErrorCode
from app.core.security import generate_opaque_token, hash_token
from app.pet.models import PointsEvent
from app.pet.repository import PetRepository
from app.pet.service import PetService
from app.reminders.jobs import dispatch_reminders_for_session
from app.reminders.models import PushToken, Reminder
from app.reminders.ports import PushMessage, PushProviderPort, WeatherProviderPort
from app.reminders.providers.weather import OpenMeteoWeatherProvider
from app.subscription.providers import FakePaymentProvider
from app.subscription.schemas import WebhookPayload
from app.subscription.service import SubscriptionService
from app.water.repository import WaterRepository


async def _signup_and_auth_headers(client: AsyncClient, email: str) -> dict[str, str]:
    resp = await client.post(
        "/v1/auth/email/signup",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": "Tester",
            "timezone": "America/Sao_Paulo",
        },
    )
    assert resp.status_code == 201
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_points_event_duplicate_insert_is_idempotent(db_session: AsyncSession) -> None:
    now = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)
    user = User(
        auth_provider="email",
        email="idem-points@example.com",
        display_name="Idem",
        email_verified=True,
        timezone="America/Sao_Paulo",
    )
    db_session.add(user)
    await db_session.flush()

    pet_service = PetService(db_session)
    pet, _ = await pet_service.get_or_provision_pet(user, date(2026, 11, 30), now)
    pet_repo = PetRepository(db_session)

    first = await pet_repo.add_points_event(
        pet_id=pet.id,
        points=10,
        reason="daily_log",
        event_day=date(2026, 11, 30),
        created_at=now,
    )
    second = await pet_repo.add_points_event(
        pet_id=pet.id,
        points=10,
        reason="daily_log",
        event_day=date(2026, 11, 30),
        created_at=now,
    )
    await db_session.commit()

    assert first is not None
    assert second is None
    rows = (
        await db_session.execute(select(PointsEvent).where(PointsEvent.pet_id == pet.id))
    ).scalars().all()
    assert len(rows) == 1


@pytest.mark.asyncio
async def test_duplicate_and_repeated_water_logs_never_double_award_daily_points(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    headers = await _signup_and_auth_headers(client, "concurrent-logs@example.com")
    logged_at = fake_clock.now_utc().isoformat()

    # 1. Same UUID sent twice -> 1st creates with 10 pts, 2nd returns duplicate=True with 0 pts
    shared_id = str(uuid4())
    payload = {
        "id": shared_id,
        "logged_at": logged_at,
        "volume_ml": 250,
        "container": "cup",
        "drink": "water",
        "source": "tap",
    }
    resp_a = await client.post("/v1/water-logs", json=payload, headers=headers)
    resp_b = await client.post("/v1/water-logs", json=payload, headers=headers)
    assert resp_a.status_code == 201
    assert resp_b.status_code == 200
    assert resp_a.json()["duplicate"] is False
    assert resp_a.json()["points_awarded"] == 10
    assert resp_b.json()["duplicate"] is True
    assert resp_b.json()["points_awarded"] == 0
    assert resp_b.json()["pet"]["points"] == 10

    # 2. Second distinct UUID on same day -> daily_log points stay at 10 (never 20)
    resp_c = await client.post(
        "/v1/water-logs",
        json={**payload, "id": str(uuid4())},
        headers=headers,
    )
    assert resp_c.status_code == 201
    assert resp_c.json()["points_awarded"] == 0
    assert resp_c.json()["pet"]["points"] == 10
    assert resp_c.json()["pet"]["today"]["total_ml"] == 500


@pytest.mark.asyncio
async def test_ensure_default_presets_is_idempotent(db_session: AsyncSession) -> None:
    user = User(
        auth_provider="email",
        email="presets-idem@example.com",
        display_name="Presets",
        email_verified=True,
        timezone="America/Sao_Paulo",
    )
    db_session.add(user)
    await db_session.flush()

    repo = WaterRepository(db_session)
    first_presets, first_created = await repo.ensure_default_presets(user.id)
    second_presets, second_created = await repo.ensure_default_presets(user.id)
    await db_session.commit()

    assert first_created is True
    assert second_created is False
    assert len(first_presets) == 2
    assert [p.kind for p in first_presets] == [p.kind for p in second_presets]


@pytest.mark.asyncio
async def test_password_reset_token_atomic_single_use(db_session: AsyncSession) -> None:
    now = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)
    user = User(
        auth_provider="email",
        email="reset-atomic@example.com",
        display_name="Atomic",
        email_verified=True,
        timezone="America/Sao_Paulo",
    )
    db_session.add(user)
    await db_session.flush()

    auth_repo = AuthRepository(db_session)
    raw_token = generate_opaque_token(24)
    record = await auth_repo.create_password_reset_token(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=now + timedelta(minutes=30),
        created_at=now,
    )
    await db_session.commit()

    # Direct atomic check: first consume succeeds, second returns False
    assert await auth_repo.consume_password_reset_token_if_unused(
        token_id=record.id,
        used_at=now,
    )
    assert not await auth_repo.consume_password_reset_token_if_unused(
        token_id=record.id,
        used_at=now,
    )

    # Confirming with an already-consumed token via AuthService fails with INVALID_RESET_TOKEN
    service = AuthService(
        session=db_session,
        oauth_verifier=FakeOAuthVerifier(),
        email_sender=FakeEmailSender(),
        rate_limiter=InMemoryRateLimiter(max_attempts=10, window_seconds=60),
    )
    with pytest.raises(AppError) as exc_info:
        await service.confirm_password_reset(
            PasswordResetConfirmRequest(token=raw_token, new_password="NewPassword123!")
        )
    assert exc_info.value.code == ErrorCode.INVALID_RESET_TOKEN


@pytest.mark.asyncio
async def test_webhook_duplicate_event_is_idempotent(db_session: AsyncSession) -> None:
    now = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)
    user = User(
        auth_provider="email",
        email="webhook-idem@example.com",
        display_name="Hook",
        email_verified=True,
        timezone="America/Sao_Paulo",
    )
    db_session.add(user)
    await db_session.commit()

    service = SubscriptionService(db_session, FakePaymentProvider())
    payload = WebhookPayload(
        event_id="evt_concurrent_123",
        event_type="subscription.activated",
        user_id=str(user.id),
        plan="monthly",
    )

    first = await service.process_webhook("stripe", payload, now)
    second = await service.process_webhook("stripe", payload, now)

    assert first.processed is True
    assert first.duplicate is False
    assert second.processed is True
    assert second.duplicate is True


@pytest.mark.asyncio
async def test_reminders_prefetch_weather_in_parallel_and_commit_before_push(
    db_session: AsyncSession,
) -> None:
    now = datetime(2026, 11, 30, 12, 5, tzinfo=UTC)  # 09:05 in America/Sao_Paulo
    clock = FakeClock(now)

    users: list[User] = []
    cities = ["Sao Paulo", "Rio de Janeiro", "Sao Paulo"]
    for idx, city in enumerate(cities):
        user = User(
            auth_provider="email",
            email=f"smart-par-{idx}@example.com",
            display_name=f"User {idx}",
            email_verified=True,
            timezone="America/Sao_Paulo",
            city=city,
        )
        db_session.add(user)
        users.append(user)
    await db_session.flush()

    for idx, user in enumerate(users):
        db_session.add(
            Reminder(
                user_id=user.id,
                enabled=True,
                kind="smart",
                times=["09:00", "13:00", "17:00"],
                quiet_start="22:00",
                quiet_end="07:00",
                max_per_day=6,
            )
        )
        db_session.add(
            PushToken(
                user_id=user.id,
                token=f"ExponentPushToken[token-{idx}]",
                platform="android",
            )
        )
    await db_session.commit()

    class TrackingWeatherProvider(WeatherProviderPort):
        def __init__(self) -> None:
            self.calls: list[str] = []
            self.active = 0
            self.max_concurrent = 0

        async def get_daily_max_temp_c(self, *, city: str, local_day: date) -> float | None:
            _ = local_day
            self.calls.append(city)
            self.active += 1
            self.max_concurrent = max(self.max_concurrent, self.active)
            await asyncio.sleep(0.03)
            self.active -= 1
            return 32.0

    class OrderCheckingPushProvider(PushProviderPort):
        def __init__(self) -> None:
            self.sent: list[PushMessage] = []
            self.saw_committed_state = False

        async def send_batch(self, messages: list[PushMessage]) -> None:
            # Reminder state must already be committed before push delivery starts.
            assert not db_session.dirty
            self.saw_committed_state = True
            self.sent.extend(messages)

    weather = TrackingWeatherProvider()
    push = OrderCheckingPushProvider()

    stats = await dispatch_reminders_for_session(
        db_session,
        push,
        clock=clock,
        weather_provider=weather,
    )

    # Deduplicated 3 users across 2 unique cities and fetched them concurrently
    assert len(weather.calls) == 2
    assert weather.max_concurrent == 2
    assert stats["sent_messages"] == 3
    assert push.saw_committed_state is True


@pytest.mark.asyncio
async def test_open_meteo_provider_coalesces_concurrent_in_flight_requests() -> None:
    geocode_calls = 0
    forecast_calls = 0

    async def _handler(request: httpx.Request) -> httpx.Response:
        nonlocal geocode_calls, forecast_calls
        await asyncio.sleep(0.02)
        url_str = str(request.url)
        if "geocoding-api" in url_str:
            geocode_calls += 1
            return httpx.Response(
                200,
                json={"results": [{"latitude": -23.55, "longitude": -46.63}]},
            )
        forecast_calls += 1
        return httpx.Response(
            200,
            json={"daily": {"temperature_2m_max": [31.5]}},
        )

    provider = OpenMeteoWeatherProvider(transport=httpx.MockTransport(_handler))
    day = date(2026, 11, 30)

    results: list[Any] = list(
        await asyncio.gather(
            provider.get_daily_max_temp_c(city="Sao Paulo", local_day=day),
            provider.get_daily_max_temp_c(city="  sao paulo ", local_day=day),
            provider.get_daily_max_temp_c(city="SAO PAULO", local_day=day),
        )
    )

    assert results == [31.5, 31.5, 31.5]
    assert geocode_calls == 1
    assert forecast_calls == 1
