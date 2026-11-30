from app.auth.ports import OAuthIdentity
from app.core.errors import AppError, ErrorCode
from app.core.schemas import validate_email_address


class FakeOAuthVerifier:
    """In-memory fake OAuth token verifier for development and automated tests."""

    def __init__(self, *, allow_structured_tokens: bool = True) -> None:
        self._allow_structured_tokens = allow_structured_tokens
        self._tokens: dict[tuple[str, str], OAuthIdentity] = {}

    def register(self, provider: str, id_token: str, identity: OAuthIdentity) -> None:
        """Register an explicit token -> OAuthIdentity mapping."""
        self._tokens[(provider, id_token)] = identity

    async def verify_apple_token(self, id_token: str) -> OAuthIdentity:
        return self._verify("apple", id_token)

    async def verify_google_token(self, id_token: str) -> OAuthIdentity:
        return self._verify("google", id_token)

    def _verify(self, provider: str, id_token: str) -> OAuthIdentity:
        registered = self._tokens.get((provider, id_token))
        if registered is not None:
            return registered

        if not self._allow_structured_tokens:
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)

        # Deterministic dev/test token convention:
        # "fake:<provider>:<subject>[:<email>[:<display_name>]]"
        parts = id_token.split(":", maxsplit=4)
        if len(parts) < 3 or parts[0] != "fake" or parts[1] != provider:
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)

        subject = parts[2].strip()
        if not subject:
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)

        raw_email = parts[3].strip() if len(parts) >= 4 and parts[3].strip() else None
        email = validate_email_address(raw_email) if raw_email is not None else None
        display_name = parts[4].strip() if len(parts) >= 5 and parts[4].strip() else None
        return OAuthIdentity(
            subject=subject,
            email=email,
            display_name=display_name,
            email_verified=True,
        )
