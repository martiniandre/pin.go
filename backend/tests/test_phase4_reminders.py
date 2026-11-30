from datetime import UTC, date, datetime, time
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import FakeClock
from app.pet.models import Pet
from app.reminders.engine import (
    build_due_reminder_times,
    build_reminder_copy,
    is_madrugada,
    is_within_quiet_hours,
    should_send_reminder,
)
from app.reminders.jobs import dispatch_reminders_for_session
from app.reminders.models import Reminder
from app.reminders.providers import FakePushProvider


async def _create_consented_user(
    client: AsyncClient,
    *,
    email: str = "reminders@example.com",
    timezone: str = "America/Sao_Paulo",
) -> tuple[str, str]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={
            "email": email,
            "password": "strong-password-123",
            "display_name": "Ana",
            "timezone": timezone,
        },
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
    user_id = signup.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}
    consent = await client.post(
        "/v1/consents",
        headers=headers,
        json={
            "consents": [
                {"document": "terms_privacy", "version": "1.0"},
                {"document": "hydration_data", "version": "1.0"},
            ]
        },
    )
    assert consent.status_code == 200
    return token, user_id


def test_reminder_engine_quiet_hours_cap_fainted_and_guilt_free_copy() -> None:
    assert is_within_quiet_hours(time(23, 30), "22:00", "08:00") is True
    assert is_within_quiet_hours(time(3, 15), "22:00", "08:00") is True
    assert is_within_quiet_hours(time(8, 0), "22:00", "08:00") is False
    assert is_within_quiet_hours(time(14, 0), "22:00", "08:00") is False
    assert is_madrugada(time(2, 0)) is True
    assert is_madrugada(time(10, 0)) is False

    interval_slots = build_due_reminder_times(
        kind="interval",
        times=[],
        interval_minutes=90,
        interval_start="08:00",
        interval_end="22:00",
        max_per_day=6,
    )
    assert len(interval_slots) == 6
    assert interval_slots[0] == "08:00"

    cfg = SimpleNamespace(enabled=True, quiet_start="22:00", quiet_end="08:00", max_per_day=6)
    tz = ZoneInfo("America/Sao_Paulo")
    daytime = datetime(2026, 11, 30, 14, 0, tzinfo=tz)
    nighttime = datetime(2026, 11, 30, 23, 0, tzinfo=tz)

    assert should_send_reminder(cfg, "happy", daytime, sent_today_count=0) is True
    assert should_send_reminder(cfg, "happy", nighttime, sent_today_count=0) is False
    assert should_send_reminder(cfg, "fainted", daytime, sent_today_count=0) is False
    assert should_send_reminder(cfg, "paused", daytime, sent_today_count=0) is False
    assert should_send_reminder(cfg, "happy", daytime, sent_today_count=6) is False

    # Even if user sets quiet hours outside madrugada, life warnings never fire during madrugada.
    day_quiet_cfg = SimpleNamespace(
        enabled=True, quiet_start="13:00", quiet_end="14:00", max_per_day=6
    )
    madrugada_dt = datetime(2026, 11, 30, 3, 0, tzinfo=tz)
    assert (
        should_send_reminder(
            day_quiet_cfg, "tired", madrugada_dt, sent_today_count=0, is_life_warning=True
        )
        is False
    )

    for warning in (False, True):
        title, body = build_reminder_copy("Pingo", is_life_warning=warning)
        assert title == "pin.go"
        lower = body.lower()
        for forbidden in ("peso", "corpo", "aparência", "alimentar", "culpa", "gord"):
            assert forbidden not in lower


