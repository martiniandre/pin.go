from datetime import UTC, datetime
from uuid import uuid4

from httpx import AsyncClient

from tests.conftest import FakeClock


async def _signup_and_consent(client: AsyncClient, email: str) -> dict[str, str]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": email, "password": "password-1234", "timezone": "America/Sao_Paulo"},
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    consent = await client.post(
        "/v1/consents",
        headers=headers,
        json={"consents": [{"document": "terms_privacy", "version": "1.0"}]},
    )
    assert consent.status_code == 200
    return headers


async def test_all_features_unlocked_free_and_payment_routes_removed(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    fake_clock.set_now(datetime(2026, 11, 20, 14, 0, tzinfo=UTC))
    headers = await _signup_and_consent(client, "freev1@example.com")

    # Payment/subscription endpoints are removed (404)
    assert (await client.get("/v1/subscription", headers=headers)).status_code == 404
    assert (
        await client.post("/v1/subscription/checkout", headers=headers, json={"plan": "annual"})
    ).status_code == 404

    # Log water
    log_resp = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": "2026-11-20T13:30:00Z",
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert log_resp.status_code == 201

    # Pause, Cosmetics, City, and Consistency Dashboard all work free (200)
    pause_res = await client.post("/v1/pet/pause", headers=headers, json={"days": 3})
    assert pause_res.status_code == 200
    assert pause_res.json()["state"] == "paused"

    unpause_res = await client.delete("/v1/pet/pause", headers=headers)
    assert unpause_res.status_code == 200
    assert unpause_res.json()["state"] == "happy"

    cosmetics_res = await client.patch(
        "/v1/pet/cosmetics",
        headers=headers,
        json={"scene": "beach", "accessory": "sunglasses"},
    )
    assert cosmetics_res.status_code == 200
    assert cosmetics_res.json()["scene"] == "beach"
    assert cosmetics_res.json()["accessory"] == "sunglasses"

    city_res = await client.put("/v1/me/city", headers=headers, json={"city": "Curitiba"})
    assert city_res.status_code == 200
    assert city_res.json()["city"] == "Curitiba"

    dash_res = await client.get("/v1/dashboard?month=2026-11", headers=headers)
    assert dash_res.status_code == 200
    assert dash_res.json()["logged_days_in_month"] == 1
