import hmac
import math
import time
from collections import OrderedDict, deque
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from app.core.errors import ErrorCode, ErrorResponse
from app.core.logging import get_logger

logger = get_logger("api.security")

_MAX_TRACKED_KEYS = 10_000


def extract_client_ip(request: Request) -> str:
    """Resolve client IP using Fly.io's authoritative Fly-Client-IP header when present.

    Never trusts raw X-Forwarded-For because clients can spoof it directly.
    """
    fly_ip = request.headers.get("fly-client-ip")
    if fly_ip and fly_ip.strip():
        return fly_ip.strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


class IpRateLimitMiddleware(BaseHTTPMiddleware):
    """Memory-bounded sliding-window IP rate limiter + optional edge secret guard."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        api_prefix: str = "/v1",
        general_max: int = 120,
        auth_max: int = 20,
        window_seconds: int = 60,
        edge_shared_secret: str | None = None,
        enabled: bool = True,
        max_tracked_keys: int = _MAX_TRACKED_KEYS,
    ) -> None:
        super().__init__(app)
        self._api_prefix = api_prefix.rstrip("/")
        self._auth_prefix = f"{self._api_prefix}/auth/"
        self._general_max = max(1, general_max)
        self._auth_max = max(1, auth_max)
        self._window_seconds = max(1, window_seconds)
        self._edge_shared_secret = edge_shared_secret
        self._enabled = enabled
        self._max_tracked_keys = max(100, max_tracked_keys)
        self._buckets: OrderedDict[str, deque[float]] = OrderedDict()

    def _check_bucket(self, key: str, limit: int, now: float) -> int | None:
        """Record a request and return Retry-After seconds if rate-limited, else None."""
        cutoff = now - self._window_seconds
        timestamps = self._buckets.get(key)
        if timestamps is None:
            if len(self._buckets) >= self._max_tracked_keys:
                self._evict_oldest(cutoff)
            timestamps = deque()
            self._buckets[key] = timestamps
        else:
            self._buckets.move_to_end(key)

        while timestamps and timestamps[0] <= cutoff:
            timestamps.popleft()

        if len(timestamps) >= limit:
            retry_after = max(1, math.ceil(self._window_seconds - (now - timestamps[0])))
            return retry_after

        timestamps.append(now)
        return None

    def _evict_oldest(self, cutoff: float) -> None:
        """Evict expired entries first, then oldest tracked key to cap memory usage."""
        to_remove: list[str] = []
        for key, dq in self._buckets.items():
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if not dq:
                to_remove.append(key)
            if len(to_remove) >= 64:
                break
        for key in to_remove:
            self._buckets.pop(key, None)
        while len(self._buckets) >= self._max_tracked_keys:
            self._buckets.popitem(last=False)

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        path = request.url.path
        if path == "/health" or request.method == "OPTIONS":
            return await call_next(request)

        if self._edge_shared_secret:
            provided = request.headers.get("x-edge-secret", "")
            if not hmac.compare_digest(provided, self._edge_shared_secret):
                return JSONResponse(
                    status_code=403,
                    content=ErrorResponse(
                        code=ErrorCode.UNAUTHORIZED,
                        message="Direct origin access is forbidden.",
                    ).model_dump(mode="json"),
                )

        if not self._enabled:
            return await call_next(request)

        is_auth_route = path.startswith(self._auth_prefix)
        bucket_name = "auth" if is_auth_route else "general"
        limit = self._auth_max if is_auth_route else self._general_max
        client_ip = extract_client_ip(request)
        retry_after = self._check_bucket(f"{bucket_name}:{client_ip}", limit, time.monotonic())

        if retry_after is not None:
            logger.warning(
                "api.ip_rate_limited",
                extra={"bucket": bucket_name, "path": path, "retry_after": retry_after},
            )
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(retry_after)},
                content=ErrorResponse(
                    code=ErrorCode.RATE_LIMITED,
                    message="Too many requests. Please try again later.",
                ).model_dump(mode="json"),
            )

        return await call_next(request)
