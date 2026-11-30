import hashlib
from collections.abc import Mapping
from typing import Any, Protocol

FORBIDDEN_ANALYTICS_KEYS = frozenset(
    {
        "email",
        "display_name",
        "name",
        "user_name",
        "password",
        "password_hash",
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "volume_ml",
        "total_ml",
        "city",
        "latitude",
        "longitude",
        "ip",
        "ip_address",
    }
)


def anonymize_user_id(user_id: str, salt: str) -> str:
    """Return a deterministic non-reversible anonymous ID for aggregate analytics (RNF-22)."""
    return hashlib.sha256(f"{salt}:{user_id}".encode()).hexdigest()[:32]


def sanitize_properties(properties: Mapping[str, Any] | None) -> dict[str, Any]:
    """Strip PII and per-user hydration volume fields before sending to analytics/error tools."""
    if not properties:
        return {}
    return {
        key: value
        for key, value in properties.items()
        if key.lower() not in FORBIDDEN_ANALYTICS_KEYS
    }


class AnalyticsProviderPort(Protocol):
    """Port for anonymized product analytics (RF-90, RNF-22)."""

    async def capture(
        self,
        *,
        distinct_id: str,
        event: str,
        properties: Mapping[str, Any] | None = None,
    ) -> None: ...


class ErrorReporterPort(Protocol):
    """Port for PII-free error reporting (RNF-22)."""

    async def capture_exception(
        self,
        exc: BaseException,
        *,
        context: Mapping[str, Any] | None = None,
    ) -> None: ...
