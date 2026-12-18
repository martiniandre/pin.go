from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.middleware.base import BaseHTTPMiddleware

from app.account.router import router as account_router
from app.auth.router import router as auth_router
from app.consent.router import router as consent_router
from app.core.config import settings
from app.core.errors import AppError, ErrorCode, ErrorResponse
from app.core.logging import configure_logging, get_logger
from app.core.rate_limit_middleware import IpRateLimitMiddleware
from app.export.router import router as export_router
from app.goal.router import router as goal_router
from app.legal.router import router as legal_router
from app.observability.router import admin_router, flags_router
from app.pet.router import router as pet_router
from app.reminders.router import push_tokens_router, reminders_router
from app.subscription.router import premium_features_router
from app.water.router import containers_router, history_router, water_logs_router

logger = get_logger("api")

_ALLOWED_CORS_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
_ALLOWED_CORS_HEADERS = ["Authorization", "Content-Type", "X-Admin-Key"]


class HealthResponse(BaseModel):
    status: str
    service: str


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach defensive HTTP security headers and no-store caching on API endpoints."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault(
            "Permissions-Policy",
            "geolocation=(), microphone=(), camera=()",
        )
        if settings.app_env not in {"development", "test"} or request.url.scheme == "https":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        if request.url.path.startswith(settings.api_prefix):
            response.headers.setdefault("Cache-Control", "no-store")
            response.headers.setdefault("Pragma", "no-cache")
        return response


class MaxBodySizeMiddleware(BaseHTTPMiddleware):
    """Reject oversized HTTP request bodies early to protect API memory."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        max_bytes = settings.max_request_body_bytes
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > max_bytes:
                    return JSONResponse(
                        status_code=413,
                        content=ErrorResponse(
                            code=ErrorCode.VALIDATION_ERROR,
                            message="Request body is too large.",
                        ).model_dump(mode="json"),
                    )
            except ValueError:
                return JSONResponse(
                    status_code=400,
                    content=ErrorResponse(
                        code=ErrorCode.VALIDATION_ERROR,
                        message="Invalid Content-Length header.",
                    ).model_dump(mode="json"),
                )
        return await call_next(request)


def _format_validation_message(exc: RequestValidationError) -> str:
    first_error = exc.errors()[0] if exc.errors() else None
    if not first_error:
        return "Request validation failed."
    loc = ".".join(str(part) for part in first_error.get("loc", ()) if part != "body")
    msg = str(first_error.get("msg", "Invalid value."))
    return f"{loc}: {msg}" if loc else msg


def create_app() -> FastAPI:
    configure_logging()

    is_prod = settings.app_env == "production"
    application = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
    )

    allow_credentials = "*" not in settings.cors_origins
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=allow_credentials,
        allow_methods=_ALLOWED_CORS_METHODS,
        allow_headers=_ALLOWED_CORS_HEADERS,
    )
    application.add_middleware(GZipMiddleware, minimum_size=500)
    application.add_middleware(MaxBodySizeMiddleware)
    application.add_middleware(
        IpRateLimitMiddleware,
        api_prefix=settings.api_prefix,
        general_max=settings.ip_rate_limit_general_max,
        auth_max=settings.ip_rate_limit_auth_max,
        window_seconds=settings.ip_rate_limit_window_seconds,
        edge_shared_secret=settings.edge_shared_secret,
        enabled=settings.ip_rate_limit_enabled
        and settings.app_env not in {"development", "test"},
    )
    application.add_middleware(SecurityHeadersMiddleware)

    @application.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        logger.warning(
            "api.app_error",
            extra={
                "error_code": exc.code.value,
                "status_code": exc.status_code,
                "method": request.method,
                "path": request.url.path,
            },
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=exc.to_response().model_dump(mode="json"),
            headers=exc.headers,
        )

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        fields = [".".join(str(part) for part in err.get("loc", ())) for err in exc.errors()]
        logger.info(
            "api.validation_error",
            extra={
                "error_code": ErrorCode.VALIDATION_ERROR.value,
                "status_code": 422,
                "method": request.method,
                "path": request.url.path,
                "fields": fields,
            },
        )
        payload = ErrorResponse(
            code=ErrorCode.VALIDATION_ERROR,
            message=_format_validation_message(exc),
        )
        return JSONResponse(
            status_code=422,
            content=payload.model_dump(mode="json"),
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        logger.error(
            "api.unhandled_exception",
            extra={
                "error_type": type(exc).__name__,
                "method": request.method,
                "path": request.url.path,
            },
        )
        return JSONResponse(
            status_code=500,
            content={
                "code": "INTERNAL_ERROR",
                "message": "An unexpected error occurred.",
            },
        )

    @application.get("/health", response_model=HealthResponse, tags=["health"])
    async def health_check() -> HealthResponse:
        return HealthResponse(status="ok", service="pingo-backend")

    application.include_router(legal_router)
    application.include_router(auth_router, prefix=settings.api_prefix)
    application.include_router(consent_router, prefix=settings.api_prefix)
    application.include_router(account_router, prefix=settings.api_prefix)
    application.include_router(export_router, prefix=settings.api_prefix)
    application.include_router(pet_router, prefix=settings.api_prefix)
    application.include_router(water_logs_router, prefix=settings.api_prefix)
    application.include_router(containers_router, prefix=settings.api_prefix)
    application.include_router(history_router, prefix=settings.api_prefix)
    application.include_router(goal_router, prefix=settings.api_prefix)
    application.include_router(reminders_router, prefix=settings.api_prefix)
    application.include_router(push_tokens_router, prefix=settings.api_prefix)
    application.include_router(flags_router, prefix=settings.api_prefix)
    application.include_router(admin_router, prefix=settings.api_prefix)
    application.include_router(premium_features_router, prefix=settings.api_prefix)

    return application


app = create_app()
