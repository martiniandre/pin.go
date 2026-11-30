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
    redis_url: str = "redis://localhost:6379/0"

    jwt_secret_key: str = "dev-only-change-in-production-min-32-bytes"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30

    goal_max_ml: int = 4000
    cors_origins: list[str] = ["*"]


settings = Settings()
