from datetime import UTC, datetime, timedelta, timezone
from uuid import uuid4

from httpx import AsyncClient

from app.core.clock import FakeClock


async def _signup_and_consent(client: AsyncClient, email: str) -> dict[str, str]:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={
            "email": email,
            "password": "strong-password-123",
            "timezone": "America/Sao_Paulo",
        },
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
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
    return headers


async def test_api_serializes_all_timestamps_in_utc_z_and_clamps_small_clock_skew(
    client: AsyncClient,
    fake_clock: FakeClock,
) -> None:
    fake_clock.set_now(datetime(2026, 12, 6, 15, 0, 0, tzinfo=UTC))
    headers = await _signup_and_consent(client, "utc-check@example.com")

    me_body = (await client.get("/v1/me", headers=headers)).json()
    assert me_body["created_at"].endswith("Z")
    assert all(item["accepted_at"].endswith("Z") for item in me_body["consents"])

    # Send timestamp with -03:00 offset; backend must store and serialize strictly as UTC ('Z')
    sp_tz = timezone(timedelta(hours=-3))
    local_ts = datetime(2026, 12, 6, 11, 30, 0, tzinfo=sp_tz)
    create_resp = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": local_ts.isoformat(),
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert create_resp.status_code == 201
    body = create_resp.json()
    assert body["log"]["logged_at"] == "2026-12-06T14:30:00Z"
    assert body["log"]["created_at"].endswith("Z")
    assert body["pet"]["today"]["last_log_at"] == "2026-12-06T14:30:00Z"

    # Small device clock skew (<= 2 min ahead) is clamped to server UTC instead of failing
    slightly_ahead = datetime(2026, 12, 6, 15, 1, 15, tzinfo=UTC)
    skew_resp = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": slightly_ahead.isoformat(),
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert skew_resp.status_code == 201
    assert skew_resp.json()["log"]["logged_at"] == "2026-12-06T15:00:00Z"

    # Real future timestamp (> 2 min ahead) still fails with FUTURE_DATE
    far_future = datetime(2026, 12, 6, 15, 5, 0, tzinfo=UTC)
    future_resp = await client.post(
        "/v1/water-logs",
        headers=headers,
        json={
            "id": str(uuid4()),
            "logged_at": far_future.isoformat(),
            "volume_ml": 250,
            "container": "cup",
            "drink": "water",
            "source": "tap",
        },
    )
    assert future_resp.status_code == 422
    assert future_resp.json()["code"] == "FUTURE_DATE"
