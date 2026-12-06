from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

from httpx import AsyncClient

from app.core.clock import FakeClock
from app.pet.engine import (
    build_today_summary,
    compute_days_to_next_life,
    compute_pet_state,
    compute_streak,
    evaluate_rollover_days,
    local_day_bounds_utc,
    local_day_for,
)


async def _create_consented_user(
    client: AsyncClient,
    *,
    email: str,
    timezone: str = "America/Sao_Paulo",
) -> dict[str, str]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": email, "password": "password-1234", "timezone": timezone},
    )
    assert signup.status_code == 201
    headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}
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
    return headers


def test_pure_pet_state_streak_days_and_rollover_rules() -> None:
    today = date(2026, 11, 30)
    created = date(2026, 11, 30)

    assert compute_pet_state(None, None, 2, today, created) == "happy"
    assert compute_pet_state(None, None, 1, today, date(2026, 11, 29)) == "tired"
    assert compute_pet_state(None, None, 1, today, date(2026, 11, 28)) == "sleepy"
    assert compute_pet_state(today, None, 2, today, created) == "happy"
    assert compute_pet_state(date(2026, 12, 1), None, 2, today, created) == "happy"
    assert compute_pet_state(date(2026, 11, 29), None, 2, today, created) == "tired"
    assert compute_pet_state(date(2026, 11, 28), None, 2, today, created) == "sleepy"
    assert compute_pet_state(today, None, 0, today, created) == "fainted"
    assert compute_pet_state(date(2026, 11, 20), date(2026, 11, 30), 0, today, created) == "paused"
    assert compute_pet_state(date(2026, 11, 29), date(2026, 11, 29), 2, today, created) == "tired"

    assert compute_days_to_next_life(0, 2) == 1
    assert compute_days_to_next_life(4, 2) == 1
    assert compute_days_to_next_life(7, 3) == 1
    assert compute_days_to_next_life(3, 4) == 0

    assert compute_streak(set(), today) == 0
    assert compute_streak({date(2026, 11, 30)}, today) == 1
    assert compute_streak({date(2026, 11, 29), date(2026, 11, 28)}, today) == 2
    assert compute_streak({date(2026, 11, 28)}, today) == 0
    assert compute_streak({date(2026, 11, 30), date(2026, 12, 1)}, today) == 2

    # Rollover: 2 missed days drop lives 2 -> 0; paused days protect lives
    rollover_missed = evaluate_rollover_days(
        current_lives=2,
        last_rollover_day=date(2026, 11, 27),
        pause_until=None,
        logged_days={date(2026, 11, 27)},
        today=date(2026, 11, 30),
        created_local_day=date(2026, 11, 27),
    )
    assert rollover_missed.lives == 0
    assert rollover_missed.last_rollover_day == date(2026, 11, 29)
    assert rollover_missed.events == ["life_lost"]

    rollover_paused = evaluate_rollover_days(
        current_lives=2,
        last_rollover_day=date(2026, 11, 27),
        pause_until=date(2026, 11, 29),
        logged_days=set(),
        today=date(2026, 11, 30),
        created_local_day=date(2026, 11, 27),
    )
    assert rollover_paused.lives == 2
    assert rollover_paused.events == []

    summary = build_today_summary(
        today=today,
        day_volumes=[2000, 2500],
        last_log_at=datetime(2026, 11, 30, 18, 0, tzinfo=UTC),
        goal_ml=2000,
        safety_cap_ml=4000,
    )
    assert summary.total_ml == 4500
    assert summary.logs == 2
    assert summary.safety_cap_reached is True


