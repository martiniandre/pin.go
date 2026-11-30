from app.reminders.ports import PushDeliveryResult, PushMessage


class FakePushProvider:
    """In-memory push provider capturing sent messages for tests and local dev."""

    def __init__(self) -> None:
        self.sent_messages: list[PushMessage] = []

    async def send_batch(self, messages: list[PushMessage]) -> list[PushDeliveryResult]:
        self.sent_messages.extend(messages)
        return [PushDeliveryResult(to_token=msg.to_token, ok=True) for msg in messages]
