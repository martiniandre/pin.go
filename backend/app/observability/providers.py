from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.logging import get_logger
from app.observability.ports import AnalyticsProviderPort, ErrorReporterPort, sanitize_properties

logger = get_logger("observability")


@dataclass(frozen=True)
class RecordedAnalyticsEvent:
    distinct_id: str
    event: str
    properties: dict[str, Any]


@dataclass(frozen=True)
class RecordedError:
    exception_type: str
    context: dict[str, Any]


class FakeAnalyticsProvider(AnalyticsProviderPort):
    """In-memory analytics adapter used in tests."""

    def __init__(self) -> None:
        self.events: list[RecordedAnalyticsEvent] = []

    async def capture(
        self,
        *,
        distinct_id: str,
        event: str,
        properties: Mapping[str, Any] | None = None,
    ) -> None:
        self.events.append(
            RecordedAnalyticsEvent(
                distinct_id=distinct_id,
                event=event,
                properties=sanitize_properties(properties),
            )
        )


class FakeErrorReporter(ErrorReporterPort):
    """In-memory error reporter adapter used in tests."""

    def __init__(self) -> None:
        self.errors: list[RecordedError] = []

    async def capture_exception(
        self,
        exc: BaseException,
        *,
        context: Mapping[str, Any] | None = None,
    ) -> None:
        self.errors.append(
            RecordedError(
                exception_type=type(exc).__name__,
                context=sanitize_properties(context),
            )
        )


class PostHogAnalyticsProvider(AnalyticsProviderPort):
    """PostHog HTTP capture adapter with strict PII scrubbing (RF-90, RNF-22)."""

    def __init__(self, *, api_key: str | None, host: str) -> None:
        self._api_key = api_key
        self._endpoint = f"{host.rstrip('/')}/capture/"

    async def capture(
        self,
        *,
        distinct_id: str,
        event: str,
        properties: Mapping[str, Any] | None = None,
    ) -> None:
        clean_props = sanitize_properties(properties)
        if not self._api_key:
            return
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                await client.post(
                    self._endpoint,
                    json={
                        "api_key": self._api_key,
                        "event": event,
                        "distinct_id": distinct_id,
                        "properties": clean_props,
                    },
                )
        except httpx.HTTPError:
            logger.warning("observability.posthog_delivery_failed", extra={"event": event})


class SentryErrorReporter(ErrorReporterPort):
    """PII-safe error reporter logging structured events and ready for Sentry SDK wiring."""

    def __init__(self, *, dsn: str | None) -> None:
        self._dsn = dsn

    async def capture_exception(
        self,
        exc: BaseException,
        *,
        context: Mapping[str, Any] | None = None,
    ) -> None:
        clean_context = sanitize_properties(context)
        logger.error(
            "observability.exception_captured",
            extra={
                "exception_type": type(exc).__name__,
                "sentry_configured": bool(self._dsn),
                **clean_context,
            },
        )
