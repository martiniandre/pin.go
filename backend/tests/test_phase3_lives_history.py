from datetime import UTC, date, datetime, timedelta
from uuid import UUID, uuid4

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.clock import FakeClock
from app.core.errors import ErrorCode
from app.core.worker import WorkerSettings
from app.pet.jobs import run_day_rollover_for_session, run_day_rollover_job
from app.pet.models import Pet
from app.water.schemas import HistoryResponse


async def _create_consented_user(
    client: AsyncClient,
    *,
    email: str,
    timezone: str = "America/Sao_Paulo",
) -> tuple[dict[str, str], UUID]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": email, "password": "password-1234", "timezone": timezone},
    )
    assert signup.status_code == 201
    data = signup.json()
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    user_id = UUID(data["user"]["id"])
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
    return headers, user_id


async def test_history_seven_days_empty_logged_life_lost_today_logs_and_premium_gate(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    day1 = datetime(2026, 11, 24, 15, 0, tzinfo=UTC)
    fake_clock.set_now(day1)
    headers, _ = await _create_consented_user(client, email="history@example.com")

    # Empty day 1 history: exact 7 items chronologically, all empty
    empty_resp = await client.get("/v1/history", headers=headers)
    assert empty_resp.status_code == 200
    empty_parsed = HistoryResponse.model_validate(empty_resp.json())
    assert empty_parsed.days == 7
    assert empty_parsed.logged_days_count == 0
    assert len(empty_parsed.items) == 7
    assert empty_parsed.today_logs == []
    assert [item.date for item in empty_parsed.items] == [
        date(2026, 11, 18) + timedelta(days=i) for i in range(7)
    ]
    assert empty_parsed.items[-1].is_today is True
    assert all(not item.has_log and not item.life_lost for item in empty_parsed.items)

    # Log on Nov 24 (day1) and Nov 25, skip Nov 26 (missed!), log multiple on Nov 30 (day7)
    await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": day1.isoformat(), "volume_ml": 2000},
    )
    day2 = day1 + timedelta(days=1)
    fake_clock.set_now(day2)
    await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": day2.isoformat(), "volume_ml": 500},
    )

    # Change goal to 1500 starting Nov 27
    day4 = day1 + timedelta(days=3)
    fake_clock.set_now(day4)
    await client.put("/v1/goal", headers=headers, json={"goal_ml": 1500})

    # Advance to Nov 30 at 23:59 in Sao Paulo (2026-12-01 02:59 UTC)
    day7_2359 = datetime(2026, 12, 1, 2, 59, tzinfo=UTC)
    fake_clock.set_now(day7_2359)

    older_today_id = str(uuid4())
    newer_today_id = str(uuid4())
    await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": older_today_id,
            "logged_at": (day7_2359 - timedelta(hours=2)).isoformat(),
            "volume_ml": 300,
        },
    )
    await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": newer_today_id,
            "logged_at": day7_2359.isoformat(),
            "volume_ml": 1200,
        },
    )

    hist_resp = await client.get("/v1/history?days=7", headers=headers)
    assert hist_resp.status_code == 200
    hist = hist_resp.json()
    assert hist["days"] == 7
    assert hist["goal_ml"] == 1500
    assert hist["logged_days_count"] == 3
    assert len(hist["items"]) == 7

    by_date = {item["date"]: item for item in hist["items"]}
    assert by_date["2026-11-24"]["has_log"] is True
    assert by_date["2026-11-24"]["goal_ml"] == 2000
    assert by_date["2026-11-24"]["goal_met"] is True
    assert by_date["2026-11-24"]["life_lost"] is False

    assert by_date["2026-11-25"]["has_log"] is True
    assert by_date["2026-11-25"]["goal_met"] is False

    # Nov 26 missed while pet still had lives -> life_lost=True
    assert by_date["2026-11-26"]["has_log"] is False
    assert by_date["2026-11-26"]["life_lost"] is True

    assert by_date["2026-11-30"]["is_today"] is True
    assert by_date["2026-11-30"]["total_ml"] == 1500
    assert by_date["2026-11-30"]["logs_count"] == 2
    assert by_date["2026-11-30"]["goal_met"] is True

    # today_logs ordered newest -> oldest
    assert [item["id"] for item in hist["today_logs"]] == [newer_today_id, older_today_id]

    # Boundary check at 00:01 in Sao Paulo (2026-12-01 03:01 UTC): today shifts to Dec 1
    fake_clock.set_now(datetime(2026, 12, 1, 3, 1, tzinfo=UTC))
    after_midnight = (await client.get("/v1/history?days=7", headers=headers)).json()
    assert after_midnight["items"][-1]["date"] == "2026-12-01"
    assert after_midnight["items"][-1]["is_today"] is True
    assert after_midnight["today_logs"] == []

    # Premium gating for >7 days
    premium_resp = await client.get("/v1/history?days=30", headers=headers)
    assert premium_resp.status_code == 403
    assert premium_resp.json()["code"] == ErrorCode.PREMIUM_REQUIRED.value

    eight_days = await client.get("/v1/history?days=8", headers=headers)
    assert eight_days.status_code == 403
    assert eight_days.json()["code"] == ErrorCode.PREMIUM_REQUIRED.value


