from datetime import UTC, datetime
from uuid import uuid4
from zoneinfo import ZoneInfo

from httpx import AsyncClient

from app.reminders.engine import build_smart_reminder_times
from app.weather.providers import FakeWeatherProvider


async def _create_user(
    client: AsyncClient, email: str = "prem@example.com"
) -> tuple[dict[str, str], str]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={
            "email": email,
            "password": "strong-password-123",
            "display_name": "Carla",
            "timezone": "America/Sao_Paulo",
        },
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
    user_id = signup.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}
    assert (
        await client.post(
            "/v1/consents",
            headers=headers,
            json={
                "consents": [
                    {"document": "terms_privacy", "version": "1.0"},
                    {"document": "hydration_data", "version": "1.0"},
                ]
            },
        )
    ).status_code == 200
    return headers, user_id


async def test_premium_gates_checkout_pause_cosmetics_dashboard_city_and_cancel(
    client: AsyncClient,
) -> None:
    headers, user_id = await _create_user(client)

    # Free user: subscription inactive, Premium features blocked with PREMIUM_REQUIRED (403)
    sub0 = await client.get("/v1/subscription", headers=headers)
    assert sub0.status_code == 200
    assert sub0.json()["is_premium"] is False

    assert (
        await client.post("/v1/pet/pause", headers=headers, json={"days": 3})
    ).status_code == 403
    assert (
        await client.patch("/v1/pet/cosmetics", headers=headers, json={"scene": "beach"})
    ).status_code == 403
    assert (await client.get("/v1/dashboard", headers=headers)).status_code == 403

    # Checkout annual Premium
    checkout = await client.post(
        "/v1/subscription/checkout",
        headers=headers,
        json={"plan": "annual", "provider": "apple"},
    )
    assert checkout.status_code == 200
    assert checkout.json()["is_premium"] is True
    assert checkout.json()["plan"] == "annual"

    # Log 1 glass to earn points before pausing/canceling
    log_resp = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": "2026-11-30T11:30:00-03:00",
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert log_resp.status_code == 201
    points_before_cancel = log_resp.json()["pet"]["points"]
    assert points_before_cancel >= 10

    # Smart reminders allowed for Premium (RF-44)
    smart = await client.put(
        "/v1/reminders",
        headers=headers,
        json={
            "enabled": True,
            "kind": "smart",
            "times": ["09:00", "14:00", "19:00"],
            "interval_minutes": 120,
            "interval_start": "09:00",
            "interval_end": "20:00",
            "quiet_start": "22:00",
            "quiet_end": "08:00",
            "max_per_day": 6,
        },
    )
    assert smart.status_code == 200
    assert smart.json()["kind"] == "smart"

    # City only (no coordinates - RF-47, RNF-11)
    city_resp = await client.put("/v1/me/city", headers=headers, json={"city": "Curitiba"})
    assert city_resp.status_code == 200
    assert city_resp.json()["city"] == "Curitiba"

    # Pause pet (RF-15) -> state becomes "paused"
    paused = await client.post("/v1/pet/pause", headers=headers, json={"days": 3})
    assert paused.status_code == 200
    assert paused.json()["state"] == "paused"
    assert paused.json()["pause_until"] is not None

    unpaused = await client.delete("/v1/pet/pause", headers=headers)
    assert unpaused.status_code == 200
    assert unpaused.json()["pause_until"] is None

    # Cosmetics (RF-16 - purely aesthetic)
    cos = await client.patch(
        "/v1/pet/cosmetics",
        headers=headers,
        json={"scene": "beach", "accessory": "sunglasses"},
    )
    assert cos.status_code == 200
    assert cos.json()["scene"] == "beach"
    assert cos.json()["accessory"] == "sunglasses"

    # 30-day history & Consistency dashboard unlocked (RF-51..53)
    hist30 = await client.get("/v1/history?days=30", headers=headers)
    assert hist30.status_code == 200
    assert len(hist30.json()["items"]) == 30

    dash = await client.get("/v1/dashboard?month=2026-11", headers=headers)
    assert dash.status_code == 200
    dash_body = dash.json()
    assert dash_body["month"] == "2026-11"
    assert dash_body["logged_days_in_month"] == 1
    assert dash_body["has_enough_data"] is False

    # Cancel subscription: preserves pet, points, history; reverts smart reminders to fixed (RF-82)!
    canceled = await client.post("/v1/subscription/cancel", headers=headers)
    assert canceled.status_code == 200
    assert canceled.json()["is_premium"] is False

    pet_after = await client.get("/v1/pet", headers=headers)
    assert pet_after.status_code == 200
    assert pet_after.json()["points"] == points_before_cancel

    rem_after = await client.get("/v1/reminders", headers=headers)
    assert rem_after.status_code == 200
    assert rem_after.json()["kind"] == "fixed"

    # Restore subscription (RF-81) + idempotent webhook (RNF-24)
    restored = await client.post(
        "/v1/subscription/restore",
        headers=headers,
        json={"provider": "apple", "receipt_token": "valid-annual-receipt"},
    )
    assert restored.status_code == 200
    assert restored.json()["is_premium"] is True

    wh1 = await client.post(
        "/v1/webhooks/stripe",
        json={
            "event_id": "evt_123",
            "event_type": "subscription.canceled",
            "user_id": user_id,
        },
    )
    assert wh1.status_code == 200
    assert wh1.json() == {"processed": True, "duplicate": False}

    wh2 = await client.post(
        "/v1/webhooks/stripe",
        json={
            "event_id": "evt_123",
            "event_type": "subscription.canceled",
            "user_id": user_id,
        },
    )
    assert wh2.status_code == 200
    assert wh2.json() == {"processed": True, "duplicate": True}


async def test_smart_reminders_weather_and_recent_log_avoidance() -> None:
    weather = FakeWeatherProvider({"Rio de Janeiro": 35.0, "Curitiba": 18.0})
    hot_temp = await weather.get_city_max_temp_c("Rio de Janeiro")
    cool_temp = await weather.get_city_max_temp_c("Curitiba")

    hot_slots = build_smart_reminder_times(
        base_times=["09:00", "12:00", "18:00"],
        max_temp_c=hot_temp,
        quiet_start="22:00",
        quiet_end="08:00",
        max_per_day=6,
    )
    cool_slots = build_smart_reminder_times(
        base_times=["09:00", "12:00", "18:00"],
        max_temp_c=cool_temp,
        quiet_start="22:00",
        quiet_end="08:00",
        max_per_day=6,
    )
    assert len(hot_slots) > len(cool_slots)
    assert len(hot_slots) <= 6

    tz = ZoneInfo("America/Sao_Paulo")
    now_local = datetime(2026, 11, 30, 12, 10, tzinfo=tz)
    recent_log = datetime(2026, 11, 30, 12, 0, tzinfo=tz)
    suppressed = build_smart_reminder_times(
        base_times=["09:00", "12:00", "15:00"],
        max_temp_c=24.0,
        quiet_start="22:00",
        quiet_end="08:00",
        max_per_day=6,
        recent_log_at_local=recent_log,
        local_now=now_local,
    )
    assert "12:00" not in suppressed
    assert "15:00" in suppressed
    assert datetime(2026, 11, 30, 15, 0, tzinfo=UTC).tzinfo is UTC
