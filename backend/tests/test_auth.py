import asyncio
import logging
from collections.abc import AsyncGenerator
from datetime import timedelta
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.account.models import User
from app.auth.dependencies import (
    get_email_sender,
    get_oauth_verifier,
    get_rate_limiter,
)
from app.auth.models import EmailVerificationToken, RefreshToken
from app.auth.ports import OAuthIdentity
from app.auth.providers import FakeEmailSender, FakeOAuthVerifier, InMemoryRateLimiter
from app.auth.repository import AuthRepository
from app.core.database import Base, get_db, utc_now
from app.core.security import create_access_token, hash_token
from app.main import app


async def test_email_signup_verify_login_and_argon2_storage(
    client: AsyncClient,
    db_session: AsyncSession,
    fake_email_sender: FakeEmailSender,
) -> None:
    signup_resp = await client.post(
        "/v1/auth/email/signup",
        json={
            "email": "  Pessoa@Example.COM  ",
            "password": "strong-password-123",
            "display_name": "  Ana  ",
            "timezone": "America/Sao_Paulo",
        },
    )
    assert signup_resp.status_code == 201
    signup_data = signup_resp.json()
    assert signup_data["token_type"] == "bearer"
    assert signup_data["expires_in"] > 0
    assert signup_data["is_new_user"] is True
    assert signup_data["reactivation_canceled"] is False
    assert signup_data["user"]["auth_provider"] == "email"
    assert signup_data["user"]["email"] == "pessoa@example.com"
    assert signup_data["user"]["display_name"] == "Ana"
    assert signup_data["user"]["email_verified"] is False
    assert signup_data["user"]["timezone"] == "America/Sao_Paulo"
    assert signup_data["user"]["has_required_consents"] is False

    # Verify Argon2 hash & SHA-256 token storage (no plaintext secrets)
    user = (
        await db_session.execute(select(User).where(User.email == "pessoa@example.com"))
    ).scalar_one()
    assert user.password_hash is not None
    assert user.password_hash.startswith("$argon2")
    assert user.password_hash != "strong-password-123"

    assert len(fake_email_sender.sent_emails) == 1
    sent = fake_email_sender.sent_emails[0]
    assert sent.to_email == "pessoa@example.com"
    assert sent.display_name == "Ana"

    verif_row = (
        await db_session.execute(
            select(EmailVerificationToken).where(EmailVerificationToken.user_id == user.id)
        )
    ).scalar_one()
    assert verif_row.token_hash == hash_token(sent.token)
    assert verif_row.used_at is None

    refresh_row = (
        await db_session.execute(select(RefreshToken).where(RefreshToken.user_id == user.id))
    ).scalar_one()
    assert refresh_row.token_hash == hash_token(signup_data["refresh_token"])

    # Verify email
    verify_resp = await client.post(
        "/v1/auth/email/verify",
        json={"token": sent.token},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json() == {"email_verified": True}

    # Reusing already-used verification token fails
    reused_verify = await client.post(
        "/v1/auth/email/verify",
        json={"token": sent.token},
    )
    assert reused_verify.status_code == 400
    assert reused_verify.json()["code"] == "INVALID_VERIFICATION_TOKEN"

    # Login succeeds and reflects email_verified=True
    login_resp = await client.post(
        "/v1/auth/email/login",
        json={
            "email": "pessoa@example.com",
            "password": "strong-password-123",
        },
    )
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert login_data["is_new_user"] is False
    assert login_data["reactivation_canceled"] is False
    assert login_data["user"]["email_verified"] is True


async def test_duplicate_email_signup_returns_conflict(client: AsyncClient) -> None:
    payload = {
        "email": "dup@example.com",
        "password": "password-1234",
    }
    first = await client.post("/v1/auth/email/signup", json=payload)
    assert first.status_code == 201

    second = await client.post(
        "/v1/auth/email/signup",
        json={"email": "  DUP@EXAMPLE.COM ", "password": "other-password-123"},
    )
    assert second.status_code == 409
    assert second.json()["code"] == "EMAIL_ALREADY_EXISTS"


async def test_email_verify_rejects_invalid_and_expired_tokens(
    client: AsyncClient,
    db_session: AsyncSession,
    fake_email_sender: FakeEmailSender,
) -> None:
    bad_resp = await client.post("/v1/auth/email/verify", json={"token": "nonexistent"})
    assert bad_resp.status_code == 400
    assert bad_resp.json()["code"] == "INVALID_VERIFICATION_TOKEN"

    await client.post(
        "/v1/auth/email/signup",
        json={"email": "exp@example.com", "password": "password-1234"},
    )
    token = fake_email_sender.sent_emails[0].token
    verif_row = (
        await db_session.execute(
            select(EmailVerificationToken).where(
                EmailVerificationToken.token_hash == hash_token(token)
            )
        )
    ).scalar_one()
    verif_row.expires_at = utc_now() - timedelta(minutes=1)
    await db_session.commit()

    expired_resp = await client.post("/v1/auth/email/verify", json={"token": token})
    assert expired_resp.status_code == 400
    assert expired_resp.json()["code"] == "INVALID_VERIFICATION_TOKEN"


async def test_email_login_invalid_credentials_and_rate_limiting(
    client: AsyncClient,
) -> None:
    now_value = [1000.0]
    clock_limiter = InMemoryRateLimiter(
        max_attempts=5,
        window_seconds=900,
        clock=lambda: now_value[0],
    )
    app.dependency_overrides[get_rate_limiter] = lambda: clock_limiter

    await client.post(
        "/v1/auth/email/signup",
        json={"email": "ratelimit@example.com", "password": "correct-password"},
    )

    for _ in range(5):
        resp = await client.post(
            "/v1/auth/email/login",
            json={"email": "ratelimit@example.com", "password": "wrong-password"},
        )
        assert resp.status_code == 401
        assert resp.json()["code"] == "INVALID_CREDENTIALS"

    limited = await client.post(
        "/v1/auth/email/login",
        json={"email": "ratelimit@example.com", "password": "correct-password"},
    )
    assert limited.status_code == 429
    assert limited.json()["code"] == "RATE_LIMITED"
    assert int(limited.headers["Retry-After"]) >= 1

    # Advance virtual clock past 15-minute window
    now_value[0] += 901.0
    recovered = await client.post(
        "/v1/auth/email/login",
        json={"email": "ratelimit@example.com", "password": "correct-password"},
    )
    assert recovered.status_code == 200


async def test_apple_and_google_oauth_flows_and_errors(
    client: AsyncClient,
    fake_oauth: FakeOAuthVerifier,
) -> None:
    fake_oauth.register(
        "apple",
        "apple-token-1",
        OAuthIdentity(subject="apple-sub-1", email=None, display_name=None),
    )
    fake_oauth.register(
        "google",
        "google-token-1",
        OAuthIdentity(
            subject="google-sub-1",
            email="PessoaGoogle@Gmail.com",
            display_name="Gui",
        ),
    )

    apple_first = await client.post("/v1/auth/apple", json={"id_token": "apple-token-1"})
    assert apple_first.status_code == 200
    assert apple_first.json()["is_new_user"] is True
    assert apple_first.json()["user"]["auth_provider"] == "apple"
    assert apple_first.json()["user"]["email"] is None
    assert apple_first.json()["user"]["email_verified"] is True
    assert apple_first.json()["user"]["timezone"] == "America/Sao_Paulo"

    apple_second = await client.post("/v1/auth/apple", json={"id_token": "apple-token-1"})
    assert apple_second.status_code == 200
    assert apple_second.json()["is_new_user"] is False

    google_first = await client.post(
        "/v1/auth/google",
        json={"id_token": "google-token-1", "timezone": "America/Fortaleza"},
    )
    assert google_first.status_code == 200
    assert google_first.json()["is_new_user"] is True
    assert google_first.json()["user"]["auth_provider"] == "google"
    assert google_first.json()["user"]["email"] == "pessoagoogle@gmail.com"
    assert google_first.json()["user"]["timezone"] == "America/Fortaleza"

    bad_apple = await client.post("/v1/auth/apple", json={"id_token": "invalid-token"})
    assert bad_apple.status_code == 401
    assert bad_apple.json()["code"] == "INVALID_OAUTH_TOKEN"

    bad_google = await client.post("/v1/auth/google", json={"id_token": "invalid-token"})
    assert bad_google.status_code == 401
    assert bad_google.json()["code"] == "INVALID_OAUTH_TOKEN"


async def test_oauth_collision_with_existing_email_returns_conflict(
    client: AsyncClient,
    fake_oauth: FakeOAuthVerifier,
) -> None:
    await client.post(
        "/v1/auth/email/signup",
        json={"email": "shared@example.com", "password": "password-1234"},
    )
    fake_oauth.register(
        "google",
        "google-shared",
        OAuthIdentity(subject="google-sub-shared", email="shared@example.com"),
    )

    resp = await client.post("/v1/auth/google", json={"id_token": "google-shared"})
    assert resp.status_code == 409
    assert resp.json()["code"] == "EMAIL_ALREADY_EXISTS"


async def test_refresh_rotation_reuse_rejection_and_logout(client: AsyncClient) -> None:
    signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "tokens@example.com", "password": "password-1234"},
    )
    first_refresh = signup.json()["refresh_token"]

    refreshed = await client.post("/v1/auth/refresh", json={"refresh_token": first_refresh})
    assert refreshed.status_code == 200
    refreshed_data = refreshed.json()
    second_refresh = refreshed_data["refresh_token"]
    assert second_refresh != first_refresh
    assert refreshed_data["token_type"] == "bearer"
    assert refreshed_data["expires_in"] > 0

    # Reusing rotated refresh token fails
    reused = await client.post("/v1/auth/refresh", json={"refresh_token": first_refresh})
    assert reused.status_code == 401
    assert reused.json()["code"] == "INVALID_REFRESH_TOKEN"

    # Logout revokes current refresh token idempotently
    logout_resp = await client.post("/v1/auth/logout", json={"refresh_token": second_refresh})
    assert logout_resp.status_code == 200
    assert logout_resp.json() == {"revoked": True}

    logout_again = await client.post("/v1/auth/logout", json={"refresh_token": second_refresh})
    assert logout_again.status_code == 200
    assert logout_again.json() == {"revoked": True}

    after_logout = await client.post("/v1/auth/refresh", json={"refresh_token": second_refresh})
    assert after_logout.status_code == 401
    assert after_logout.json()["code"] == "INVALID_REFRESH_TOKEN"


