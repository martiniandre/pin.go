import asyncio

import jwt
from jwt import PyJWKClient

from app.auth.ports import OAuthIdentity
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.core.schemas import validate_email_address

logger = get_logger("auth.oauth")

APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"
APPLE_ISSUER = "https://appleid.apple.com"
GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")


class OidcOAuthVerifier:
    """Production OIDC ID token verifier backed by Apple and Google JWKS."""

    def __init__(
        self,
        *,
        apple_client_id: str | None = None,
        google_client_id: str | None = None,
    ) -> None:
        self._apple_client_id = apple_client_id
        self._google_client_id = google_client_id
        self._apple_jwks = PyJWKClient(APPLE_JWKS_URL)
        self._google_jwks = PyJWKClient(GOOGLE_JWKS_URL)

    async def verify_apple_token(self, id_token: str) -> OAuthIdentity:
        if not self._apple_client_id:
            logger.warning("auth.oauth.apple_not_configured")
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)
        return await asyncio.to_thread(
            self._decode_and_verify,
            id_token=id_token,
            jwks_client=self._apple_jwks,
            audience=self._apple_client_id,
            issuers=(APPLE_ISSUER,),
        )

    async def verify_google_token(self, id_token: str) -> OAuthIdentity:
        if not self._google_client_id:
            logger.warning("auth.oauth.google_not_configured")
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)
        return await asyncio.to_thread(
            self._decode_and_verify,
            id_token=id_token,
            jwks_client=self._google_jwks,
            audience=self._google_client_id,
            issuers=GOOGLE_ISSUERS,
        )

    def _decode_and_verify(
        self,
        *,
        id_token: str,
        jwks_client: PyJWKClient,
        audience: str,
        issuers: tuple[str, ...],
    ) -> OAuthIdentity:
        audiences = [item.strip() for item in audience.split(",") if item.strip()]
        try:
            signing_key = jwks_client.get_signing_key_from_jwt(id_token)
            payload = jwt.decode(
                id_token,
                signing_key.key,
                algorithms=["RS256"],
                audience=audiences if len(audiences) > 1 else audiences[0],
                leeway=60,
                options={"require": ["exp", "iat", "sub", "iss"]},
            )
        except Exception as exc:
            logger.warning(
                "auth.oauth.verify_failed",
                extra={"reason": type(exc).__name__},
            )
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN) from exc

        issuer = payload.get("iss")
        subject = payload.get("sub")
        if issuer not in issuers or not isinstance(subject, str) or not subject.strip():
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)

        raw_email = payload.get("email")
        email: str | None = None
        if isinstance(raw_email, str) and raw_email.strip():
            try:
                email = validate_email_address(raw_email)
            except ValueError as exc:
                raise AppError(ErrorCode.INVALID_OAUTH_TOKEN) from exc

        raw_name = payload.get("name")
        display_name = raw_name.strip() if isinstance(raw_name, str) and raw_name.strip() else None

        email_verified_claim = payload.get("email_verified", True)
        email_verified = email_verified_claim is True or (
            isinstance(email_verified_claim, str) and email_verified_claim.lower() == "true"
        )
        return OAuthIdentity(
            subject=subject.strip(),
            email=email,
            display_name=display_name,
            email_verified=email_verified,
        )
