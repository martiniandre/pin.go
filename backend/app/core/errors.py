from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class ErrorCode(StrEnum):
    """Stable machine-readable error codes returned by the API."""

    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    EMAIL_ALREADY_EXISTS = "EMAIL_ALREADY_EXISTS"
    INVALID_OAUTH_TOKEN = "INVALID_OAUTH_TOKEN"
    INVALID_VERIFICATION_TOKEN = "INVALID_VERIFICATION_TOKEN"
    INVALID_REFRESH_TOKEN = "INVALID_REFRESH_TOKEN"
    RATE_LIMITED = "RATE_LIMITED"
    ACCOUNT_DELETED = "ACCOUNT_DELETED"
    MISSING_REQUIRED_CONSENTS = "MISSING_REQUIRED_CONSENTS"
    UNAUTHORIZED = "UNAUTHORIZED"
    VALIDATION_ERROR = "VALIDATION_ERROR"


DEFAULT_ERROR_STATUS_CODES: dict[ErrorCode, int] = {
    ErrorCode.INVALID_CREDENTIALS: 401,
    ErrorCode.EMAIL_ALREADY_EXISTS: 409,
    ErrorCode.INVALID_OAUTH_TOKEN: 401,
    ErrorCode.INVALID_VERIFICATION_TOKEN: 400,
    ErrorCode.INVALID_REFRESH_TOKEN: 401,
    ErrorCode.RATE_LIMITED: 429,
    ErrorCode.ACCOUNT_DELETED: 403,
    ErrorCode.MISSING_REQUIRED_CONSENTS: 403,
    ErrorCode.UNAUTHORIZED: 401,
    ErrorCode.VALIDATION_ERROR: 422,
}

DEFAULT_ERROR_MESSAGES: dict[ErrorCode, str] = {
    ErrorCode.INVALID_CREDENTIALS: "Invalid email or password.",
    ErrorCode.EMAIL_ALREADY_EXISTS: "An account with this email already exists.",
    ErrorCode.INVALID_OAUTH_TOKEN: "Invalid or expired OAuth token.",
    ErrorCode.INVALID_VERIFICATION_TOKEN: "Invalid or expired email verification token.",
    ErrorCode.INVALID_REFRESH_TOKEN: "Invalid, expired, or revoked refresh token.",
    ErrorCode.RATE_LIMITED: "Too many requests. Please try again later.",
    ErrorCode.ACCOUNT_DELETED: "This account has been permanently deleted.",
    ErrorCode.MISSING_REQUIRED_CONSENTS: (
        "Required privacy and hydration data consents are missing."
    ),
    ErrorCode.UNAUTHORIZED: "Authentication credentials were missing or invalid.",
    ErrorCode.VALIDATION_ERROR: "Request validation failed.",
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
