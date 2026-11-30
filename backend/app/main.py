from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.account.router import router as account_router
from app.auth.router import router as auth_router
from app.consent.router import router as consent_router
from app.core.config import settings
from app.core.errors import AppError, ErrorCode, ErrorResponse
from app.core.logging import configure_logging, get_logger
from app.export.router import router as export_router
from app.goal.router import router as goal_router
from app.observability.router import admin_router, flags_router
from app.pet.router import router as pet_router
from app.reminders.router import push_tokens_router, reminders_router
from app.subscription.router import (
    premium_features_router,
    subscription_router,
    webhooks_router,
)
from app.water.router import containers_router, history_router, water_logs_router

logger = get_logger("api")


class HealthResponse(BaseModel):
    status: str
    service: str


def _format_validation_message(exc: RequestValidationError) -> str:
    first_error = exc.errors()[0] if exc.errors() else None
    if not first_error:
        return "Request validation failed."
    loc = ".".join(str(part) for part in first_error.get("loc", ()) if part != "body")
    msg = str(first_error.get("msg", "Invalid value."))
    return f"{loc}: {msg}" if loc else msg


def create_app() -> FastAPI:
    configure_logging()

    application = FastAPI(
        title=settings.app_name,
        version="0.1.0",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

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

    @application.get("/health", response_model=HealthResponse, tags=["health"])
    async def health_check() -> HealthResponse:
        return HealthResponse(status="ok", service="pingo-backend")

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
    application.include_router(subscription_router, prefix=settings.api_prefix)
    application.include_router(webhooks_router, prefix=settings.api_prefix)
    application.include_router(premium_features_router, prefix=settings.api_prefix)

    return application


app = create_app()
