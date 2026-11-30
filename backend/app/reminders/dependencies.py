from functools import lru_cache

from app.core.config import settings
from app.reminders.ports import PushProviderPort
from app.reminders.providers import ExpoPushProvider, FakePushProvider


@lru_cache(maxsize=1)
def _default_push_provider() -> PushProviderPort:
    if settings.app_env in {"development", "test"}:
        return FakePushProvider()
    return ExpoPushProvider(access_token=settings.expo_access_token)


def get_push_provider() -> PushProviderPort:
    """FastAPI/worker provider factory for dispatching push notifications."""
    return _default_push_provider()
