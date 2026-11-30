from datetime import timedelta
from uuid import UUID

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.core.database import utc_now


async def test_lgpd_consents_lifecycle_and_export(client: AsyncClient) -> None:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={
            "email": "lgpd@example.com",
            "password": "password-1234",
            "display_name": "Marina",
        },
    )
    access_token = signup.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}

    me_initial = await client.get("/v1/me", headers=headers)
    assert me_initial.status_code == 200
    assert me_initial.json()["has_required_consents"] is False
    assert me_initial.json()["consents"] == []

    # Accept only terms_privacy first
    partial_consent = await client.post(
        "/v1/consents",
        headers=headers,
        json={"consents": [{"document": "terms_privacy", "version": "1.0"}]},
    )
    assert partial_consent.status_code == 200
    assert partial_consent.json()["has_required_consents"] is False
    assert len(partial_consent.json()["consents"]) == 1

    # Accept hydration_data separately (RF-03)
    full_consent = await client.post(
        "/v1/consents",
        headers=headers,
        json={"consents": [{"document": "hydration_data", "version": "1.0"}]},
    )
    assert full_consent.status_code == 200
    assert full_consent.json()["has_required_consents"] is True
    assert len(full_consent.json()["consents"]) == 2
    docs = {item["document"]: item for item in full_consent.json()["consents"]}
    assert docs["terms_privacy"]["version"] == "1.0"
    assert docs["hydration_data"]["version"] == "1.0"
    assert docs["terms_privacy"]["accepted_at"] is not None

    # Idempotent re-submit does not duplicate rows
    idempotent = await client.post(
        "/v1/consents",
        headers=headers,
        json={"consents": [{"document": "terms_privacy", "version": "1.0"}]},
    )
    assert idempotent.status_code == 200
    assert len(idempotent.json()["consents"]) == 2

    # /v1/me reflects consents
    me_after = await client.get("/v1/me", headers=headers)
    assert me_after.status_code == 200
    assert me_after.json()["has_required_consents"] is True
    assert len(me_after.json()["consents"]) == 2

    # /v1/me/export (RF-04, RNF-10)
    export_resp = await client.get("/v1/me/export", headers=headers)
    assert export_resp.status_code == 200
    export_data = export_resp.json()
    assert export_data["exported_at"] is not None
    assert export_data["account"]["email"] == "lgpd@example.com"
    assert export_data["account"]["display_name"] == "Marina"
    assert "password_hash" not in export_data["account"]
    assert "provider_subject" not in export_data["account"]
    assert len(export_data["consents"]) == 2
    assert export_data["pet"] is None
    assert export_data["water_logs"] == []
    assert export_data["daily_goals"] == []
    assert export_data["container_presets"] == []
    assert export_data["reminders"] == []
    assert export_data["points_events"] == []


async def test_account_deletion_30_day_reactivation_and_expiration(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "delete@example.com", "password": "password-1234"},
    )
    access_token = signup.json()["access_token"]
    refresh_token = signup.json()["refresh_token"]
    user_id = UUID(signup.json()["user"]["id"])
    headers = {"Authorization": f"Bearer {access_token}"}

    # Schedule deletion
    delete_resp = await client.delete("/v1/me", headers=headers)
    assert delete_resp.status_code == 200
    delete_data = delete_resp.json()
    assert delete_data["grace_period_days"] == 30
    assert delete_data["deleted_at"] is not None
    assert delete_data["deletion_scheduled_for"] is not None

    # Active access and refresh tokens are blocked/revoked immediately
    me_blocked = await client.get("/v1/me", headers=headers)
    assert me_blocked.status_code == 401
    assert me_blocked.json()["code"] == "UNAUTHORIZED"

    refresh_blocked = await client.post("/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_blocked.status_code == 401
    assert refresh_blocked.json()["code"] == "INVALID_REFRESH_TOKEN"

    # Signing in within 30 days cancels deletion and reactivates the account
    reactivate_resp = await client.post(
        "/v1/auth/email/login",
        json={"email": "delete@example.com", "password": "password-1234"},
    )
    assert reactivate_resp.status_code == 200
    reactivate_data = reactivate_resp.json()
    assert reactivate_data["reactivation_canceled"] is True
    assert reactivate_data["user"]["deleted_at"] is None
    assert reactivate_data["user"]["deletion_scheduled_for"] is None

    new_headers = {"Authorization": f"Bearer {reactivate_data['access_token']}"}
    me_reactivated = await client.get("/v1/me", headers=new_headers)
    assert me_reactivated.status_code == 200

    # Schedule deletion again and simulate expiration past 30 days
    second_delete = await client.delete("/v1/me", headers=new_headers)
    assert second_delete.status_code == 200

    user_row = (await db_session.execute(select(User).where(User.id == user_id))).scalar_one()
    user_row.deleted_at = utc_now() - timedelta(days=31)
    user_row.deletion_scheduled_for = utc_now() - timedelta(days=1)
    await db_session.commit()

    expired_login = await client.post(
        "/v1/auth/email/login",
        json={"email": "delete@example.com", "password": "password-1234"},
    )
    assert expired_login.status_code == 403
    assert expired_login.json()["code"] == "ACCOUNT_DELETED"

    expired_me = await client.get("/v1/me", headers=new_headers)
    assert expired_me.status_code == 403
    assert expired_me.json()["code"] == "ACCOUNT_DELETED"


async def test_oauth_deletion_reactivation_and_permanent_block(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    login = await client.post("/v1/auth/apple", json={"id_token": "fake:apple:apple-del-1"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    user_id = UUID(login.json()["user"]["id"])

    del_resp = await client.delete("/v1/me", headers=headers)
    assert del_resp.status_code == 200

    re_login = await client.post("/v1/auth/apple", json={"id_token": "fake:apple:apple-del-1"})
    assert re_login.status_code == 200
    assert re_login.json()["is_new_user"] is False
    assert re_login.json()["reactivation_canceled"] is True

    await client.delete(
        "/v1/me",
        headers={"Authorization": f"Bearer {re_login.json()['access_token']}"},
    )
    user_row = (await db_session.execute(select(User).where(User.id == user_id))).scalar_one()
    user_row.deleted_at = utc_now() - timedelta(days=31)
    user_row.deletion_scheduled_for = utc_now() - timedelta(seconds=1)
    await db_session.commit()

    blocked = await client.post("/v1/auth/apple", json={"id_token": "fake:apple:apple-del-1"})
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "ACCOUNT_DELETED"
