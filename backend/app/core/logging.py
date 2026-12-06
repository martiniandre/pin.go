import json
import logging
from datetime import UTC, datetime
from typing import Final

_RESERVED_LOG_RECORD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "args",
        "asctime",
        "created",
        "exc_info",
        "exc_text",
        "filename",
        "funcName",
        "levelname",
        "levelno",
        "lineno",
        "module",
        "msecs",
        "message",
        "msg",
        "name",
        "pathname",
        "process",
        "processName",
        "relativeCreated",
        "stack_info",
        "thread",
        "threadName",
        "taskName",
    }
)

_SENSITIVE_LOG_KEYS: Final[frozenset[str]] = frozenset(
    {
        "email",
        "to_email",
        "display_name",
        "name",
        "password",
        "new_password",
        "password_hash",
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "reset_token",
        "receipt_token",
        "authorization",
        "x_admin_key",
        "api_key",
        "secret",
        "provider_subject",
        "city",
        "latitude",
        "longitude",
        "volume_ml",
        "total_ml",
    }
)


def _redact_value(value: object) -> object:
    """Recursively remove sensitive keys from structured log extra values."""
    if isinstance(value, dict):
        return {
            str(k): _redact_value(v)
            for k, v in value.items()
            if str(k).lower() not in _SENSITIVE_LOG_KEYS
        }
    if isinstance(value, list):
        return [_redact_value(item) for item in value]
    return value


class StructuredJsonFormatter(logging.Formatter):
    """Format log records as single-line JSON without PII fields (RNF-22)."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.now(tz=UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "event": record.getMessage(),
        }
        for key, value in record.__dict__.items():
            if key in _RESERVED_LOG_RECORD_KEYS or key.startswith("_"):
                continue
            if key.lower() in _SENSITIVE_LOG_KEYS:
                continue
            payload[key] = _redact_value(value)
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str, ensure_ascii=True)


def configure_logging() -> None:
    """Configure the application logger with structured PII-free formatting."""
    app_logger = logging.getLogger("pingo")
    if app_logger.handlers:
        return
    handler = logging.StreamHandler()
    handler.setFormatter(StructuredJsonFormatter())
    app_logger.addHandler(handler)
    app_logger.setLevel(logging.INFO)
    app_logger.propagate = False


def get_logger(name: str) -> logging.Logger:
    """Return a child logger under the pingo namespace."""
    return logging.getLogger(f"pingo.{name}")