def test_timezone_day_rollover_travel_and_dst_transitions() -> None:
    # 23:59 vs 00:01 in America/Sao_Paulo (UTC-3)
    ts_2359_sp = datetime(2026, 12, 1, 2, 59, tzinfo=UTC)
    ts_0001_sp = datetime(2026, 12, 1, 3, 1, tzinfo=UTC)
    assert local_day_for(ts_2359_sp, "America/Sao_Paulo") == date(2026, 11, 30)
    assert local_day_for(ts_0001_sp, "America/Sao_Paulo") == date(2026, 12, 1)

    # Travel: America/Sao_Paulo (-03:00) vs Asia/Tokyo (+09:00) at 2026-11-30T23:00:00Z
    instant = datetime(2026, 11, 30, 23, 0, tzinfo=UTC)
    assert local_day_for(instant, "America/Sao_Paulo") == date(2026, 11, 30)
    assert local_day_for(instant, "Asia/Tokyo") == date(2026, 12, 1)

    # DST Spring Forward in America/New_York (2026-03-08: 23-hour day)
    spring_start, spring_end = local_day_bounds_utc(
        date(2026, 3, 8),
        date(2026, 3, 8),
        "America/New_York",
    )
    assert (spring_end - spring_start) == timedelta(hours=23)
    assert local_day_for(datetime(2026, 3, 8, 6, 59, tzinfo=UTC), "America/New_York") == date(
        2026, 3, 8
    )
    assert local_day_for(datetime(2026, 3, 8, 7, 1, tzinfo=UTC), "America/New_York") == date(
        2026, 3, 8
    )

    # DST Fall Back in America/New_York (2026-11-01: 25-hour day)
    fall_start, fall_end = local_day_bounds_utc(
        date(2026, 11, 1),
        date(2026, 11, 1),
        "America/New_York",
    )
    assert (fall_end - fall_start) == timedelta(hours=25)
    assert local_day_for(datetime(2026, 11, 1, 5, 30, tzinfo=UTC), "America/New_York") == date(
        2026, 11, 1
    )
    assert local_day_for(datetime(2026, 11, 1, 6, 30, tzinfo=UTC), "America/New_York") == date(
        2026, 11, 1
    )


async def test_api_midnight_rollover_life_loss_faint_and_wakeup(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    # 2026-11-30 23:59 in America/Sao_Paulo == 2026-12-01 02:59 UTC
    fake_clock.set_now(datetime(2026, 12, 1, 2, 59, tzinfo=UTC))
    headers = await _create_consented_user(client, email="rollover@example.com")

    log_2359 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 250,
        },
    )
    assert log_2359.status_code == 201
    assert log_2359.json()["pet"]["state"] == "happy"
    assert log_2359.json()["pet"]["lives"] == 3
    assert log_2359.json()["events"] == ["life_gained"]
    assert log_2359.json()["pet"]["points"] == 10
    assert log_2359.json()["pet"]["today"]["date"] == "2026-11-30"

    # Advance 2 minutes -> 2026-12-01 00:01 in Sao Paulo
    fake_clock.set_now(datetime(2026, 12, 1, 3, 1, tzinfo=UTC))
    pet_day2 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day2["state"] == "tired"
    assert pet_day2["lives"] == 3
    assert pet_day2["streak"] == 1
    assert pet_day2["today"]["date"] == "2026-12-01"
    assert pet_day2["today"]["total_ml"] == 0
    assert pet_day2["today"]["logs"] == 0
    assert pet_day2["pending_events"] == []

    # Skip Dec 1 completely -> check on Dec 2: lost 1 life (3 -> 2), sleepy
    fake_clock.set_now(datetime(2026, 12, 2, 15, 0, tzinfo=UTC))
    pet_day3 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day3["lives"] == 2
    assert pet_day3["state"] == "sleepy"
    assert pet_day3["streak"] == 0
    assert pet_day3["pending_events"] == ["life_lost"]

    # Skip Dec 2 and Dec 3 completely -> check on Dec 4: lost remaining 2 lives (2 -> 0), fainted
    fake_clock.set_now(datetime(2026, 12, 4, 15, 0, tzinfo=UTC))
    pet_day5 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day5["lives"] == 0
    assert pet_day5["state"] == "fainted"
    assert pet_day5["points"] == 10
    assert pet_day5["pending_events"] == ["life_lost"]

    # A single water log wakes pet up with 1 life, +5 wake_up +10 daily_log = 15 pts
    wake_resp = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 200,
        },
    )
    assert wake_resp.status_code == 201
    wake_data = wake_resp.json()
    assert wake_data["events"] == ["wake_up"]
    assert wake_data["points_awarded"] == 15
    assert wake_data["pet"]["lives"] == 1
    assert wake_data["pet"]["state"] == "happy"
    assert wake_data["pet"]["points"] == 25
    assert wake_data["pet"]["pending_events"] == []

    # A second log on the same wake-up day does NOT award an extra life (stays 1 life)
    same_day_second = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 250,
        },
    )
    assert same_day_second.status_code == 201
    assert same_day_second.json()["pet"]["lives"] == 1
    assert same_day_second.json()["events"] == []


