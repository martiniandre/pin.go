from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_JWT_SECRET = "dev-only-change-in-production-min-32-bytes"
_DEV_ANALYTICS_SALT = "dev-analytics-salt-change-in-prod"
_MIN_JWT_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "pin.go API"
    app_env: str = "development"
    api_prefix: str = "/v1"

    database_url: str = "postgresql+asyncpg://pingo:pingo@localhost:5432/pingo"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_async_database_url(cls, value: str) -> str:
        if not isinstance(value, str):
            return value
        normalized = value
        if normalized.startswith("postgres://"):
            normalized = "postgresql+asyncpg://" + normalized.removeprefix("postgres://")
        elif normalized.startswith("postgresql://"):
            normalized = "postgresql+asyncpg://" + normalized.removeprefix("postgresql://")

        if normalized.startswith("postgresql+asyncpg://") and "?" in normalized:
            parts = urlsplit(normalized)
            query_items = parse_qsl(parts.query, keep_blank_values=True)
            cleaned: list[tuple[str, str]] = []
            has_ssl = any(k == "ssl" for k, _ in query_items)
            for key, val in query_items:
                if key == "channel_binding":
                    continue
                if key == "sslmode":
                    if not has_ssl and val.lower() in {"require", "verify-ca", "verify-full"}:
                        cleaned.append(("ssl", "require"))
                    continue
                cleaned.append((key, val))
            normalized = urlunsplit(
                (parts.scheme, parts.netloc, parts.path, urlencode(cleaned), parts.fragment)
            )
        return normalized

    redis_url: str = "redis://localhost:6379/0"

    jwt_secret_key: str = _DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30
    email_verification_token_expire_hours: int = 24

    login_rate_limit_max_attempts: int = 5
    login_rate_limit_window_seconds: int = 900
    water_rate_limit_max_attempts: int = 20
    water_rate_limit_window_seconds: int = 60
    ip_rate_limit_enabled: bool = True
    ip_rate_limit_general_max: int = 120
    ip_rate_limit_auth_max: int = 20
    ip_rate_limit_window_seconds: int = 60
    db_command_timeout_seconds: int = 15
    edge_shared_secret: str | None = None

    default_timezone: str = "America/Sao_Paulo"
    apple_client_id: str | None = None
    google_client_id: str | None = None
    review_demo_email: str | None = None
    review_demo_otp: str | None = None

    resend_api_key: str | None = None
    resend_from_email: str = "pin.go <no-reply@pingo.app>"
    expo_access_token: str | None = None
    revenuecat_api_key: str | None = None
    revenuecat_webhook_secret: str | None = None

    goal_max_ml: int = 4000
    cors_origins: list[str] = ["*"]
    max_request_body_bytes: int = 262_144

    posthog_api_key: str | None = None
    posthog_host: str = "https://us.i.posthog.com"
    sentry_dsn: str | None = None
    admin_api_key: str | None = None
    analytics_hash_salt: str = _DEV_ANALYTICS_SALT

    @model_validator(mode="after")
    def _enforce_production_secrets(self) -> "Settings":
        """Fail fast if non-development environments attempt to boot with weak/default secrets."""
        if self.app_env not in {"development", "test"}:
            if (
                self.jwt_secret_key == _DEV_JWT_SECRET
                or len(self.jwt_secret_key) < _MIN_JWT_SECRET_LENGTH
            ):
                raise ValueError(
                    "JWT_SECRET_KEY must be overridden with at least 32 characters in production."
                )
            if (
                self.analytics_hash_salt == _DEV_ANALYTICS_SALT
                or len(self.analytics_hash_salt) < 16
            ):
                raise ValueError(
                    "ANALYTICS_HASH_SALT must be overridden with a strong secret in production."
                )
        return self


settings = Settings()
