from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.account.schemas import AccountProfileResponse
from app.core.schemas import (
    EmailAddress,
    NonEmptyStr,
    OptionalDisplayName,
    TimezoneStr,
)


class OAuthLoginRequest(BaseModel):
    """Request body for POST /v1/auth/apple and POST /v1/auth/google."""

    model_config = ConfigDict(extra="forbid")

    id_token: NonEmptyStr = Field(min_length=1, max_length=8192)
    timezone: TimezoneStr | None = None
    terms_accepted: bool = True

    @field_validator("terms_accepted")
    @classmethod
    def ensure_terms_accepted(cls, value: bool) -> bool:
        """Require acceptance of Terms of Use and Privacy Policy."""
        if not value:
            raise ValueError("Terms of Use and Privacy Policy must be accepted.")
        return value


class EmailSignupRequest(BaseModel):
    """Request body for POST /v1/auth/email/signup."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress
    password: str = Field(min_length=8, max_length=128)
    display_name: OptionalDisplayName = None
    timezone: TimezoneStr | None = None
    terms_accepted: bool = True

    @field_validator("password")
    @classmethod
    def ensure_non_blank_password(cls, value: str) -> str:
        """Reject whitespace-only passwords while preserving spaces inside passphrases."""
        if not value.strip():
            raise ValueError("Password must not be blank.")
        return value

    @field_validator("terms_accepted")
    @classmethod
    def ensure_terms_accepted(cls, value: bool) -> bool:
        """Require acceptance of Terms of Use and Privacy Policy during signup."""
        if not value:
            raise ValueError("Terms of Use and Privacy Policy must be accepted.")
        return value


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


AuthMethodName = Literal["email", "google", "apple"]


class AuthMethodsResponse(BaseModel):
    """Response body listing login methods currently linked to an account (RF-05)."""

    methods: list[AuthMethodName]


class EmailLinkRequest(BaseModel):
    """Request body for linking email/password to an existing account (RF-05)."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def ensure_non_blank_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password must not be blank.")
        return value


class PasswordResetRequest(BaseModel):
    """Request body for initiating password recovery (RF-05)."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress


class PasswordResetRequestResponse(BaseModel):
    """Generic acknowledgement avoiding email enumeration (RF-05)."""

    accepted: bool = True


class PasswordResetConfirmRequest(BaseModel):
    """Request body for completing password recovery with a one-time token (RF-05)."""

    model_config = ConfigDict(extra="forbid")

    token: NonEmptyStr = Field(min_length=1, max_length=512)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def ensure_non_blank_new_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password must not be blank.")
        return value


class PasswordResetConfirmResponse(BaseModel):
    """Response body confirming password update (RF-05)."""

    reset: bool = True


EmailOtpPurpose = Literal["login", "signup"]


class EmailOtpRequest(BaseModel):
    """Request body for POST /v1/auth/email/otp/request (RF-01)."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress
    purpose: EmailOtpPurpose = "login"
    locale: Literal["pt-BR", "en"] = "pt-BR"


class EmailOtpRequestResponse(BaseModel):
    """Response body confirming an OTP email was queued (RF-01)."""

    sent: bool = True
    expires_in_seconds: int = Field(gt=0)


class EmailOtpVerifyRequest(BaseModel):
    """Request body for POST /v1/auth/email/otp/verify (RF-01)."""

    model_config = ConfigDict(extra="forbid")

    email: EmailAddress
    code: str = Field(min_length=6, max_length=6)
    purpose: EmailOtpPurpose = "login"
    display_name: OptionalDisplayName = None
    timezone: TimezoneStr | None = None
    terms_accepted: bool = False

    @field_validator("code")
    @classmethod
    def ensure_six_digits(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) != 6 or not cleaned.isdigit():
            raise ValueError("Verification code must be exactly 6 digits.")
        return cleaned