async def test_api_daily_life_gain_cap_undo_and_safety_cap(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    start = datetime(2026, 11, 1, 15, 0, tzinfo=UTC)
    fake_clock.set_now(start)
    headers = await _create_consented_user(client, email="streak@example.com")

    # Day 1: lives start at 2 -> first log gives +1 life (3)
    day1_log1 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": start.isoformat(), "volume_ml": 250},
    )
    assert day1_log1.status_code == 201
    assert day1_log1.json()["pet"]["lives"] == 3
    assert day1_log1.json()["pet"]["days_to_next_life"] == 1
    assert day1_log1.json()["events"] == ["life_gained"]

    # Day 1 second log: strictly 1x per day -> NO extra life regardless of volume
    day1_log2_id = str(uuid4())
    day1_log2 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": day1_log2_id, "logged_at": start.isoformat(), "volume_ml": 500},
    )
    assert day1_log2.status_code == 201
    assert day1_log2.json()["pet"]["lives"] == 3
    assert day1_log2.json()["events"] == []

    # Deleting second log keeps the +1 life since Day 1 still has log 1
    del_second = await client.delete(f"/v1/water-logs/{day1_log2_id}", headers=headers)
    assert del_second.status_code == 200
    assert del_second.json()["pet"]["lives"] == 3

    # Day 2: first log brings lives 3 -> 4 (max cap reached!)
    day2 = start + timedelta(days=1)
    fake_clock.set_now(day2)
    day2_log_id = str(uuid4())
    day2_log = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": day2_log_id, "logged_at": day2.isoformat(), "volume_ml": 250},
    )
    assert day2_log.status_code == 201
    assert day2_log.json()["pet"]["lives"] == 4
    assert day2_log.json()["pet"]["days_to_next_life"] == 0
    assert day2_log.json()["events"] == ["life_gained"]

    # Undoing Day 2's only log reverts the +1 life (4 -> 3), then logging again restores 3 -> 4
    undo_day2 = await client.delete(f"/v1/water-logs/{day2_log_id}", headers=headers)
    assert undo_day2.status_code == 200
    assert undo_day2.json()["pet"]["lives"] == 3
    assert undo_day2.json()["pet"]["days_to_next_life"] == 1

    day2_relog = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": day2.isoformat(), "volume_ml": 250},
    )
    assert day2_relog.status_code == 201
    assert day2_relog.json()["pet"]["lives"] == 4
    assert day2_relog.json()["events"] == ["life_gained"]

    # Days 3..7 consecutively: lives remain capped at 4; day 7 still emits streak celebrate
    for day_idx in range(2, 7):
        fake_clock.set_now(start + timedelta(days=day_idx))
        resp = await client.post(
            "/v1/water-logs",
            headers=headers,
            json={
                "id": str(uuid4()),
                "logged_at": fake_clock.now_utc().isoformat(),
                "volume_ml": 250,
            },
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["pet"]["lives"] == 4
        assert data["pet"]["days_to_next_life"] == 0
        if day_idx == 6:
            assert data["pet"]["streak"] == 7
            assert data["events"] == ["celebrate"]
        else:
            assert data["events"] == []

    # Day 7 second log: hitting goal (2000) gives +5, then exceeding safety cap (>4000) gives 0
    hit_goal = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 1750,
        },
    )
    assert hit_goal.status_code == 201
    assert hit_goal.json()["points_awarded"] == 5
    assert hit_goal.json()["pet"]["today"]["safety_cap_reached"] is False

    # Next day, single massive sequence exceeding 4000 ml gives no daily_goal bonus (+0 extra)
    fake_clock.set_now(start + timedelta(days=7))
    over_cap_1 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 2000,
        },
    )
    assert over_cap_1.status_code == 201
    assert over_cap_1.json()["points_awarded"] == 15

    # Exceeding cap on a day where goal was higher (3000) via 2500 -> cap exceeded
    fake_clock.set_now(start + timedelta(days=8))
    await client.put("/v1/goal", headers=headers, json={"goal_ml": 3000})
    part1 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 2000,
        },
    )
    assert part1.json()["points_awarded"] == 10
    part2 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 2000,
        },
    )
    assert part2.json()["points_awarded"] == 5
    part3 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": fake_clock.now_utc().isoformat(),
            "volume_ml": 500,
        },
    )
    assert part3.json()["points_awarded"] == 0
    assert part3.json()["pet"]["today"]["safety_cap_reached"] is True


