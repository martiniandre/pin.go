import pytest
from httpx import AsyncClient

from app.auth.providers import FakeEmailSender


@pytest.mark.asyncio
async def test_email_otp_signup_and_login_flow(
    client: AsyncClient,
    fake_email_sender: FakeEmailSender,
) -> None:
    req_signup = await client.post(
        "/v1/auth/email/otp/request",
        json={"email": "otp.user@example.com", "purpose": "signup"},
    )
    assert req_signup.status_code == 200
    assert req_signup.json()["sent"] is True
    assert req_signup.json()["expires_in_seconds"] == 600
    assert len(fake_email_sender.sent_otp_codes) == 1
    signup_code = fake_email_sender.sent_otp_codes[0].token
    assert len(signup_code) == 6 and signup_code.isdigit()

    # Must accept terms on signup
    missing_terms = await client.post(
        "/v1/auth/email/otp/verify",
        json={
            "email": "otp.user@example.com",
            "code": signup_code,
            "purpose": "signup",
            "terms_accepted": False,
        },
    )
    assert missing_terms.status_code == 422

    # Valid signup verify
    verified_signup = await client.post(
        "/v1/auth/email/otp/verify",
        json={
            "email": "otp.user@example.com",
            "code": signup_code,
            "purpose": "signup",
            "display_name": "Andre",
            "terms_accepted": True,
        },
    )
    assert verified_signup.status_code == 200
    body = verified_signup.json()
    assert body["is_new_user"] is True
    assert body["user"]["email"] == "otp.user@example.com"
    assert body["user"]["display_name"] == "Andre"
    assert body["user"]["has_required_consents"] is True

    # Replay of same code must fail
    replay = await client.post(
        "/v1/auth/email/otp/verify",
        json={
            "email": "otp.user@example.com",
            "code": signup_code,
            "purpose": "signup",
            "terms_accepted": True,
        },
    )
    assert replay.status_code == 401
    assert replay.json()["code"] == "INVALID_OTP_CODE"

    # Signup request for existing email returns 409
    dup_signup = await client.post(
        "/v1/auth/email/otp/request",
        json={"email": "otp.user@example.com", "purpose": "signup"},
    )
    assert dup_signup.status_code == 409
    assert dup_signup.json()["code"] == "EMAIL_ALREADY_EXISTS"

    # Login OTP flow for existing user
    req_login = await client.post(
        "/v1/auth/email/otp/request",
        json={"email": "otp.user@example.com", "purpose": "login"},
    )
    assert req_login.status_code == 200
    login_code = fake_email_sender.sent_otp_codes[-1].token

    verified_login = await client.post(
        "/v1/auth/email/otp/verify",
        json={
            "email": "otp.user@example.com",
            "code": login_code,
            "purpose": "login",
        },
    )
    assert verified_login.status_code == 200
    assert verified_login.json()["is_new_user"] is False
    assert verified_login.json()["user"]["id"] == body["user"]["id"]


@pytest.mark.asyncio
async def test_email_otp_login_anti_enumeration_and_invalid_code_rejection(
    client: AsyncClient,
    fake_email_sender: FakeEmailSender,
) -> None:
    # Unknown email on login still returns 200 without sending email
    unknown = await client.post(
        "/v1/auth/email/otp/request",
        json={"email": "nobody@example.com", "purpose": "login"},
    )
    assert unknown.status_code == 200
    assert unknown.json()["sent"] is True
    assert len(fake_email_sender.sent_otp_codes) == 0

    # Wrong code rejected with 401 INVALID_OTP_CODE
    wrong = await client.post(
        "/v1/auth/email/otp/verify",
        json={"email": "nobody@example.com", "code": "000000", "purpose": "login"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["code"] == "INVALID_OTP_CODE"
