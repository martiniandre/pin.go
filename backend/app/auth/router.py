from typing import Annotated

from fastapi import APIRouter, Depends, Request, status

from app.account.models import User
from app.account.schemas import AuthProvider
from app.auth.dependencies import get_auth_service
from app.auth.schemas import (
    AuthMethodsResponse,
    AuthSessionResponse,
    EmailLinkRequest,
    EmailLoginRequest,
    EmailOtpRequest,
    EmailOtpRequestResponse,
    EmailOtpVerifyRequest,
    EmailSignupRequest,
    LogoutRequest,
    LogoutResponse,
    OAuthLoginRequest,
    PasswordResetConfirmRequest,
    PasswordResetConfirmResponse,
    PasswordResetRequest,
    PasswordResetRequestResponse,
    RefreshTokenRequest,
    TokenPairResponse,
)
from app.auth.service import AuthService
from app.core.security import get_current_user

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
    """Create a new email/password account."""
    return await service.signup_with_email(payload)


@router.post("/email/login", response_model=AuthSessionResponse)
async def email_login(
    payload: EmailLoginRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthSessionResponse:
    """Authenticate an email/password account."""
    return await service.login_with_email(payload)


@router.post("/email/otp/request", response_model=EmailOtpRequestResponse)
async def request_email_otp(
    payload: EmailOtpRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> EmailOtpRequestResponse:
    """Send a 6-digit passwordless login or signup code to the provided email (RF-01)."""
    return await service.request_email_otp(payload)


@router.post("/email/otp/verify", response_model=AuthSessionResponse)
async def verify_email_otp(
    payload: EmailOtpVerifyRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthSessionResponse:
    """Verify a 6-digit email code and return an authenticated session (RF-01)."""
    return await service.verify_email_otp(payload)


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


@router.get("/methods", response_model=AuthMethodsResponse)
async def list_auth_methods(
    current_user: Annotated[User, Depends(get_current_user)],
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthMethodsResponse:
    """Return login methods linked to the authenticated account (RF-05)."""
    return await service.get_linked_methods(current_user)


@router.post("/link/email", response_model=AuthMethodsResponse)
async def link_email_method(
    payload: EmailLinkRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthMethodsResponse:
    """Link email + password login to an existing account (RF-05)."""
    return await service.link_email_password(current_user, payload)


@router.post("/link/google", response_model=AuthMethodsResponse)
async def link_google_method(
    payload: OAuthLoginRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthMethodsResponse:
    """Link Google Sign-In to an existing account (RF-05)."""
    return await service.link_oauth_provider(current_user, AuthProvider.GOOGLE, payload)


@router.post("/link/apple", response_model=AuthMethodsResponse)
async def link_apple_method(
    payload: OAuthLoginRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthMethodsResponse:
    """Link Apple Sign-In to an existing account (RF-05)."""
    return await service.link_oauth_provider(current_user, AuthProvider.APPLE, payload)


@router.post("/password/reset-request", response_model=PasswordResetRequestResponse)
async def request_password_reset(
    payload: PasswordResetRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> PasswordResetRequestResponse:
    """Request a password recovery code via email without disclosing account existence (RF-05)."""
    return await service.request_password_reset(payload)


def _extract_client_id(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        first_hop = forwarded_for.split(",", maxsplit=1)[0].strip()
        if first_hop:
            return first_hop
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post("/password/reset-confirm", response_model=PasswordResetConfirmResponse)
async def confirm_password_reset(
    payload: PasswordResetConfirmRequest,
    request: Request,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> PasswordResetConfirmResponse:
    """Confirm password recovery with a one-time code and set a new password (RF-05)."""
    return await service.confirm_password_reset(
        payload,
        client_id=_extract_client_id(request),
    )
