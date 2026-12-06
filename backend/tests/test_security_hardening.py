import logging
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from httpx import AsyncClient
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.core.logging import StructuredJsonFormatter
from app.subscription.providers import DisabledPaymentProvider, get_payment_provider


async def test_security_headers_and_no_store_on_api_routes(client: AsyncClient) -> None:
    health_resp = await client.get("/health")
    assert health_resp.status_code == 200
    assert health_resp.headers["x-content-type-options"] == "nosniff"
    assert health_resp.headers["x-frame-options"] == "DENY"
    assert health_resp.headers["referrer-policy"] == "no-referrer"
    assert "geolocation=()" in health_resp.headers["permissions-policy"]

    flags_resp = await client.get("/v1/flags")
    assert flags_resp.status_code == 200
    assert flags_resp.headers["cache-control"] == "no-store"
    assert flags_resp.headers["pragma"] == "no-cache"


async def test_oversized_request_body_rejected_with_413(client: AsyncClient) -> None:
    oversized_length = str(settings.max_request_body_bytes + 1024)
    resp = await client.post(
        "/v1/auth/email/login",
        content=b"{}",
        headers={
            "Content-Type": "application/json",
            "Content-Length": oversized_length,
        },
    )
    assert resp.status_code == 413
    assert resp.json()["code"] == "VALIDATION_ERROR"


async def test_production_settings_reject_default_or_short_secrets() -> None:
    with pytest.raises(ValidationError, match="JWT_SECRET_KEY"):
        Settings(app_env="production")

    with pytest.raises(ValidationError, match="JWT_SECRET_KEY"):
        Settings(
            app_env="production",
            jwt_secret_key="too-short-secret",
            analytics_hash_salt="strong-production-analytics-salt-1234",
        )

    with pytest.raises(ValidationError, match="ANALYTICS_HASH_SALT"):
        Settings(
            app_env="production",
            jwt_secret_key="a" * 48,
        )

    valid_prod = Settings(
        app_env="production",
        jwt_secret_key="a" * 48,
        analytics_hash_salt="strong-production-analytics-salt-1234",
    )
    assert valid_prod.app_env == "production"


async def test_production_payment_provider_fails_closed_without_revenuecat_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "revenuecat_api_key", None)

    provider = get_payment_provider()
    assert isinstance(provider, DisabledPaymentProvider)

    checkout = await provider.verify_checkout(
        user_id=str(uuid4()),
        plan="annual",
        provider="apple",
        now_utc=datetime(2026, 12, 6, 12, 0, tzinfo=UTC),
    )
    assert checkout.valid is False

    restore = await provider.verify_restore(
        user_id=str(uuid4()),
        provider="apple",
        receipt_token="fake-receipt",
        now_utc=datetime(2026, 12, 6, 12, 0, tzinfo=UTC),
    )
    assert restore.valid is False


async def test_webhook_fails_closed_in_production_without_secret_and_validates_uuid(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "revenuecat_webhook_secret", None)

    unconfigured = await client.post(
        "/v1/webhooks/revenuecat",
        json={
            "event_id": "evt_unconfigured_1",
            "event_type": "subscription.activated",
            "user_id": str(uuid4()),
            "plan": "annual",
        },
    )
    assert unconfigured.status_code == 401
    assert unconfigured.json()["code"] == "UNAUTHORIZED"

    monkeypatch.setattr(settings, "revenuecat_webhook_secret", "super-secret-webhook-key")
    bad_uuid = await client.post(
        "/v1/webhooks/revenuecat",
        headers={"Authorization": "Bearer super-secret-webhook-key"},
        json={
            "event_id": "evt_bad_uuid_1",
            "event_type": "subscription.activated",
            "user_id": "not-a-valid-uuid",
            "plan": "annual",
        },
    )
    assert bad_uuid.status_code == 422
    assert bad_uuid.json()["code"] == "VALIDATION_ERROR"


async def test_refresh_token_replay_revokes_all_active_sessions(client: AsyncClient) -> None:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "replay@example.com", "password": "strong-password-123"},
    )
    assert signup.status_code == 201
    rt1 = signup.json()["refresh_token"]

    # Legitimate rotation: rt1 -> rt2
    rotated = await client.post("/v1/auth/refresh", json={"refresh_token": rt1})
    assert rotated.status_code == 200
    rt2 = rotated.json()["refresh_token"]

    # Replay of already-revoked rt1 must fail AND revoke rt2!
    replay = await client.post("/v1/auth/refresh", json={"refresh_token": rt1})
    assert replay.status_code == 401
    assert replay.json()["code"] == "INVALID_REFRESH_TOKEN"

    subsequent = await client.post("/v1/auth/refresh", json={"refresh_token": rt2})
    assert subsequent.status_code == 401
    assert subsequent.json()["code"] == "INVALID_REFRESH_TOKEN"


async def test_password_reset_confirm_rate_limits_distinct_guessed_tokens(
    client: AsyncClient,
) -> None:
    for idx in range(5):
        resp = await client.post(
            "/v1/auth/password/reset-confirm",
            headers={"X-Forwarded-For": "203.0.113.55"},
            json={"token": f"guessed-token-{idx}", "new_password": "new-password-123"},
        )
        assert resp.status_code == 400
        assert resp.json()["code"] == "INVALID_RESET_TOKEN"

    blocked = await client.post(
        "/v1/auth/password/reset-confirm",
        headers={"X-Forwarded-For": "203.0.113.55"},
        json={"token": "guessed-token-6", "new_password": "new-password-123"},
    )
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "RATE_LIMITED"


async def test_admin_flag_key_validation_and_push_token_hardening(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "admin_api_key", "admin-test-secret")
    bad_flag = await client.put(
        "/v1/admin/flags/INVALID-FLAG!!",
        headers={"X-Admin-Key": "admin-test-secret"},
        json={"enabled": False},
    )
    assert bad_flag.status_code == 422

    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "tokens@example.com", "password": "strong-password-123"},
    )
    headers = {"Authorization": f"Bearer {signup.json()['access_token']}"}

    bad_push = await client.post(
        "/v1/push-tokens",
        headers=headers,
        json={"token": "ExponentPushToken[bad\nnewline]", "platform": "android"},
    )
    assert bad_push.status_code == 422


def test_structured_logger_recursively_strips_pii_and_secrets() -> None:
    formatter = StructuredJsonFormatter()
    record = logging.LogRecord(
        name="pingo.audit",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="audit.event",
        args=(),
        exc_info=None,
    )
    record.email = "user@example.com"
    record.city = "Sao Paulo"
    record.volume_ml = 500
    record.nested = {
        "safe_key": "ok",
        "password": "secret-value",
        "latitude": -23.5,
        "api_key": "re_secret",
    }
    output = formatter.format(record)
    assert "user@example.com" not in output
    assert "Sao Paulo" not in output
    assert "secret-value" not in output
    assert "-23.5" not in output
    assert "re_secret" not in output
    assert "safe_key" in output
