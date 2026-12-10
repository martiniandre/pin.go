from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.ports import RateLimiterPort
from app.auth.providers import InMemoryRateLimiter, RedisRateLimiter
from app.auth.providers.rate_limit import is_external_redis_configured
from app.core.config import settings
from app.core.database import get_db
from app.water.service import WaterService


@lru_cache(maxsize=1)
def _default_water_rate_limiter() -> RateLimiterPort:
    if settings.app_env in {"development", "test"} or not is_external_redis_configured(
        settings.redis_url
    ):
        return InMemoryRateLimiter(
            max_attempts=settings.water_rate_limit_max_attempts,
            window_seconds=settings.water_rate_limit_window_seconds,
        )
    redis_client = Redis.from_url(settings.redis_url)
    return RedisRateLimiter(
        redis_client,
        max_attempts=settings.water_rate_limit_max_attempts,
        window_seconds=settings.water_rate_limit_window_seconds,
    )


def get_water_rate_limiter() -> RateLimiterPort:
    """FastAPI dependency returning the water-logging rate limiter."""
    return _default_water_rate_limiter()


def get_water_service(
    db: Annotated[AsyncSession, Depends(get_db)],
    rate_limiter: Annotated[RateLimiterPort, Depends(get_water_rate_limiter)],
) -> WaterService:
    """FastAPI dependency constructing a WaterService for the current request."""
    return WaterService(session=db, rate_limiter=rate_limiter)