async def test_unauthorized_and_validation_error_envelopes(client: AsyncClient) -> None:
    no_auth = await client.get("/v1/me")
    assert no_auth.status_code == 401
    assert no_auth.json()["code"] == "UNAUTHORIZED"

    bad_bearer = await client.get("/v1/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert bad_bearer.status_code == 401
    assert bad_bearer.json()["code"] == "UNAUTHORIZED"

    expired_jwt, _ = create_access_token(
        user_id=__import__("uuid").uuid4(),
        expires_delta=timedelta(seconds=-10),
    )
    expired_resp = await client.get("/v1/me", headers={"Authorization": f"Bearer {expired_jwt}"})
    assert expired_resp.status_code == 401
    assert expired_resp.json()["code"] == "UNAUTHORIZED"

    invalid_signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "bad-email", "password": "123", "age": 20},
    )
    assert invalid_signup.status_code == 422
    err_body = invalid_signup.json()
    assert err_body["code"] == "VALIDATION_ERROR"
    assert isinstance(err_body["message"], str)


async def test_structured_logs_never_contain_pii(
    client: AsyncClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    pingo_logger = logging.getLogger("pingo")
    pingo_logger.propagate = True
    try:
        with caplog.at_level(logging.INFO, logger="pingo"):
            await client.post(
                "/v1/auth/email/signup",
                json={
                    "email": "secret-user@example.com",
                    "password": "super-secret-password",
                    "display_name": "SecretName",
                },
            )
            await client.post(
                "/v1/auth/email/login",
                json={"email": "secret-user@example.com", "password": "wrong-password"},
            )
    finally:
        pingo_logger.propagate = False

    combined = "\n".join(caplog.messages)
    for record in caplog.records:
        combined += "\n" + str(record.__dict__)
    assert "secret-user@example.com" not in combined
    assert "super-secret-password" not in combined
    assert "wrong-password" not in combined
    assert "SecretName" not in combined


async def test_oauth_rejects_unverified_email_from_provider(
    client: AsyncClient,
    db_session: AsyncSession,
    fake_oauth: FakeOAuthVerifier,
) -> None:
    fake_oauth.register(
        "apple",
        "apple-unverified",
        OAuthIdentity(
            subject="apple-unverified-sub",
            email="unverified-apple@example.com",
            display_name="AppleUser",
            email_verified=False,
        ),
    )
    fake_oauth.register(
        "google",
        "google-unverified",
        OAuthIdentity(
            subject="google-unverified-sub",
            email="unverified-google@example.com",
            display_name="GoogleUser",
            email_verified=False,
        ),
    )

    apple_resp = await client.post("/v1/auth/apple", json={"id_token": "apple-unverified"})
    assert apple_resp.status_code == 401
    assert apple_resp.json()["code"] == "INVALID_OAUTH_TOKEN"

    google_resp = await client.post("/v1/auth/google", json={"id_token": "google-unverified"})
    assert google_resp.status_code == 401
    assert google_resp.json()["code"] == "INVALID_OAUTH_TOKEN"

    users = (await db_session.execute(select(User))).scalars().all()
    assert users == []


async def test_rate_limiting_across_all_auth_endpoints(
    client: AsyncClient,
    rate_limiter: InMemoryRateLimiter,
) -> None:
    # 1. POST /v1/auth/apple
    for _ in range(5):
        resp = await client.post("/v1/auth/apple", json={"id_token": "bad-shared-token"})
        assert resp.status_code == 401
    apple_limited = await client.post("/v1/auth/apple", json={"id_token": "bad-shared-token"})
    assert apple_limited.status_code == 429
    assert apple_limited.json()["code"] == "RATE_LIMITED"
    assert int(apple_limited.headers["Retry-After"]) >= 1

    # Distinct route scope: google with the exact same token is NOT blocked by apple
    google_first = await client.post("/v1/auth/google", json={"id_token": "bad-shared-token"})
    assert google_first.status_code == 401

    # 2. POST /v1/auth/google
    for _ in range(4):
        resp = await client.post("/v1/auth/google", json={"id_token": "bad-shared-token"})
        assert resp.status_code == 401
    google_limited = await client.post("/v1/auth/google", json={"id_token": "bad-shared-token"})
    assert google_limited.status_code == 429
    assert google_limited.json()["code"] == "RATE_LIMITED"

    # 3. POST /v1/auth/email/signup (and distinct scope vs email_login)
    first_signup = await client.post(
        "/v1/auth/email/signup",
        json={"email": "scoped@example.com", "password": "password-1234"},
    )
    assert first_signup.status_code == 201
    refresh_token = first_signup.json()["refresh_token"]

    for _ in range(4):
        dup = await client.post(
            "/v1/auth/email/signup",
            json={"email": "scoped@example.com", "password": "password-1234"},
        )
        assert dup.status_code == 409
    signup_limited = await client.post(
        "/v1/auth/email/signup",
        json={"email": "scoped@example.com", "password": "password-1234"},
    )
    assert signup_limited.status_code == 429
    assert signup_limited.json()["code"] == "RATE_LIMITED"

    login_still_allowed = await client.post(
        "/v1/auth/email/login",
        json={"email": "scoped@example.com", "password": "password-1234"},
    )
    assert login_still_allowed.status_code == 200

    # 4. POST /v1/auth/email/verify
    for _ in range(5):
        verify_resp = await client.post("/v1/auth/email/verify", json={"token": "bad-verif-tok"})
        assert verify_resp.status_code == 400
    verify_limited = await client.post("/v1/auth/email/verify", json={"token": "bad-verif-tok"})
    assert verify_limited.status_code == 429
    assert verify_limited.json()["code"] == "RATE_LIMITED"

    # 5. POST /v1/auth/refresh
    refreshed = await client.post("/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert refreshed.status_code == 200
    for _ in range(4):
        reused = await client.post("/v1/auth/refresh", json={"refresh_token": refresh_token})
        assert reused.status_code == 401
    refresh_limited = await client.post("/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_limited.status_code == 429
    assert refresh_limited.json()["code"] == "RATE_LIMITED"

    # Ensure raw identifiers/tokens are never stored as rate limiter keys
    stored_keys = "\n".join(rate_limiter._attempts.keys())
    assert "scoped@example.com" not in stored_keys
    assert "bad-shared-token" not in stored_keys
    assert "bad-verif-tok" not in stored_keys
    assert refresh_token not in stored_keys


async def test_refresh_token_atomic_revocation_and_concurrent_race(
    db_session: AsyncSession,
    tmp_path: Path,
) -> None:
    # Direct atomic UPDATE verification
    repo = AuthRepository(db_session)
    signup_user = User(
        auth_provider="email",
        email="atomic@example.com",
        password_hash="hash",
        email_verified=False,
        timezone="America/Sao_Paulo",
        consents=[],
    )
    db_session.add(signup_user)
    await db_session.flush()
    now = utc_now()
    token_row = await repo.create_refresh_token(
        user_id=signup_user.id,
        token_hash=hash_token("atomic-raw-token"),
        expires_at=now + timedelta(days=30),
        created_at=now,
    )
    await db_session.commit()

    assert await repo.revoke_refresh_token_if_active(token_id=token_row.id, revoked_at=now) is True
    assert await repo.revoke_refresh_token_if_active(token_id=token_row.id, revoked_at=now) is False
    await db_session.commit()

    # Concurrent HTTP refresh race against file-backed SQLite database
    race_db = tmp_path / "refresh_race.db"
    race_engine = create_async_engine(f"sqlite+aiosqlite:///{race_db}")
    async with race_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=race_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_oauth_verifier] = FakeOAuthVerifier
    app.dependency_overrides[get_email_sender] = FakeEmailSender
    app.dependency_overrides[get_rate_limiter] = InMemoryRateLimiter

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as race_client:
            signup = await race_client.post(
                "/v1/auth/email/signup",
                json={"email": "race@example.com", "password": "password-1234"},
            )
            assert signup.status_code == 201
            refresh_tok = signup.json()["refresh_token"]

            resp_a, resp_b = await asyncio.gather(
                race_client.post("/v1/auth/refresh", json={"refresh_token": refresh_tok}),
                race_client.post("/v1/auth/refresh", json={"refresh_token": refresh_tok}),
            )

            statuses = sorted([resp_a.status_code, resp_b.status_code])
            assert statuses == [200, 401]
            failed = resp_a if resp_a.status_code == 401 else resp_b
            assert failed.json()["code"] == "INVALID_REFRESH_TOKEN"
    finally:
        app.dependency_overrides.clear()
        await race_engine.dispose()
