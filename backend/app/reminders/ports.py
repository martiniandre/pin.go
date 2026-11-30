from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class PushMessage:
    """Outgoing push notification payload."""

    to_token: str
    title: str
    body: str
    data: dict[str, str] | None = None


@dataclass(frozen=True, slots=True)
class PushDeliveryResult:
    """Result of delivering a single push notification."""

    to_token: str
    ok: bool
    error: str | None = None


class PushProviderPort(Protocol):
    """Port for sending batches of push notifications."""

    async def send_batch(self, messages: list[PushMessage]) -> list[PushDeliveryResult]: ...
