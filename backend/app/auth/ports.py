from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class OAuthIdentity:
    """Verified identity claims extracted from an Apple or Google ID token."""

    subject: str
    email: str | None = None
    display_name: str | None = None
    email_verified: bool = True


class OAuthVerifierPort(Protocol):
    """Port for verifying third-party OAuth ID tokens."""

    async def verify_apple_token(self, id_token: str) -> OAuthIdentity: ...

    async def verify_google_token(self, id_token: str) -> OAuthIdentity: ...


class EmailSenderPort(Protocol):
    """Port for delivering transactional authentication emails."""

    async def send_verification_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None: ...

    async def send_password_reset_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None: ...

    async def send_otp_code(
        self,
        *,
        to_email: str,
        code: str,
        purpose: str,
        locale: str = "pt-BR",
    ) -> None: ...


class RateLimiterPort(Protocol):
    """Port for tracking and enforcing rate limits by opaque key."""

    async def check_and_increment(self, key: str) -> None: ...

    async def reset(self, key: str) -> None: ...