async def test_pet_events_ack_clears_selected_pending_events(
    client: AsyncClient,
    db_session: AsyncSession,
    fake_clock: FakeClock,
) -> None:
    day1 = datetime(2026, 11, 10, 15, 0, tzinfo=UTC)
    fake_clock.set_now(day1)
    headers, user_id = await _create_consented_user(client, email="ack@example.com")

    await client.get("/v1/pet", headers=headers)
    pet = (await db_session.execute(select(Pet).where(Pet.user_id == user_id))).scalar_one()
    pet.pending_events = ["life_lost", "celebrate"]
    await db_session.commit()

    ack_one = await client.post(
        "/v1/pet/events/ack",
        headers=headers,
        json={"events": ["life_lost"]},
    )
    assert ack_one.status_code == 200
    assert ack_one.json()["pending_events"] == ["celebrate"]

    # Persisted across subsequent GET /v1/pet
    fetched = await client.get("/v1/pet", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["pending_events"] == ["celebrate"]

    ack_remaining = await client.post(
        "/v1/pet/events/ack",
        headers=headers,
        json={"events": ["celebrate"]},
    )
    assert ack_remaining.status_code == 200
    assert ack_remaining.json()["pending_events"] == []


async def test_day_rollover_job_multi_timezone_idempotent_paused_and_deleted(
    client: AsyncClient,
    db_session: AsyncSession,
    fake_clock: FakeClock,
) -> None:
    # Verify WorkerSettings registers the cron job
    assert run_day_rollover_job in WorkerSettings.functions
    assert any(job.coroutine is run_day_rollover_job for job in WorkerSettings.cron_jobs)

    # Provision at 2026-11-30 14:00 UTC:
    # - Sao Paulo (UTC-3): 2026-11-30 11:00 (Nov 30)
    # - Tokyo (UTC+9): 2026-11-30 23:00 (Nov 30)
    t0 = datetime(2026, 11, 30, 14, 0, tzinfo=UTC)
    fake_clock.set_now(t0)

    sp_headers, sp_id = await _create_consented_user(
        client, email="sp@example.com", timezone="America/Sao_Paulo"
    )
    tokyo_headers, tokyo_id = await _create_consented_user(
        client, email="tokyo@example.com", timezone="Asia/Tokyo"
    )
    paused_headers, paused_id = await _create_consented_user(
        client, email="paused@example.com", timezone="Asia/Tokyo"
    )
    deleted_headers, deleted_id = await _create_consented_user(
        client, email="deleted@example.com", timezone="Asia/Tokyo"
    )

    # Create pets for all four users on Nov 30
    for hdrs in (sp_headers, tokyo_headers, paused_headers, deleted_headers):
        resp = await client.get("/v1/pet", headers=hdrs)
        assert resp.status_code == 200

    # Configure paused user (pause_until = 2026-12-05) and delete deleted_user
    paused_pet = (
        await db_session.execute(select(Pet).where(Pet.user_id == paused_id))
    ).scalar_one()
    paused_pet.pause_until = date(2026, 12, 5)
    await db_session.commit()

    del_resp = await client.delete("/v1/me", headers=deleted_headers)
    assert del_resp.status_code == 200

    # Advance to 2026-11-30 16:00 UTC:
    # - Tokyo is now 2026-12-01 01:00 (Nov 30 ended!)
    # - Sao Paulo is still 2026-11-30 13:00 (Nov 30 NOT ended!)
    fake_clock.set_now(datetime(2026, 11, 30, 16, 0, tzinfo=UTC))
    stats_1 = await run_day_rollover_for_session(db_session, fake_clock)
    assert stats_1 == {"processed_pets": 3, "lives_lost_count": 1, "fainted_count": 0}

    # Re-running immediately is 100% idempotent (0 extra lives lost)
    stats_1_repeat = await run_day_rollover_for_session(db_session, fake_clock)
    assert stats_1_repeat == {"processed_pets": 3, "lives_lost_count": 0, "fainted_count": 0}

    db_session.expire_all()
    sp_pet = (await db_session.execute(select(Pet).where(Pet.user_id == sp_id))).scalar_one()
    tokyo_pet = (await db_session.execute(select(Pet).where(Pet.user_id == tokyo_id))).scalar_one()
    paused_pet_after = (
        await db_session.execute(select(Pet).where(Pet.user_id == paused_id))
    ).scalar_one()
    deleted_pet_after = (
        await db_session.execute(select(Pet).where(Pet.user_id == deleted_id))
    ).scalar_one()

    assert sp_pet.lives == 2
    assert sp_pet.pending_events == []
    assert tokyo_pet.lives == 1
    assert tokyo_pet.life_loss_days == ["2026-11-30"]
    assert tokyo_pet.pending_events == ["life_lost"]
    assert paused_pet_after.lives == 2
    assert paused_pet_after.pending_events == []
    assert deleted_pet_after.lives == 2

    # Advance to 2026-12-01 16:00 UTC:
    # - Tokyo is 2026-12-02 01:00 -> loses 2nd life (1 -> 0, fainted!)
    # - Sao Paulo is 2026-12-01 13:00 -> loses 1st life (2 -> 1)
    fake_clock.set_now(datetime(2026, 12, 1, 16, 0, tzinfo=UTC))
    stats_2 = await run_day_rollover_for_session(db_session, fake_clock)
    assert stats_2 == {"processed_pets": 3, "lives_lost_count": 2, "fainted_count": 1}

    # Verify deleted user remains untouched
    deleted_user = (
        await db_session.execute(select(User).where(User.id == deleted_id))
    ).scalar_one()
    assert deleted_user.deleted_at is not None

    db_session.expire_all()
    tokyo_pet_2 = (
        await db_session.execute(select(Pet).where(Pet.user_id == tokyo_id))
    ).scalar_one()
    sp_pet_2 = (await db_session.execute(select(Pet).where(Pet.user_id == sp_id))).scalar_one()
    assert tokyo_pet_2.lives == 0
    assert tokyo_pet_2.pending_events == ["life_lost"]
    assert sp_pet_2.lives == 1
    assert sp_pet_2.life_loss_days == ["2026-11-30"]