async def test_api_no_logs_day2_tired_day3_fainted_and_delete_single_log_later_day(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    day1 = datetime(2026, 11, 10, 15, 0, tzinfo=UTC)
    fake_clock.set_now(day1)
    headers = await _create_consented_user(client, email="nologs@example.com")

    pet_day1 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day1["state"] == "happy"
    assert pet_day1["lives"] == 2

    # Day 2 without logs: loses 1 life (2 -> 1) and state becomes "tired"
    day2 = day1 + timedelta(days=1)
    fake_clock.set_now(day2)
    pet_day2 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day2["lives"] == 1
    assert pet_day2["state"] == "tired"
    assert pet_day2["pending_events"] == ["life_lost"]

    # Log on Day 2 -> happy, then delete that unique log -> stays "tired" (not "happy")
    log_id = str(uuid4())
    logged = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": log_id, "logged_at": day2.isoformat(), "volume_ml": 250},
    )
    assert logged.status_code == 201
    assert logged.json()["pet"]["state"] == "happy"

    deleted = await client.delete(f"/v1/water-logs/{log_id}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json()["pet"]["state"] == "tired"
    assert deleted.json()["pet"]["lives"] == 1

    # Day 3 without logs -> loses remaining life (1 -> 0) and becomes "fainted"
    fake_clock.set_now(day1 + timedelta(days=2))
    pet_day3 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day3["lives"] == 0
    assert pet_day3["state"] == "fainted"


async def test_api_retroactive_yesterday_log_restores_lost_life(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    day1 = datetime(2026, 11, 15, 15, 0, tzinfo=UTC)
    fake_clock.set_now(day1)
    headers = await _create_consented_user(client, email="retro-restore@example.com")

    # Log on Day 1 -> gains +1 daily life (2 -> 3)
    first = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": day1.isoformat(), "volume_ml": 250},
    )
    assert first.status_code == 201
    assert first.json()["pet"]["lives"] == 3

    # Skip Day 2, open app on Day 3 -> rollover deducts 1 life for Day 2 (3 -> 2)
    day2 = day1 + timedelta(days=1)
    day3 = day1 + timedelta(days=2)
    fake_clock.set_now(day3)
    pet_day3 = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_day3["lives"] == 2
    assert pet_day3["state"] == "sleepy"
    assert pet_day3["pending_events"] == ["life_lost"]

    # Retroactive log for Day 2 on Day 3: refunds penalty (2 -> 3) and adds Day 2 life (3 -> 4)
    retro = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": day2.isoformat(), "volume_ml": 250},
    )
    assert retro.status_code == 201
    assert retro.json()["pet"]["lives"] == 4
    assert retro.json()["pet"]["streak"] == 2
    assert retro.json()["pet"]["state"] == "tired"
    assert retro.json()["pet"]["pending_events"] == []
