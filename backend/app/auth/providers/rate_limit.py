import math
import time
from collections import defaultdict, deque
from collections.abc import Callable
from urllib.parse import urlsplit

from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger

logger = get_logger("auth.rate_limit")


def is_external_redis_configured(redis_url: str | None) -> bool:
    """Return True when redis_url targets a non-local Redis server."""
    if not redis_url or not redis_url.strip():
        return False
    host = (urlsplit(redis_url.strip()).hostname or "").lower()
    return bool(host) and host not in {"localhost", "127.0.0.1", "::1"}


class InMemoryRateLimiter:
    """Sliding-window rate limiter suitable for tests and single-process dev."""

    def __init__(
        self,
        *,
        max_attempts: int = 5,
        window_seconds: int = 900,
        clock: Callable[[], float] | None = None,
    ) -> None:
        self._max_attempts = max_attempts
        self._window_seconds = window_seconds
        self._clock = clock or time.monotonic
        self._attempts: dict[str, deque[float]] = defaultdict(deque)

    async def check_and_increment(self, key: str) -> None:
        now = self._clock()
        cutoff = now - self._window_seconds
        bucket = self._attempts[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self._max_attempts:
            retry_after = max(1, math.ceil((bucket[0] + self._window_seconds) - now))
            raise AppError(
                ErrorCode.RATE_LIMITED,
                headers={"Retry-After": str(retry_after)},
            )

        bucket.append(now)

    async def reset(self, key: str) -> None:
        self._attempts.pop(key, None)


class RedisRateLimiter:
    """Redis-backed fixed-window rate limiter for multi-worker production."""

    def __init__(
        self,
        redis_client: Redis,
        *,
        max_attempts: int = 5,
        window_seconds: int = 900,
    ) -> None:
        self._redis = redis_client
        self._max_attempts = max_attempts
        self._window_seconds = window_seconds
        self._fallback = InMemoryRateLimiter(
            max_attempts=max_attempts,
            window_seconds=window_seconds,
        )

    async def check_and_increment(self, key: str) -> None:
        try:
            count = await self._redis.incr(key)
            if count == 1:
                await self._redis.expire(key, self._window_seconds)
            if count > self._max_attempts:
                ttl = await self._redis.ttl(key)
                retry_after = max(1, int(ttl) if ttl and ttl > 0 else self._window_seconds)
                raise AppError(
                    ErrorCode.RATE_LIMITED,
                    headers={"Retry-After": str(retry_after)},
                )
        except (RedisError, OSError):
            logger.warning("rate_limit.redis_unavailable_fallback")
            await self._fallback.check_and_increment(key)

    async def reset(self, key: str) -> None:
        try:
            await self._redis.delete(key)
        except (RedisError, OSError):
            await self._fallback.reset(key)
