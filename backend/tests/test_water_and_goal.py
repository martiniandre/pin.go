from datetime import UTC, datetime, timedelta
from uuid import uuid4

from httpx import AsyncClient

from app.core.clock import FakeClock


async def _signup_user(
    client: AsyncClient,
    *,
    email: str,
    accept_consents: bool = True,
) -> dict[str, str]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": email, "password": "password-1234", "timezone": "America/Sao_Paulo"},
    )
    assert signup.status_code == 201
    headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}
    if accept_consents:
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


async def test_phase2_routes_require_consents(client: AsyncClient) -> None:
    headers = await _signup_user(client, email="noconsent@example.com", accept_consents=False)

    for method, url, body in (
        ("GET", "/v1/pet", None),
        ("GET", "/v1/goal", None),
        ("GET", "/v1/containers", None),
        (
            "POST",
            "/v1/water-logs",
            {
                "id": str(uuid4()),
                "logged_at": "2026-11-30T15:00:00Z",
                "volume_ml": 250,
            },
        ),
    ):
        resp = await client.request(method, url, headers=headers, json=body)
        assert resp.status_code == 403
        assert resp.json()["code"] == "MISSING_REQUIRED_CONSENTS"


async def test_pet_provisioning_and_customization(client: AsyncClient) -> None:
    headers = await _signup_user(client, email="pet@example.com")

    initial = await client.get("/v1/pet", headers=headers)
    assert initial.status_code == 200
    pet_data = initial.json()
    assert pet_data["name"] == "Pingo"
    assert pet_data["color"] == "blue"
    assert pet_data["lives"] == 2
    assert pet_data["state"] == "happy"
    assert pet_data["needs_setup"] is True

    updated = await client.patch(
        "/v1/pet",
        headers=headers,
        json={"name": "  Gotinha  ", "color": "teal"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Gotinha"
    assert updated.json()["color"] == "teal"
    assert updated.json()["needs_setup"] is False


async def test_water_log_idempotency_drinks_retroactive_and_future_limits(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    headers_a = await _signup_user(client, email="water-a@example.com")
    headers_b = await _signup_user(client, email="water-b@example.com")

    log_id = str(uuid4())
    now = fake_clock.now_utc()

    first = await client.post(
        "/v1/water-logs",
        headers=headers_a,
        json={
            "id": log_id,
            "logged_at": now.isoformat(),
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert first.status_code == 201
    assert first.json()["duplicate"] is False
    assert first.json()["points_awarded"] == 10
    assert first.json()["pet"]["today"]["total_ml"] == 250

    # Duplicate retry with same device UUID returns 200 without doubling ml or points
    duplicate = await client.post(
        "/v1/water-logs",
        headers=headers_a,
        json={
            "id": log_id,
            "logged_at": now.isoformat(),
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert duplicate.status_code == 200
    assert duplicate.json()["duplicate"] is True
    assert duplicate.json()["points_awarded"] == 0
    assert duplicate.json()["events"] == []
    assert duplicate.json()["pet"]["today"]["total_ml"] == 250
    assert duplicate.json()["pet"]["points"] == 10

    # Same UUID submitted by a different user returns 409 conflict without leaking data
    conflict = await client.post(
        "/v1/water-logs",
        headers=headers_b,
        json={
            "id": log_id,
            "logged_at": now.isoformat(),
            "volume_ml": 250,
        },
    )
    assert conflict.status_code == 409

    # Tea, coffee, and juice count equally without judgment (RF-28)
    for drink in ("tea", "coffee", "juice"):
        drink_resp = await client.post(
            "/v1/water-logs",
            headers=headers_a,
            json={
                "id": str(uuid4()),
                "logged_at": now.isoformat(),
                "volume_ml": 200,
                "container": "custom",
                "drink": drink,
                "source": "widget",
            },
        )
        assert drink_resp.status_code == 201
    pet_now = (await client.get("/v1/pet", headers=headers_a)).json()
    assert pet_now["today"]["total_ml"] == 850
    assert pet_now["today"]["logs"] == 4

    # Retroactive log for yesterday succeeds and increments streak
    yesterday_ts = now - timedelta(days=1)
    retro_ok = await client.post(
        "/v1/water-logs",
        headers=headers_a,
        json={
            "id": str(uuid4()),
            "logged_at": yesterday_ts.isoformat(),
            "volume_ml": 300,
        },
    )
    assert retro_ok.status_code == 201
    assert retro_ok.json()["pet"]["streak"] == 2
    assert retro_ok.json()["points_awarded"] == 10

    # Two days ago -> RETRO_LIMIT (422)
    too_old = await client.post(
        "/v1/water-logs",
        headers=headers_a,
        json={
            "id": str(uuid4()),
            "logged_at": (now - timedelta(days=2)).isoformat(),
            "volume_ml": 250,
        },
    )
    assert too_old.status_code == 422
    assert too_old.json()["code"] == "RETRO_LIMIT"

    # Future timestamp -> FUTURE_DATE (422)
    future = await client.post(
        "/v1/water-logs",
        headers=headers_a,
        json={
            "id": str(uuid4()),
            "logged_at": (now + timedelta(minutes=5)).isoformat(),
            "volume_ml": 250,
        },
    )
    assert future.status_code == 422
    assert future.json()["code"] == "FUTURE_DATE"


async def test_water_log_list_patch_delete_recalculates_pet_and_not_found(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    headers_a = await _signup_user(client, email="mutate-a@example.com")
    headers_b = await _signup_user(client, email="mutate-b@example.com")
    now = fake_clock.now_utc()

    log_id = str(uuid4())
    create_resp = await client.post(
        "/v1/water-logs",
        headers=headers_a,
        json={"id": log_id, "logged_at": now.isoformat(), "volume_ml": 1000},
    )
    assert create_resp.status_code == 201
    assert create_resp.json()["pet"]["points"] == 10

    # List today's logs
    listed = await client.get("/v1/water-logs", headers=headers_a)
    assert listed.status_code == 200
    assert len(listed.json()["items"]) == 1

    # Invalid date range
    bad_range = await client.get(
        "/v1/water-logs?from=2026-12-02&to=2026-12-01",
        headers=headers_a,
    )
    assert bad_range.status_code == 422
    assert bad_range.json()["code"] == "VALIDATION_ERROR"

    # Patch upward to meet 2000 ml goal -> adds +5 daily_goal points
    patch_up = await client.patch(
        f"/v1/water-logs/{log_id}",
        headers=headers_a,
        json={"volume_ml": 2000, "drink": "tea"},
    )
    assert patch_up.status_code == 200
    assert patch_up.json()["log"]["drink"] == "tea"
    assert patch_up.json()["pet"]["points"] == 15
    assert patch_up.json()["pet"]["today"]["total_ml"] == 2000

    # Patch downward below goal -> removes +5 daily_goal points
    patch_down = await client.patch(
        f"/v1/water-logs/{log_id}",
        headers=headers_a,
        json={"volume_ml": 500},
    )
    assert patch_down.status_code == 200
    assert patch_down.json()["pet"]["points"] == 10

    # User B cannot access or delete User A's log
    not_owned = await client.delete(f"/v1/water-logs/{log_id}", headers=headers_b)
    assert not_owned.status_code == 404
    assert not_owned.json()["code"] == "WATER_LOG_NOT_FOUND"

    # Delete (undo) removes daily_log +10, resets streak=0 and total_ml=0
    deleted = await client.delete(f"/v1/water-logs/{log_id}", headers=headers_a)
    assert deleted.status_code == 200
    assert deleted.json()["deleted_id"] == log_id
    assert deleted.json()["pet"]["points"] == 0
    assert deleted.json()["pet"]["streak"] == 0
    assert deleted.json()["pet"]["today"]["total_ml"] == 0
    assert deleted.json()["pet"]["today"]["logs"] == 0

    missing = await client.delete(f"/v1/water-logs/{log_id}", headers=headers_a)
    assert missing.status_code == 404
    assert missing.json()["code"] == "WATER_LOG_NOT_FOUND"


async def test_goal_containers_rate_limit_and_real_export(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    headers = await _signup_user(client, email="goal-export@example.com")
    now = fake_clock.now_utc()

    # Goal defaults and validation
    goal_get = await client.get("/v1/goal", headers=headers)
    assert goal_get.status_code == 200
    assert goal_get.json()["goal_ml"] == 2000
    assert goal_get.json()["min_goal_ml"] == 500
    assert goal_get.json()["safety_cap_ml"] == 4000

    below_min = await client.put("/v1/goal", headers=headers, json={"goal_ml": 499})
    assert below_min.status_code == 422
    assert below_min.json()["code"] == "GOAL_BELOW_MIN"

    above_cap = await client.put("/v1/goal", headers=headers, json={"goal_ml": 4001})
    assert above_cap.status_code == 422
    assert above_cap.json()["code"] == "GOAL_ABOVE_CAP"

    goal_put = await client.put("/v1/goal", headers=headers, json={"goal_ml": 2500})
    assert goal_put.status_code == 200
    assert goal_put.json()["goal_ml"] == 2500

    # Containers defaults and update
    containers_get = await client.get("/v1/containers", headers=headers)
    assert containers_get.status_code == 200
    assert containers_get.json()["items"] == [
        {"kind": "cup", "volume_ml": 250, "is_default": True},
        {"kind": "bottle", "volume_ml": 500, "is_default": False},
    ]

    containers_put = await client.put(
        "/v1/containers",
        headers=headers,
        json={
            "items": [
                {"kind": "cup", "volume_ml": 300, "is_default": False},
                {"kind": "bottle", "volume_ml": 750, "is_default": True},
            ]
        },
    )
    assert containers_put.status_code == 200
    assert containers_put.json()["items"][1]["is_default"] is True

    # Customize pet and log water reaching the 2500 ml goal (max 2000 ml per entry)
    patch_pet = await client.patch(
        "/v1/pet",
        headers=headers,
        json={"name": "Bolha", "color": "lilac"},
    )
    assert patch_pet.status_code == 200
    log_1 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": now.isoformat(), "volume_ml": 1500},
    )
    assert log_1.status_code == 201
    log_2 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": now.isoformat(), "volume_ml": 1000},
    )
    assert log_2.status_code == 201

    # LGPD Export contains real pet, water_logs, daily_goals, container_presets, points_events
    export_resp = await client.get("/v1/me/export", headers=headers)
    assert export_resp.status_code == 200
    exported = export_resp.json()
    assert exported["pet"]["name"] == "Bolha"
    assert exported["pet"]["color"] == "lilac"
    assert exported["pet"]["points"] == 15
    assert len(exported["water_logs"]) == 2
    assert len(exported["daily_goals"]) == 1
    assert exported["daily_goals"][0]["goal_ml"] == 2500
    assert len(exported["container_presets"]) == 2
    assert len(exported["points_events"]) == 2
    assert "password_hash" not in exported["account"]

    # Water logging rate limit (20/min -> 21st request returns 429 RATE_LIMITED)
    for _ in range(18):
        resp = await client.post(
            "/v1/water-logs",
            headers=headers,
            json={"id": str(uuid4()), "logged_at": now.isoformat(), "volume_ml": 50},
        )
        assert resp.status_code == 201
    limited = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": now.isoformat(), "volume_ml": 50},
    )
    assert limited.status_code == 429
    assert limited.json()["code"] == "RATE_LIMITED"


async def test_undo_wake_up_reverts_lives_to_zero_and_removes_wakeup_points(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    day1 = datetime(2026, 11, 1, 15, 0, tzinfo=UTC)
    fake_clock.set_now(day1)
    headers = await _signup_user(client, email="undo-wakeup@example.com")

    # Initialize pet on Day 1, miss Day 1 and Day 2 -> fainted on Day 3
    await client.get("/v1/pet", headers=headers)
    day3 = day1 + timedelta(days=2)
    fake_clock.set_now(day3)
    fainted = (await client.get("/v1/pet", headers=headers)).json()
    assert fainted["lives"] == 0
    assert fainted["state"] == "fainted"

    # Log water to wake up (+5 wake_up + 10 daily_log = 15 points, lives=1)
    wake_log_id = str(uuid4())
    wake = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": wake_log_id, "logged_at": day3.isoformat(), "volume_ml": 250},
    )
    assert wake.status_code == 201
    assert wake.json()["points_awarded"] == 15
    assert wake.json()["pet"]["lives"] == 1
    assert wake.json()["pet"]["points"] == 15

    # Undo (DELETE) that log -> reverts lives=0, state="fainted", points=0, no wake_up event
    undo = await client.delete(f"/v1/water-logs/{wake_log_id}", headers=headers)
    assert undo.status_code == 200
    assert undo.json()["pet"]["lives"] == 0
    assert undo.json()["pet"]["state"] == "fainted"
    assert undo.json()["pet"]["points"] == 0

    exported = (await client.get("/v1/me/export", headers=headers)).json()
    assert exported["points_events"] == []


async def test_seventh_day_undo_and_relog_cannot_farm_lives(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    start = datetime(2026, 11, 1, 15, 0, tzinfo=UTC)
    fake_clock.set_now(start)
    headers = await _signup_user(client, email="no-farm@example.com")

    for day_idx in range(6):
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

    day7 = start + timedelta(days=6)
    fake_clock.set_now(day7)
    log7_id = str(uuid4())
    hit7 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": log7_id, "logged_at": day7.isoformat(), "volume_ml": 250},
    )
    assert hit7.status_code == 201
    assert hit7.json()["pet"]["streak"] == 7
    assert hit7.json()["pet"]["lives"] == 3

    # Delete Day 7 -> revokes the +1 life gain (3 -> 2)
    deleted7 = await client.delete(f"/v1/water-logs/{log7_id}", headers=headers)
    assert deleted7.status_code == 200
    assert deleted7.json()["pet"]["streak"] == 6
    assert deleted7.json()["pet"]["lives"] == 2

    # Re-log Day 7 -> restores 3 lives (never farms to 4)
    relog7_id = str(uuid4())
    relog7 = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": relog7_id, "logged_at": day7.isoformat(), "volume_ml": 250},
    )
    assert relog7.status_code == 201
    assert relog7.json()["pet"]["streak"] == 7
    assert relog7.json()["pet"]["lives"] == 3

    # Second log on same Day 7 does not farm another life
    second_same_day = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": str(uuid4()), "logged_at": day7.isoformat(), "volume_ml": 250},
    )
    assert second_same_day.status_code == 201
    assert second_same_day.json()["pet"]["lives"] == 3


async def test_retroactive_yesterday_life_restore_and_undo_symmetry(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    day1 = datetime(2026, 11, 20, 15, 0, tzinfo=UTC)
    fake_clock.set_now(day1)
    headers = await _signup_user(client, email="retro-sym@example.com")

    await client.get("/v1/pet", headers=headers)

    day2 = day1 + timedelta(days=1)
    fake_clock.set_now(day2)
    pet_after_missed = (await client.get("/v1/pet", headers=headers)).json()
    assert pet_after_missed["lives"] == 1

    # Retroactive log for Day 1 restores life (1 -> 2)
    retro_id = str(uuid4())
    retro = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={"id": retro_id, "logged_at": day1.isoformat(), "volume_ml": 250},
    )
    assert retro.status_code == 201
    assert retro.json()["pet"]["lives"] == 2

    # Deleting that retroactive log deducts the Day 1 life again (2 -> 1)
    undo_retro = await client.delete(f"/v1/water-logs/{retro_id}", headers=headers)
    assert undo_retro.status_code == 200
    assert undo_retro.json()["pet"]["lives"] == 1
