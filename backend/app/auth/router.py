from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.account.schemas import AuthProvider
from app.auth.dependencies import get_auth_service
from app.auth.schemas import (
    AuthSessionResponse,
    EmailLoginRequest,
    EmailSignupRequest,
    EmailVerifyRequest,
    EmailVerifyResponse,
    LogoutRequest,
    LogoutResponse,
    OAuthLoginRequest,
    RefreshTokenRequest,
    TokenPairResponse,
)
from app.auth.service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/apple", response_model=AuthSessionResponse)
async def apple_login(
    payload: OAuthLoginRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthSessionResponse:
    """Sign in or sign up using an Apple Sign-In ID token."""
    return await service.login_with_oauth(AuthProvider.APPLE, payload)


@router.post("/google", response_model=AuthSessionResponse)
async def google_login(
    payload: OAuthLoginRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthSessionResponse:
    """Sign in or sign up using a Google Sign-In ID token."""
    return await service.login_with_oauth(AuthProvider.GOOGLE, payload)


@router.post(
    "/email/signup",
    response_model=AuthSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def email_signup(
    payload: EmailSignupRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthSessionResponse:
    """Create a new email/password account and emit verification email."""
    return await service.signup_with_email(payload)


@router.post("/email/verify", response_model=EmailVerifyResponse)
async def email_verify(
    payload: EmailVerifyRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> EmailVerifyResponse:
    """Verify a user's email address from a one-time verification token."""
    return await service.verify_email(payload)


@router.post("/email/login", response_model=AuthSessionResponse)
async def email_login(
    payload: EmailLoginRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthSessionResponse:
    """Authenticate an email/password account."""
    return await service.login_with_email(payload)


@router.post("/refresh", response_model=TokenPairResponse)
async def refresh_tokens(
    payload: RefreshTokenRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> TokenPairResponse:
    """Rotate refresh token and return a new access/refresh token pair."""
    return await service.refresh_tokens(payload)


@router.post("/logout", response_model=LogoutResponse)
async def logout(
    payload: LogoutRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> LogoutResponse:
    """Revoke the provided refresh token idempotently."""
    return await service.logout(payload)
