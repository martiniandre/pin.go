from functools import lru_cache

from app.core.config import settings
from app.reminders.ports import PushProviderPort, WeatherProviderPort
from app.reminders.providers import (
    ExpoPushProvider,
    FakePushProvider,
    FakeWeatherProvider,
    OpenMeteoWeatherProvider,
)


@lru_cache(maxsize=1)
def _default_push_provider() -> PushProviderPort:
    if settings.app_env in {"development", "test"}:
        return FakePushProvider()
    return ExpoPushProvider(access_token=settings.expo_access_token)


@lru_cache(maxsize=1)
def _default_weather_provider() -> WeatherProviderPort:
    if settings.app_env in {"development", "test"}:
        return FakeWeatherProvider()
    return OpenMeteoWeatherProvider()


def get_push_provider() -> PushProviderPort:
    """FastAPI/worker provider factory for dispatching push notifications."""
    return _default_push_provider()


def get_weather_provider() -> WeatherProviderPort:
    """Worker provider factory for city-level weather lookups (RF-44, RF-47)."""
    return _default_weather_provider()
