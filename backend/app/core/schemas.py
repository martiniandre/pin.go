import re
from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AfterValidator, BeforeValidator, Field, PlainSerializer, WithJsonSchema

_TIMEZONE_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_+-]*(?:/[A-Za-z0-9_+-]+)*$")


def strip_non_empty(value: Any) -> Any:
    """Strip surrounding whitespace from strings and reject blank values."""
    if not isinstance(value, str):
        return value
    stripped = value.strip()
    if not stripped:
        raise ValueError("Value must not be blank.")
    return stripped


def normalize_optional_text(value: Any) -> Any:
    """Strip optional strings and convert blank strings to None."""
    if not isinstance(value, str):
        return value
    stripped = value.strip()
    return stripped or None


def validate_email_address(value: str) -> str:
    """Validate and normalize an email address without extra runtime dependencies."""
    normalized = value.strip().lower()
    if not (3 <= len(normalized) <= 254):
        raise ValueError("Email address length must be between 3 and 254 characters.")
    if any(ch.isspace() for ch in normalized):
        raise ValueError("Email address must not contain whitespace.")
    if normalized.count("@") != 1:
        raise ValueError("Email address must contain a single '@' character.")

    local, domain = normalized.split("@")
    if (
        not local
        or len(local) > 64
        or local.startswith(".")
        or local.endswith(".")
        or ".." in local
    ):
        raise ValueError("Invalid email local part.")
    if (
        not domain
        or "." not in domain
        or domain.startswith(".")
        or domain.endswith(".")
        or ".." in domain
    ):
        raise ValueError("Invalid email domain.")

    labels = domain.split(".")
    if any(not label or label.startswith("-") or label.endswith("-") for label in labels):
        raise ValueError("Invalid email domain label.")

    return normalized


def validate_iana_timezone(value: str) -> str:
    """Validate an IANA timezone identifier against tzdata."""
    stripped = value.strip()
    if not stripped or len(stripped) > 64 or not _TIMEZONE_PATTERN.fullmatch(stripped):
        raise ValueError("Invalid IANA timezone identifier.")
    try:
        ZoneInfo(stripped)
    except ZoneInfoNotFoundError as exc:
        raise ValueError("Unknown IANA timezone identifier.") from exc
    return stripped


EmailAddress = Annotated[
    str,
    AfterValidator(validate_email_address),
    WithJsonSchema({"type": "string", "format": "email", "maxLength": 254}),
]

TimezoneStr = Annotated[
    str,
    AfterValidator(validate_iana_timezone),
    WithJsonSchema({"type": "string", "maxLength": 64, "example": "America/Sao_Paulo"}),
]

NonEmptyStr = Annotated[str, BeforeValidator(strip_non_empty)]


def coerce_uuid_to_str(value: Any) -> Any:
    """Convert UUID instances (e.g. from SQLAlchemy ORM models) into strings."""
    if isinstance(value, UUID):
        return str(value)
    return value


UUIDStr = Annotated[str, BeforeValidator(coerce_uuid_to_str)]

OptionalDisplayName = Annotated[
    Annotated[str, Field(min_length=1, max_length=80)] | None,
    BeforeValidator(normalize_optional_text),
]


def ensure_utc_datetime(value: datetime) -> datetime:
    """Normalize any naive or offset-aware datetime to timezone-aware UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def serialize_utc_datetime(value: datetime) -> str:
    """Serialize datetimes strictly as ISO-8601 UTC with trailing 'Z'."""
    return ensure_utc_datetime(value).isoformat().replace("+00:00", "Z")


UTCDateTimeField = Annotated[
    datetime,
    AfterValidator(ensure_utc_datetime),
    PlainSerializer(serialize_utc_datetime, return_type=str, when_used="json"),
]
