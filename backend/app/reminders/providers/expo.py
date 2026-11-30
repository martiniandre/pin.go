import httpx

from app.core.logging import get_logger
from app.reminders.ports import PushDeliveryResult, PushMessage

logger = get_logger("reminders.expo")

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


class ExpoPushProvider:
    """Production push provider dispatching notifications via Expo Push API."""

    def __init__(
        self,
        *,
        endpoint: str = EXPO_PUSH_URL,
        access_token: str | None = None,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._endpoint = endpoint
        self._access_token = access_token
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def send_batch(self, messages: list[PushMessage]) -> list[PushDeliveryResult]:
        if not messages:
            return []

        payload = [
            {
                "to": msg.to_token,
                "title": msg.title,
                "body": msg.body,
                "sound": "default",
                "data": msg.data or {},
            }
            for msg in messages
        ]

        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if self._access_token:
            headers["Authorization"] = f"Bearer {self._access_token}"

        try:
            async with httpx.AsyncClient(
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post(
                    self._endpoint,
                    json=payload,
                    headers=headers,
                )
                response.raise_for_status()
                body = response.json()
        except httpx.HTTPError as exc:
            logger.warning(
                "reminders.expo_push.failed",
                extra={"batch_size": len(messages), "error_type": type(exc).__name__},
            )
            return [
                PushDeliveryResult(to_token=msg.to_token, ok=False, error="http_error")
                for msg in messages
            ]

        tickets = body.get("data", []) if isinstance(body, dict) else []
        results: list[PushDeliveryResult] = []
        success_count = 0
        for idx, msg in enumerate(messages):
            ticket = tickets[idx] if idx < len(tickets) and isinstance(tickets[idx], dict) else {}
            ok = ticket.get("status") == "ok"
            if ok:
                success_count += 1
            results.append(
                PushDeliveryResult(
                    to_token=msg.to_token,
                    ok=ok,
                    error=None if ok else str(ticket.get("message", "expo_error")),
                )
            )

        logger.info(
            "reminders.expo_push.dispatched",
            extra={
                "batch_size": len(messages),
                "success_count": success_count,
                "failure_count": len(messages) - success_count,
            },
        )
        return results
