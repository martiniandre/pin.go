from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app.auth.providers.oauth import OidcOAuthVerifier
from app.core.errors import AppError, ErrorCode


def _make_rsa_keypair() -> tuple[rsa.RSAPrivateKey, rsa.RSAPublicKey]:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private_key, private_key.public_key()


@pytest.mark.asyncio
async def test_oidc_verifier_accepts_valid_rs256_google_token() -> None:
    private_key, public_key = _make_rsa_keypair()
    now = datetime.now(tz=UTC)
    token = jwt.encode(
        {
            "iss": "https://accounts.google.com",
            "sub": "google-user-123",
            "aud": "client-123.apps.googleusercontent.com",
            "email": "user@example.com",
            "email_verified": True,
            "name": "Pingo Tester",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=5)).timestamp()),
        },
        private_key,
        algorithm="RS256",
    )

    verifier = OidcOAuthVerifier(google_client_id="client-123.apps.googleusercontent.com")
    verifier._google_jwks = SimpleNamespace(  # type: ignore[assignment]
        get_signing_key_from_jwt=lambda _jwt: SimpleNamespace(key=public_key)
    )

    identity = await verifier.verify_google_token(token)
    assert identity.subject == "google-user-123"
    assert identity.email == "user@example.com"
    assert identity.display_name == "Pingo Tester"
    assert identity.email_verified is True


@pytest.mark.asyncio
async def test_oidc_verifier_rejects_mismatched_audience() -> None:
    private_key, public_key = _make_rsa_keypair()
    now = datetime.now(tz=UTC)
    token = jwt.encode(
        {
            "iss": "https://accounts.google.com",
            "sub": "google-user-123",
            "aud": "wrong-client.apps.googleusercontent.com",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=5)).timestamp()),
        },
        private_key,
        algorithm="RS256",
    )

    verifier = OidcOAuthVerifier(google_client_id="expected-client.apps.googleusercontent.com")
    verifier._google_jwks = SimpleNamespace(  # type: ignore[assignment]
        get_signing_key_from_jwt=lambda _jwt: SimpleNamespace(key=public_key)
    )

    with pytest.raises(AppError) as exc_info:
        await verifier.verify_google_token(token)
    assert exc_info.value.code is ErrorCode.INVALID_OAUTH_TOKEN
