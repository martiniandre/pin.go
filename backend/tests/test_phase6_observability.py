from httpx import AsyncClient

from app.core.config import settings
from app.observability.ports import anonymize_user_id, sanitize_properties
from app.observability.providers import FakeAnalyticsProvider, FakeErrorReporter


async def test_analytics_and_error_reporter_scrub_all_pii() -> None:
    analytics = FakeAnalyticsProvider()
    errors = FakeErrorReporter()

    anon_id = anonymize_user_id("user-123", "test-salt")
    assert "user-123" not in anon_id
    assert len(anon_id) == 32

    await analytics.capture(
        distinct_id=anon_id,
        event="water_log_created",
        properties={
            "source": "widget",
            "email": "secret@example.com",
            "display_name": "Ana",
            "volume_ml": 500,
            "city": "Sao Paulo",
        },
    )
    assert len(analytics.events) == 1
    assert analytics.events[0].properties == {"source": "widget"}

    await errors.capture_exception(
        RuntimeError("boom"),
        context={"route": "/v1/water-logs", "token": "secret", "email": "a@b.com"},
    )
    assert errors.errors[0].context == {"route": "/v1/water-logs"}
    assert sanitize_properties(None) == {}


async def test_feature_flags_and_admin_metrics(client: AsyncClient) -> None:
    resp = await client.get("/v1/flags")
    assert resp.status_code == 200
    assert resp.json()["flags"]["widget_quick_log"] is True

    # Unauthorized without admin key
    unauth = await client.get("/v1/admin/metrics")
    assert unauth.status_code == 401
    assert unauth.json()["code"] == "UNAUTHORIZED"

    previous_key = settings.admin_api_key
    settings.admin_api_key = "test-admin-secret"
    try:
        headers = {"X-Admin-Key": "test-admin-secret"}
        toggle = await client.put(
            "/v1/admin/flags/widget_quick_log",
            headers=headers,
            json={"enabled": False, "description": "Temporarily disabled"},
        )
        assert toggle.status_code == 200
        assert toggle.json()["flags"]["widget_quick_log"] is False

        metrics = await client.get("/v1/admin/metrics", headers=headers)
        assert metrics.status_code == 200
        body = metrics.json()
        assert "total_active_users" in body
        assert "widget_logs_count" in body
        assert "wake_ups_count" in body
        assert "email" not in str(body)
    finally:
        settings.admin_api_key = previous_key
