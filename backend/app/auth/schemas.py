from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator

from app.account.schemas import AccountProfileResponse
from app.core.schemas import (
    EmailAddress,
    NonEmptyStr,
    TimezoneStr,
    normalize_optional_text,
)

OptionalDisplayName = Annotated[
    Annotated[str, Field(min_length=1, max_length=80)] | None,
    BeforeValidator(normalize_optional_text),
]


class OAuthLoginRequest(BaseModel):
    """Request body for POST /v1/auth/apple and POST /v1/auth/google."""

    model_config = ConfigDict(extra="forbid")

    id_token: NonEmptyStr = Field(min_length=1, max_length=8192)
    timezone: TimezoneStr | None = None


class EmailSignupRequest(BaseModel):
    """Request body for POST /v1/auth/email/signup."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress
    password: str = Field(min_length=8, max_length=128)
    display_name: OptionalDisplayName = None
    timezone: TimezoneStr | None = None

    @field_validator("password")
    @classmethod
    def ensure_non_blank_password(cls, value: str) -> str:
        """Reject whitespace-only passwords while preserving spaces inside passphrases."""
        if not value.strip():
            raise ValueError("Password must not be blank.")
        return value


class EmailVerifyRequest(BaseModel):
    """Request body for POST /v1/auth/email/verify."""

    model_config = ConfigDict(extra="forbid")

    token: NonEmptyStr = Field(min_length=1, max_length=512)


class EmailVerifyResponse(BaseModel):
    """Response body for POST /v1/auth/email/verify."""

    model_config = ConfigDict(from_attributes=True)

    email_verified: bool = True


class EmailLoginRequest(BaseModel):
    """Request body for POST /v1/auth/email/login."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    """Request body for POST /v1/auth/refresh."""

    model_config = ConfigDict(extra="forbid")

    refresh_token: NonEmptyStr = Field(min_length=1, max_length=2048)


class LogoutRequest(BaseModel):
    """Request body for POST /v1/auth/logout."""

    model_config = ConfigDict(extra="forbid")

    refresh_token: NonEmptyStr = Field(min_length=1, max_length=2048)


class LogoutResponse(BaseModel):
    """Response body for POST /v1/auth/logout."""

    model_config = ConfigDict(from_attributes=True)

    revoked: bool = True


class TokenPairResponse(BaseModel):
    """Response body for POST /v1/auth/refresh."""

    model_config = ConfigDict(from_attributes=True)

    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int = Field(gt=0)


class AuthSessionResponse(TokenPairResponse):
    """Response body returned after OAuth login, email signup, or email login."""

    is_new_user: bool
    reactivation_canceled: bool = False
    user: AccountProfileResponse
