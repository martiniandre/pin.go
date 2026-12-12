import re
from dataclasses import dataclass

import httpx

from app.core.logging import get_logger

logger = get_logger("auth.email")

RESEND_API_URL = "https://api.resend.com/emails"
_CONTROL_CHARS_RE = re.compile(r"[\r\n\x00-\x1f\x7f]")


def _sanitize_display_name(display_name: str | None) -> str | None:
    if not display_name:
        return None
    cleaned = _CONTROL_CHARS_RE.sub("", display_name).strip()[:80]
    return cleaned or None


@dataclass(frozen=True, slots=True)
class SentVerificationEmail:
    """In-memory record of a verification email emitted by FakeEmailSender."""

    to_email: str
    token: str
    display_name: str | None


class FakeEmailSender:
    """Fake email sender storing outgoing auth messages in memory."""

    def __init__(self) -> None:
        self.sent_emails: list[SentVerificationEmail] = []
        self.sent_reset_emails: list[SentVerificationEmail] = []
        self.sent_otp_codes: list[SentVerificationEmail] = []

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

    async def send_password_reset_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        self.sent_reset_emails.append(
            SentVerificationEmail(
                to_email=to_email,
                token=token,
                display_name=display_name,
            )
        )

    async def send_otp_code(
        self,
        *,
        to_email: str,
        code: str,
        purpose: str,
        locale: str = "pt-BR",
    ) -> None:
        _ = locale
        self.sent_otp_codes.append(
            SentVerificationEmail(
                to_email=to_email,
                token=code,
                display_name=purpose,
            )
        )


class LoggingEmailSender:
    """Fallback email sender that emits PII-free audit logs when no provider key is set."""

    async def send_verification_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        _ = (to_email, token, display_name)
        logger.info("auth.verification_email.queued")

    async def send_password_reset_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        _ = (to_email, token, display_name)
        logger.info("auth.password_reset_email.queued")

    async def send_otp_code(
        self,
        *,
        to_email: str,
        code: str,
        purpose: str,
        locale: str = "pt-BR",
    ) -> None:
        _ = (to_email, code, purpose, locale)
        logger.info("auth.otp_email.queued")


class ResendEmailSender:
    """Production email adapter delivering verification codes via Resend REST API (RF-01)."""

    def __init__(
        self,
        *,
        api_key: str,
        from_email: str = "pin.go <no-reply@pingo.app>",
        endpoint: str = RESEND_API_URL,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._from_email = from_email
        self._endpoint = endpoint
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def send_verification_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        safe_name = _sanitize_display_name(display_name)
        greeting = f"Olá, {safe_name}!" if safe_name else "Olá!"
        text_body = (
            f"{greeting}\n\n"
            f"Use este código no pin.go para confirmar o seu e-mail:\n\n"
            f"{token}\n\n"
            "Se você não criou uma conta no pin.go, basta ignorar esta mensagem."
        )
        payload = {
            "from": self._from_email,
            "to": [to_email],
            "subject": "Confirme seu e-mail no pin.go",
            "text": text_body,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post(self._endpoint, json=payload, headers=headers)
                response.raise_for_status()
            logger.info("auth.verification_email.sent")
        except httpx.HTTPError as exc:
            logger.warning(
                "auth.verification_email.failed",
                extra={"error_type": type(exc).__name__},
            )

    async def send_password_reset_email(
        self,
        *,
        to_email: str,
        token: str,
        display_name: str | None,
    ) -> None:
        safe_name = _sanitize_display_name(display_name)
        greeting = f"Olá, {safe_name}!" if safe_name else "Olá!"
        text_body = (
            f"{greeting}\n\n"
            f"Use este código no pin.go para definir uma nova senha (válido por 30 minutos):\n\n"
            f"{token}\n\n"
            "Se você não pediu para recuperar sua senha, basta ignorar esta mensagem."
        )
        payload = {
            "from": self._from_email,
            "to": [to_email],
            "subject": "Código para recuperar sua senha no pin.go",
            "text": text_body,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post(self._endpoint, json=payload, headers=headers)
                response.raise_for_status()
            logger.info("auth.password_reset_email.sent")
        except httpx.HTTPError as exc:
            logger.warning(
                "auth.password_reset_email.failed",
                extra={"error_type": type(exc).__name__},
            )

    async def send_otp_code(
        self,
        *,
        to_email: str,
        code: str,
        purpose: str,
        locale: str = "pt-BR",
    ) -> None:
        is_english = locale.lower().startswith("en")
        if is_english:
            action_label = "create your account" if purpose == "signup" else "sign in"
            subject = f"{code} is your pin.go access code"
            text_body = (
                "Hi!\n\n"
                f"Use the code below to {action_label} on pin.go (valid for 10 minutes):\n\n"
                f"{code}\n\n"
                "If you didn't request this code, you can safely ignore this email."
            )
        else:
            action_label = "criar sua conta" if purpose == "signup" else "entrar"
            subject = f"{code} é o seu código de acesso no pin.go"
            text_body = (
                "Olá!\n\n"
                f"Use o código abaixo para {action_label} no pin.go (válido por 10 minutos):\n\n"
                f"{code}\n\n"
                "Se você não pediu este código, basta ignorar este e-mail."
            )
        payload = {
            "from": self._from_email,
            "to": [to_email],
            "subject": subject,
            "text": text_body,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post(self._endpoint, json=payload, headers=headers)
                response.raise_for_status()
            logger.info("auth.otp_email.sent")
        except httpx.HTTPError as exc:
            logger.warning(
                "auth.otp_email.failed",
                extra={"error_type": type(exc).__name__},
            )
