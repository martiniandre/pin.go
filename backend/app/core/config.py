from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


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
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return "postgresql+asyncpg://" + value.removeprefix("postgres://")
            if value.startswith("postgresql://"):
                return "postgresql+asyncpg://" + value.removeprefix("postgresql://")
        return value

    redis_url: str = "redis://localhost:6379/0"

    jwt_secret_key: str = "dev-only-change-in-production-min-32-bytes"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30
    email_verification_token_expire_hours: int = 24

    login_rate_limit_max_attempts: int = 5
    login_rate_limit_window_seconds: int = 900
    water_rate_limit_max_attempts: int = 20
    water_rate_limit_window_seconds: int = 60

    default_timezone: str = "America/Sao_Paulo"
    apple_client_id: str | None = None
    google_client_id: str | None = None

    resend_api_key: str | None = None
    resend_from_email: str = "pin.go <no-reply@pingo.app>"
    expo_access_token: str | None = None
    revenuecat_api_key: str | None = None
    revenuecat_webhook_secret: str | None = None

    goal_max_ml: int = 4000
    cors_origins: list[str] = ["*"]

    posthog_api_key: str | None = None
    posthog_host: str = "https://us.i.posthog.com"
    sentry_dsn: str | None = None
    admin_api_key: str | None = None
    analytics_hash_salt: str = "dev-analytics-salt-change-in-prod"


settings = Settings()
