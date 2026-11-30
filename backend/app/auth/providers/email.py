from dataclasses import dataclass

from app.core.logging import get_logger

logger = get_logger("auth.email")


@dataclass(frozen=True, slots=True)
class SentVerificationEmail:
    """In-memory record of a verification email emitted by FakeEmailSender."""

    to_email: str
    token: str
    display_name: str | None


class FakeEmailSender:
    """Fake email sender storing outgoing verification messages in memory."""

    def __init__(self) -> None:
        self.sent_emails: list[SentVerificationEmail] = []

    async def send_verification_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        self.sent_emails.append(
            SentVerificationEmail(
                to_email=to_email,
                token=token,
                display_name=display_name,
            )
        )


class LoggingEmailSender:
    """Production email sender placeholder that emits PII-free audit logs."""

    async def send_verification_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        _ = (to_email, token, display_name)
        logger.info("auth.verification_email.queued")
