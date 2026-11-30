import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from httpx import AsyncClient

from app.auth.providers.email import ResendEmailSender
from app.core.config import settings
from app.reminders.ports import PushMessage
from app.reminders.providers.expo import ExpoPushProvider
from app.subscription.providers import RevenueCatPaymentProvider


async def test_resend_email_sender_dispatches_payload_with_bearer_header() -> None:
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["auth"] = request.headers.get("authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(200, json={"id": "re_msg_123"})

    sender = ResendEmailSender(
        api_key="re_test_key",
        from_email="pin.go <no-reply@pingo.app>",
        transport=httpx.MockTransport(handler),
    )
    await sender.send_verification_email(
        to_email="user@example.com",
        token="verify-code-999",
        display_name="Ana",
    )

    assert captured["auth"] == "Bearer re_test_key"
    body = captured["body"]
    assert isinstance(body, dict)
    assert body["to"] == ["user@example.com"]
    assert "verify-code-999" in str(body["text"])


async def test_expo_push_provider_sends_optional_access_token() -> None:
    captured_auth: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_auth.append(request.headers.get("authorization"))
        return httpx.Response(200, json={"data": [{"status": "ok"}]})

    provider = ExpoPushProvider(
        access_token="expo_secret_token",
        transport=httpx.MockTransport(handler),
    )
    results = await provider.send_batch(
        [PushMessage(to_token="ExponentPushToken[abc]", title="pin.go", body="Hora de um copinho?")]
    )
    assert captured_auth == ["Bearer expo_secret_token"]
    assert results[0].ok is True


async def test_revenuecat_payment_provider_verifies_active_and_expired_entitlements() -> None:
    now = datetime(2026, 11, 30, 12, 0, tzinfo=UTC)
    future_iso = (now + timedelta(days=365)).isoformat().replace("+00:00", "Z")
    past_iso = (now - timedelta(days=2)).isoformat().replace("+00:00", "Z")

    def active_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("authorization") == "Bearer rc_secret"
        return httpx.Response(
            200,
            json={
                "subscriber": {
                    "entitlements": {
                        "premium": {
                            "expires_date": future_iso,
                            "product_identifier": "pingo_premium_annual",
                        }
                    }
                }
            },
        )

    provider = RevenueCatPaymentProvider(
        api_key="rc_secret",
        transport=httpx.MockTransport(active_handler),
    )
    ok_res = await provider.verify_checkout(
        user_id="user-1",
        plan="annual",
        provider="apple",
        now_utc=now,
    )
    assert ok_res.valid is True
    assert ok_res.plan == "annual"
    assert ok_res.external_subscription_id == "pingo_premium_annual"

    def expired_handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "subscriber": {
                    "entitlements": {
                        "premium": {
                            "expires_date": past_iso,
                            "product_identifier": "pingo_premium_monthly",
                        }
                    }
                }
            },
        )

    expired_provider = RevenueCatPaymentProvider(
        api_key="rc_secret",
        transport=httpx.MockTransport(expired_handler),
    )
    exp_res = await expired_provider.verify_restore(
        user_id="user-1",
        provider="google",
        receipt_token="tok",
        now_utc=now,
    )
    assert exp_res.valid is False
    assert exp_res.plan == "monthly"


async def test_webhook_rejects_invalid_secret_when_configured(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "revenuecat_webhook_secret", "super-secret-wh")

    payload = {
        "event_id": "evt-auth-1",
        "event_type": "subscription.activated",
        "user_id": "2f4a7c8b-9e12-4c3d-a1b2-3c4d5e6f7a8b",
        "plan": "annual",
    }

    bad_res = await client.post(
        "/v1/webhooks/apple",
        json=payload,
        headers={"Authorization": "Bearer wrong-secret"},
    )
    assert bad_res.status_code == 401
    assert bad_res.json()["code"] == "UNAUTHORIZED"

    ok_res = await client.post(
        "/v1/webhooks/apple",
        json=payload,
        headers={"Authorization": "Bearer super-secret-wh"},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["processed"] is True