async def test_reminders_crud_push_tokens_profile_timezone_and_export(
    client: AsyncClient,
) -> None:
    token, _ = await _create_consented_user(client)
    headers = {"Authorization": f"Bearer {token}"}

    # Default lazy provision
    resp = await client.get("/v1/reminders", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["enabled"] is True
    assert data["kind"] == "fixed"
    assert data["max_per_day"] == 6
    assert data["max_allowed_per_day"] == 6
    assert len(data["times"]) == 5

    # Reject smart reminders for free plan (RF-44)
    smart = await client.put(
        "/v1/reminders",
        headers=headers,
        json={
            "enabled": True,
            "kind": "smart",
            "times": ["09:00"],
            "interval_minutes": 120,
            "interval_start": "09:00",
            "interval_end": "20:00",
            "quiet_start": "22:00",
            "quiet_end": "08:00",
            "max_per_day": 5,
        },
    )
    assert smart.status_code == 403
    assert smart.json()["code"] == "PREMIUM_REQUIRED"

    # Reject > 6 per day or > 6 times (RF-42)
    too_many = await client.put(
        "/v1/reminders",
        headers=headers,
        json={
            "enabled": True,
            "kind": "fixed",
            "times": ["09:00", "11:00"],
            "interval_minutes": 120,
            "interval_start": "09:00",
            "interval_end": "20:00",
            "quiet_start": "22:00",
            "quiet_end": "08:00",
            "max_per_day": 7,
        },
    )
    assert too_many.status_code == 422
    assert too_many.json()["code"] == "REMINDER_LIMIT_EXCEEDED"

    # Update to interval mode
    updated = await client.put(
        "/v1/reminders",
        headers=headers,
        json={
            "enabled": True,
            "kind": "interval",
            "times": ["09:00", "12:00", "15:00", "18:00"],
            "interval_minutes": 180,
            "interval_start": "09:00",
            "interval_end": "20:00",
            "quiet_start": "21:30",
            "quiet_end": "07:30",
            "max_per_day": 4,
        },
    )
    assert updated.status_code == 200
    assert updated.json()["kind"] == "interval"
    assert updated.json()["quiet_start"] == "21:30"
    assert updated.json()["max_per_day"] == 4

    # Push token register idempotent + delete
    pt1 = await client.post(
        "/v1/push-tokens",
        headers=headers,
        json={"token": "ExponentPushToken[abc123]", "platform": "ios"},
    )
    assert pt1.status_code == 200
    pt2 = await client.post(
        "/v1/push-tokens",
        headers=headers,
        json={"token": "ExponentPushToken[abc123]", "platform": "android"},
    )
    assert pt2.status_code == 200
    assert pt2.json()["platform"] == "android"

    del_pt = await client.delete("/v1/push-tokens/ExponentPushToken[abc123]", headers=headers)
    assert del_pt.status_code == 200
    assert del_pt.json() == {"deleted": True}

    # PATCH /v1/me updates timezone and display_name
    me_patch = await client.patch(
        "/v1/me",
        headers=headers,
        json={"timezone": "America/Manaus", "display_name": "Ana Clara"},
    )
    assert me_patch.status_code == 200
    assert me_patch.json()["timezone"] == "America/Manaus"
    assert me_patch.json()["display_name"] == "Ana Clara"

    # Export includes reminders without leaking push_tokens
    exported = await client.get("/v1/me/export", headers=headers)
    assert exported.status_code == 200
    exp_data = exported.json()
    assert len(exp_data["reminders"]) == 1
    assert exp_data["reminders"][0]["kind"] == "interval"
    assert exp_data["reminders"][0]["quiet_start"] == "21:30"
    assert "push_tokens" not in exp_data


async def test_dispatch_reminders_job_enforces_quiet_cap_and_fainted(
    client: AsyncClient,
    db_session: AsyncSession,
    fake_clock: FakeClock,
) -> None:
    # 09:05 America/Sao_Paulo = 12:05 UTC
    fake_clock.set_now(datetime(2026, 11, 30, 12, 5, tzinfo=UTC))
    token, _ = await _create_consented_user(client, email="job-rem@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Provision pet, reminder, and push token
    assert (await client.get("/v1/pet", headers=headers)).status_code == 200
    assert (await client.get("/v1/reminders", headers=headers)).status_code == 200
    assert (
        await client.post(
            "/v1/push-tokens",
            headers=headers,
            json={"token": "ExponentPushToken[job-test-1]", "platform": "ios"},
        )
    ).status_code == 200

    push = FakePushProvider()

    # First run at 09:05 local matches slot 09:00 -> sends 1 message
    stats1 = await dispatch_reminders_for_session(db_session, push, clock=fake_clock)
    assert stats1["sent_messages"] == 1
    assert len(push.sent_messages) == 1
    assert push.sent_messages[0].to_token == "ExponentPushToken[job-test-1]"

    # Re-running in the same 15-min window (09:10) is idempotent -> 0 new messages
    fake_clock.set_now(datetime(2026, 11, 30, 12, 10, tzinfo=UTC))
    stats2 = await dispatch_reminders_for_session(db_session, push, clock=fake_clock)
    assert stats2["sent_messages"] == 0

    # Quiet hours (22:05 local = 01:05 UTC next day) with a 22:00 slot -> blocked!
    rem = (await db_session.execute(select(Reminder))).scalar_one()
    rem.times = ["09:00", "22:00"]
    await db_session.commit()
    fake_clock.set_now(datetime(2026, 12, 1, 1, 5, tzinfo=UTC))
    stats3 = await dispatch_reminders_for_session(db_session, push, clock=fake_clock)
    assert stats3["sent_messages"] == 0

    # Fainted pet (lives == 0) at 09:05 local -> blocked (RF-42)!
    pet = (await db_session.execute(select(Pet))).scalar_one()
    pet.lives = 0
    rem.sent_today_count = 0
    rem.sent_today_date = date(2026, 12, 1)
    rem.last_sent_at = None
    await db_session.commit()
    fake_clock.set_now(datetime(2026, 12, 1, 12, 5, tzinfo=UTC))
    stats4 = await dispatch_reminders_for_session(db_session, push, clock=fake_clock)
    assert stats4["sent_messages"] == 0
