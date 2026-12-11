from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class ErrorCode(StrEnum):
    """Stable machine-readable error codes returned by the API."""

    # Phase 1: Auth, Account, Consents
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    EMAIL_ALREADY_EXISTS = "EMAIL_ALREADY_EXISTS"
    INVALID_OAUTH_TOKEN = "INVALID_OAUTH_TOKEN"
    INVALID_REFRESH_TOKEN = "INVALID_REFRESH_TOKEN"
    INVALID_RESET_TOKEN = "INVALID_RESET_TOKEN"
    INVALID_OTP_CODE = "INVALID_OTP_CODE"
    PROVIDER_ALREADY_LINKED = "PROVIDER_ALREADY_LINKED"
    RATE_LIMITED = "RATE_LIMITED"
    ACCOUNT_DELETED = "ACCOUNT_DELETED"
    MISSING_REQUIRED_CONSENTS = "MISSING_REQUIRED_CONSENTS"
    UNAUTHORIZED = "UNAUTHORIZED"
    VALIDATION_ERROR = "VALIDATION_ERROR"

    # Phase 2: Pet, Water Logs, Daily Goal
    FUTURE_DATE = "FUTURE_DATE"
    RETRO_LIMIT = "RETRO_LIMIT"
    GOAL_ABOVE_CAP = "GOAL_ABOVE_CAP"
    GOAL_BELOW_MIN = "GOAL_BELOW_MIN"
    WATER_LOG_NOT_FOUND = "WATER_LOG_NOT_FOUND"
    PET_NOT_FOUND = "PET_NOT_FOUND"

    # Phase 3 / Premium gating
    PREMIUM_REQUIRED = "PREMIUM_REQUIRED"

    # Phase 4: Reminders
    REMINDER_LIMIT_EXCEEDED = "REMINDER_LIMIT_EXCEEDED"


DEFAULT_ERROR_STATUS_CODES: dict[ErrorCode, int] = {
    ErrorCode.INVALID_CREDENTIALS: 401,
    ErrorCode.EMAIL_ALREADY_EXISTS: 409,
    ErrorCode.INVALID_OAUTH_TOKEN: 401,
    ErrorCode.INVALID_REFRESH_TOKEN: 401,
    ErrorCode.INVALID_RESET_TOKEN: 400,
    ErrorCode.INVALID_OTP_CODE: 401,
    ErrorCode.PROVIDER_ALREADY_LINKED: 409,
    ErrorCode.RATE_LIMITED: 429,
    ErrorCode.ACCOUNT_DELETED: 403,
    ErrorCode.MISSING_REQUIRED_CONSENTS: 403,
    ErrorCode.UNAUTHORIZED: 401,
    ErrorCode.VALIDATION_ERROR: 422,
    ErrorCode.FUTURE_DATE: 422,
    ErrorCode.RETRO_LIMIT: 422,
    ErrorCode.GOAL_ABOVE_CAP: 422,
    ErrorCode.GOAL_BELOW_MIN: 422,
    ErrorCode.WATER_LOG_NOT_FOUND: 404,
    ErrorCode.PET_NOT_FOUND: 404,
    ErrorCode.PREMIUM_REQUIRED: 403,
    ErrorCode.REMINDER_LIMIT_EXCEEDED: 422,
}

DEFAULT_ERROR_MESSAGES: dict[ErrorCode, str] = {
    ErrorCode.INVALID_CREDENTIALS: "Invalid email or password.",
    ErrorCode.EMAIL_ALREADY_EXISTS: "An account with this email already exists.",
    ErrorCode.INVALID_OAUTH_TOKEN: "Invalid or expired OAuth token.",
    ErrorCode.INVALID_REFRESH_TOKEN: "Invalid, expired, or revoked refresh token.",
    ErrorCode.INVALID_RESET_TOKEN: "Invalid or expired password reset code.",
    ErrorCode.INVALID_OTP_CODE: "Invalid or expired verification code.",
    ErrorCode.PROVIDER_ALREADY_LINKED: "This login method is already linked to another account.",
    ErrorCode.RATE_LIMITED: "Too many requests. Please try again later.",
    ErrorCode.ACCOUNT_DELETED: "This account has been permanently deleted.",
    ErrorCode.MISSING_REQUIRED_CONSENTS: (
        "Required privacy and hydration data consents are missing."
    ),
    ErrorCode.UNAUTHORIZED: "Authentication credentials were missing or invalid.",
    ErrorCode.VALIDATION_ERROR: "Request validation failed.",
    ErrorCode.FUTURE_DATE: "Logged timestamp cannot be in the future.",
    ErrorCode.RETRO_LIMIT: "Retroactive logs are only allowed for today or yesterday.",
    ErrorCode.GOAL_ABOVE_CAP: "Daily hydration goal exceeds the safety cap.",
    ErrorCode.GOAL_BELOW_MIN: "Daily hydration goal is below the minimum allowed.",
    ErrorCode.WATER_LOG_NOT_FOUND: "Water log not found.",
    ErrorCode.PET_NOT_FOUND: "Pet not found.",
    ErrorCode.PREMIUM_REQUIRED: "This feature requires an active Premium subscription.",
    ErrorCode.REMINDER_LIMIT_EXCEEDED: "Reminder schedule exceeds the maximum allowed per day.",
}


class ErrorResponse(BaseModel):
    """Standard API error envelope."""

    model_config = ConfigDict(from_attributes=True)

    code: ErrorCode
    message: str


class AppError(Exception):
    """Application exception mapped to a standard API error response."""

    def __init__(
        self,
        code: ErrorCode,
        message: str | None = None,
        status_code: int | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.code = code
        self.message = message or DEFAULT_ERROR_MESSAGES[code]
        self.status_code = (
            status_code if status_code is not None else DEFAULT_ERROR_STATUS_CODES[code]
        )
        self.headers = headers
        super().__init__(self.message)

    def to_response(self) -> ErrorResponse:
        """Build the serialized API error payload."""
        return ErrorResponse(code=self.code, message=self.message)
