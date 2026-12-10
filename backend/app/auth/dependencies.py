from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.ports import EmailSenderPort, OAuthVerifierPort, RateLimiterPort
from app.auth.providers import (
    FakeEmailSender,
    FakeOAuthVerifier,
    InMemoryRateLimiter,
    LoggingEmailSender,
    OidcOAuthVerifier,
    RedisRateLimiter,
    ResendEmailSender,
)
from app.auth.providers.rate_limit import is_external_redis_configured
from app.auth.service import AuthService
from app.core.config import settings
from app.core.database import get_db


@lru_cache(maxsize=1)
def _default_oauth_verifier() -> OAuthVerifierPort:
    if settings.app_env in {"development", "test"}:
        return FakeOAuthVerifier()
    return OidcOAuthVerifier(
        apple_client_id=settings.apple_client_id,
        google_client_id=settings.google_client_id,
    )


@lru_cache(maxsize=1)
def _default_email_sender() -> EmailSenderPort:
    if settings.app_env in {"development", "test"}:
        return FakeEmailSender()
    if settings.resend_api_key:
        return ResendEmailSender(
            api_key=settings.resend_api_key,
            from_email=settings.resend_from_email,
        )
    return LoggingEmailSender()


@lru_cache(maxsize=1)
def _default_rate_limiter() -> RateLimiterPort:
    if settings.app_env in {"development", "test"} or not is_external_redis_configured(
        settings.redis_url
    ):
        return InMemoryRateLimiter(
            max_attempts=settings.login_rate_limit_max_attempts,
            window_seconds=settings.login_rate_limit_window_seconds,
        )
    redis_client = Redis.from_url(settings.redis_url)
    return RedisRateLimiter(
        redis_client,
        max_attempts=settings.login_rate_limit_max_attempts,
        window_seconds=settings.login_rate_limit_window_seconds,
    )


def get_oauth_verifier() -> OAuthVerifierPort:
    """FastAPI dependency returning the active OAuth verifier adapter."""
    return _default_oauth_verifier()


def get_email_sender() -> EmailSenderPort:
    """FastAPI dependency returning the active email sender adapter."""
    return _default_email_sender()


def get_rate_limiter() -> RateLimiterPort:
    """FastAPI dependency returning the active login rate limiter adapter."""
    return _default_rate_limiter()


def get_auth_service(
    db: Annotated[AsyncSession, Depends(get_db)],
    oauth_verifier: Annotated[OAuthVerifierPort, Depends(get_oauth_verifier)],
    email_sender: Annotated[EmailSenderPort, Depends(get_email_sender)],
    rate_limiter: Annotated[RateLimiterPort, Depends(get_rate_limiter)],
) -> AuthService:
    """FastAPI dependency constructing an AuthService for the current request."""
    return AuthService(
        session=db,
        oauth_verifier=oauth_verifier,
        email_sender=email_sender,
        rate_limiter=rate_limiter,
    )
