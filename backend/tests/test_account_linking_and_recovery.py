from httpx import AsyncClient

from app.auth.providers import FakeEmailSender


async def test_link_google_and_email_methods_and_login_via_linked_provider(
    client: AsyncClient,
) -> None:
    # 1. Sign up with email
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "multi@example.com", "password": "password-1234", "display_name": "Bia"},
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    methods_before = await client.get("/v1/auth/methods", headers=headers)
    assert methods_before.status_code == 200
    assert methods_before.json() == {"methods": ["email"]}

    # 2. Link Google identity to the email account
    link_google = await client.post(
        "/v1/auth/link/google",
        headers=headers,
        json={"id_token": "fake:google:linked-user-1:bia@gmail.com:Bia"},
    )
    assert link_google.status_code == 200
    assert link_google.json() == {"methods": ["email", "google"]}

    # 3. Logging in with that linked Google token signs into the SAME user account
    oauth_login = await client.post(
        "/v1/auth/google",
        json={"id_token": "fake:google:linked-user-1:bia@gmail.com:Bia"},
    )
    assert oauth_login.status_code == 200
    assert oauth_login.json()["is_new_user"] is False
    assert oauth_login.json()["user"]["id"] == signup.json()["user"]["id"]

    # 4. Another user cannot hijack an already-linked Google identity
    other = await client.post(
        "/v1/auth/email/signup",
        json={"email": "other@example.com", "password": "password-1234"},
    )
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}
    conflict = await client.post(
        "/v1/auth/link/google",
        headers=other_headers,
        json={"id_token": "fake:google:linked-user-1:bia@gmail.com:Bia"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "PROVIDER_ALREADY_LINKED"


async def test_oauth_user_can_link_email_password_for_recovery(
    client: AsyncClient,
) -> None:
    oauth = await client.post(
        "/v1/auth/apple",
        json={"id_token": "fake:apple:link-email-sub:apple@privaterelay.appleid.com:Ana"},
    )
    assert oauth.status_code == 200
    headers = {"Authorization": f"Bearer {oauth.json()['access_token']}"}

    linked = await client.post(
        "/v1/auth/link/email",
        headers=headers,
        json={"email": "apple.backup@example.com", "password": "backup-password-123"},
    )
    assert linked.status_code == 200
    assert linked.json() == {"methods": ["email", "apple"]}

    login = await client.post(
        "/v1/auth/email/login",
        json={"email": "apple.backup@example.com", "password": "backup-password-123"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["id"] == oauth.json()["user"]["id"]


async def test_password_reset_flow_revokes_old_refresh_tokens_and_avoids_enumeration(
    client: AsyncClient,
    fake_email_sender: FakeEmailSender,
) -> None:
    # Unknown email still returns 200 accepted (no enumeration)
    unknown = await client.post(
        "/v1/auth/password/reset-request",
        json={"email": "nobody@example.com"},
    )
    assert unknown.status_code == 200
    assert unknown.json() == {"accepted": True}
    assert len(fake_email_sender.sent_reset_emails) == 0

    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "recover@example.com", "password": "old-password-123"},
    )
    assert signup.status_code == 201
    old_refresh = signup.json()["refresh_token"]

    req = await client.post(
        "/v1/auth/password/reset-request",
        json={"email": "recover@example.com"},
    )
    assert req.status_code == 200
    assert len(fake_email_sender.sent_reset_emails) == 1
    reset_token = fake_email_sender.sent_reset_emails[0].token

    # Invalid token fails with 400 INVALID_RESET_TOKEN
    bad = await client.post(
        "/v1/auth/password/reset-confirm",
        json={"token": "wrong-code", "new_password": "new-password-456"},
    )
    assert bad.status_code == 400
    assert bad.json()["code"] == "INVALID_RESET_TOKEN"

    # Valid token updates password and revokes old refresh token
    confirm = await client.post(
        "/v1/auth/password/reset-confirm",
        json={"token": reset_token, "new_password": "new-password-456"},
    )
    assert confirm.status_code == 200
    assert confirm.json() == {"reset": True}

    # Reusing token fails
    reuse = await client.post(
        "/v1/auth/password/reset-confirm",
        json={"token": reset_token, "new_password": "another-password-789"},
    )
    assert reuse.status_code == 400
    assert reuse.json()["code"] == "INVALID_RESET_TOKEN"

    # Old refresh token is revoked
    old_refresh_resp = await client.post("/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert old_refresh_resp.status_code == 401

    # Old password fails, new password succeeds
    old_login = await client.post(
        "/v1/auth/email/login",
        json={"email": "recover@example.com", "password": "old-password-123"},
    )
    assert old_login.status_code == 401

    new_login = await client.post(
        "/v1/auth/email/login",
        json={"email": "recover@example.com", "password": "new-password-456"},
    )
    assert new_login.status_code == 200
