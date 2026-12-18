import hashlib
import hmac
import secrets
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.account.repository import AccountRepository
from app.account.schemas import AuthProvider
from app.account.service import AccountService
from app.auth.ports import EmailSenderPort, OAuthVerifierPort, RateLimiterPort
from app.auth.repository import AuthRepository
from app.auth.schemas import (
    AuthMethodName,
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
from app.consent.repository import ConsentRepository
from app.consent.schemas import TERMS_PRIVACY_VERSION, ConsentSubmitItem
from app.core.config import settings
from app.core.database import utc_now
from app.core.errors import AppError, ErrorCode
from app.core.logging import get_logger
from app.core.schemas import validate_email_address
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)

logger = get_logger("auth")

# Pre-computed Argon2id hash used for constant-time rejection of unknown emails.
_DUMMY_PASSWORD_HASH = hash_password("pingo-constant-time-dummy-password")
_OTP_TTL_SECONDS = 600
_OTP_MAX_ATTEMPTS = 5


def _hash_otp_code(email: str, purpose: str, code: str) -> str:
    return hmac.new(
        settings.jwt_secret_key.encode("utf-8"),
        f"{email}:{purpose}:{code}".encode(),
        hashlib.sha256,
    ).hexdigest()


class AuthService:
    """Authentication and session lifecycle orchestration."""

    def __init__(
        self,
        *,
        session: AsyncSession,
        oauth_verifier: OAuthVerifierPort,
        email_sender: EmailSenderPort,
        rate_limiter: RateLimiterPort,
    ) -> None:
        self._session = session
        self._account_repo = AccountRepository(session)
        self._auth_repo = AuthRepository(session)
        self._consent_repo = ConsentRepository(session)
        self._oauth_verifier = oauth_verifier
        self._email_sender = email_sender
        self._rate_limiter = rate_limiter

    async def signup_with_email(self, payload: EmailSignupRequest) -> AuthSessionResponse:
        """Register a new email/password account and record Terms acceptance (RF-01, RF-03)."""
        rate_key = self._rate_limit_key("email_signup", payload.email)
        await self._rate_limiter.check_and_increment(rate_key)

        existing = await self._account_repo.get_by_email(payload.email)
        if existing is not None:
            raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS)

        now = utc_now()
        try:
            user = await self._account_repo.create_user(
                auth_provider=AuthProvider.EMAIL,
                provider_subject=None,
                email=payload.email,
                display_name=payload.display_name,
                password_hash=hash_password(payload.password),
                email_verified=True,
                timezone=payload.timezone or settings.default_timezone,
            )
        except IntegrityError as exc:
            await self._session.rollback()
            raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS) from exc

        user.consents = await self._consent_repo.upsert_consents(
            user_id=user.id,
            items=[ConsentSubmitItem(document="terms_privacy", version=TERMS_PRIVACY_VERSION)],
            accepted_at=now,
        )

        token_pair = await self._issue_token_pair(user.id, now)
        await self._session.commit()

        logger.info("auth.email.signup", extra={"user_id": str(user.id)})
        return self._build_session_response(
            user,
            token_pair,
            is_new_user=True,
            reactivation_canceled=False,
        )

    async def login_with_email(self, payload: EmailLoginRequest) -> AuthSessionResponse:
        """Authenticate with email/password under rate limiting and 30-day reactivation."""
        rate_key = self._rate_limit_key("email_login", payload.email)
        await self._rate_limiter.check_and_increment(rate_key)

        user = await self._account_repo.get_by_email(payload.email)
        if user is None or user.password_hash is None:
            # Equalize Argon2id timing to prevent email enumeration side-channel.
            verify_password(payload.password, _DUMMY_PASSWORD_HASH)
            logger.info("auth.email.login_failed", extra={"reason": "invalid_credentials"})
            raise AppError(ErrorCode.INVALID_CREDENTIALS)

        if not verify_password(payload.password, user.password_hash):
            logger.info("auth.email.login_failed", extra={"reason": "invalid_credentials"})
            raise AppError(ErrorCode.INVALID_CREDENTIALS)

        await self._rate_limiter.reset(rate_key)
        now = utc_now()
        reactivation_canceled = self._handle_deletion_on_login(user, now)
        token_pair = await self._issue_token_pair(user.id, now)
        await self._session.commit()

        logger.info(
            "auth.email.login_succeeded",
            extra={
                "user_id": str(user.id),
                "reactivation_canceled": reactivation_canceled,
            },
        )
        return self._build_session_response(
            user,
            token_pair,
            is_new_user=False,
            reactivation_canceled=reactivation_canceled,
        )

    @staticmethod
    def _is_review_demo_email(email: str) -> bool:
        demo_email = (settings.review_demo_email or "").strip().lower()
        demo_otp = (settings.review_demo_otp or "").strip()
        return bool(
            demo_email
            and len(demo_otp) == 6
            and demo_otp.isdigit()
            and email.lower() == demo_email
        )

    @staticmethod
    def _is_valid_review_demo_otp(email: str, code: str) -> bool:
        if not AuthService._is_review_demo_email(email):
            return False
        demo_otp = (settings.review_demo_otp or "").strip()
        return hmac.compare_digest(code.strip(), demo_otp)

    async def request_email_otp(
        self,
        payload: EmailOtpRequest,
    ) -> EmailOtpRequestResponse:
        """Issue a 6-digit one-time code for passwordless email login or signup (RF-01)."""
        rate_key = self._rate_limit_key(f"otp_req_{payload.purpose}", payload.email)
        await self._rate_limiter.check_and_increment(rate_key)

        if self._is_review_demo_email(payload.email):
            logger.info("auth.email_otp.review_demo_requested", extra={"purpose": payload.purpose})
            return EmailOtpRequestResponse(sent=True, expires_in_seconds=_OTP_TTL_SECONDS)

        existing = await self._account_repo.get_by_email(payload.email)
        if payload.purpose == "signup" and existing is not None:
            raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS)

        if payload.purpose == "login" and existing is None:
            # Avoid leaking whether an email address is registered.
            return EmailOtpRequestResponse(sent=True, expires_in_seconds=_OTP_TTL_SECONDS)

        now = utc_now()
        code = f"{secrets.randbelow(1_000_000):06d}"
        code_hash = _hash_otp_code(payload.email, payload.purpose, code)

        await self._auth_repo.revoke_unused_email_otps(
            email=payload.email,
            purpose=payload.purpose,
            revoked_at=now,
        )
        await self._auth_repo.create_email_otp(
            email=payload.email,
            purpose=payload.purpose,
            code_hash=code_hash,
            expires_at=now + timedelta(seconds=_OTP_TTL_SECONDS),
            created_at=now,
        )
        await self._session.commit()

        await self._email_sender.send_otp_code(
            to_email=payload.email,
            code=code,
            purpose=payload.purpose,
            locale=payload.locale,
        )
        logger.info("auth.email_otp.requested", extra={"purpose": payload.purpose})
        return EmailOtpRequestResponse(sent=True, expires_in_seconds=_OTP_TTL_SECONDS)

    async def verify_email_otp(
        self,
        payload: EmailOtpVerifyRequest,
    ) -> AuthSessionResponse:
        """Verify a 6-digit email OTP and sign in or create the account (RF-01)."""
        rate_key = self._rate_limit_key(f"otp_verify_{payload.purpose}", payload.email)
        await self._rate_limiter.check_and_increment(rate_key)

        if payload.purpose == "signup" and not payload.terms_accepted:
            raise AppError(
                ErrorCode.VALIDATION_ERROR,
                message="Terms of Use and Privacy Policy must be accepted.",
            )

        now = utc_now()
        is_review_demo = self._is_valid_review_demo_otp(payload.email, payload.code)
        if not is_review_demo:
            otp_row = await self._auth_repo.get_latest_active_email_otp(
                email=payload.email,
                purpose=payload.purpose,
            )
            if (
                otp_row is None
                or otp_row.expires_at <= now
                or otp_row.attempts >= _OTP_MAX_ATTEMPTS
            ):
                raise AppError(ErrorCode.INVALID_OTP_CODE)

            expected_hash = _hash_otp_code(payload.email, payload.purpose, payload.code)
            if not hmac.compare_digest(otp_row.code_hash, expected_hash):
                otp_row.attempts += 1
                if otp_row.attempts >= _OTP_MAX_ATTEMPTS:
                    otp_row.used_at = now
                await self._session.commit()
                raise AppError(ErrorCode.INVALID_OTP_CODE)

            consumed = await self._auth_repo.consume_email_otp_if_unused(
                otp_id=otp_row.id,
                used_at=now,
            )
            if not consumed:
                raise AppError(ErrorCode.INVALID_OTP_CODE)

        if payload.purpose == "signup" or (
            is_review_demo and await self._account_repo.get_by_email(payload.email) is None
        ):
            existing = await self._account_repo.get_by_email(payload.email)
            if existing is not None:
                await self._session.rollback()
                raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS)
            try:
                user = await self._account_repo.create_user(
                    auth_provider=AuthProvider.EMAIL,
                    provider_subject=None,
                    email=payload.email,
                    display_name=payload.display_name,
                    password_hash=None,
                    email_verified=True,
                    timezone=payload.timezone or settings.default_timezone,
                )
            except IntegrityError as exc:
                await self._session.rollback()
                raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS) from exc

            user.consents = await self._consent_repo.upsert_consents(
                user_id=user.id,
                items=[
                    ConsentSubmitItem(
                        document="terms_privacy",
                        version=TERMS_PRIVACY_VERSION,
                    )
                ],
                accepted_at=now,
            )
            is_new_user = True
            reactivation_canceled = False
        else:
            existing = await self._account_repo.get_by_email(payload.email)
            if existing is None:
                await self._session.rollback()
                raise AppError(ErrorCode.INVALID_OTP_CODE)
            user = existing
            is_new_user = False
            reactivation_canceled = self._handle_deletion_on_login(user, now)

        await self._rate_limiter.reset(rate_key)
        token_pair = await self._issue_token_pair(user.id, now)
        await self._session.commit()

        logger.info(
            "auth.email_otp.verified",
            extra={
                "user_id": str(user.id),
                "purpose": payload.purpose,
                "is_new_user": is_new_user,
            },
        )
        return self._build_session_response(
            user,
            token_pair,
            is_new_user=is_new_user,
            reactivation_canceled=reactivation_canceled,
        )

    async def login_with_oauth(
        self,
        provider: Literal[AuthProvider.APPLE, AuthProvider.GOOGLE],
        payload: OAuthLoginRequest,
    ) -> AuthSessionResponse:
        """Authenticate or register a user via Apple or Google ID token."""
        rate_key = self._rate_limit_key(provider.value, payload.id_token)
        await self._rate_limiter.check_and_increment(rate_key)

        if provider == AuthProvider.APPLE:
            identity = await self._oauth_verifier.verify_apple_token(payload.id_token)
        else:
            identity = await self._oauth_verifier.verify_google_token(payload.id_token)

        if not identity.email_verified:
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)

        now = utc_now()
        user = await self._account_repo.get_by_provider_subject(provider, identity.subject)
        if user is None:
            linked = await self._auth_repo.get_identity_by_provider_subject(
                provider.value,
                identity.subject,
            )
            if linked is not None:
                user = await self._account_repo.get_by_id(linked.user_id)

        if user is not None:
            is_new_user = False
            reactivation_canceled = self._handle_deletion_on_login(user, now)
        else:
            normalized_email = (
                validate_email_address(identity.email) if identity.email is not None else None
            )
            email_owner = (
                await self._account_repo.get_by_email(normalized_email)
                if normalized_email is not None
                else None
            )
            if email_owner is not None:
                user = email_owner
                try:
                    async with self._session.begin_nested():
                        await self._auth_repo.create_auth_identity(
                            user_id=user.id,
                            provider=provider.value,
                            provider_subject=identity.subject,
                            email=normalized_email,
                            created_at=now,
                        )
                except IntegrityError:
                    # Identity already linked concurrently; proceed with login.
                    pass
                is_new_user = False
                reactivation_canceled = self._handle_deletion_on_login(user, now)
            else:
                try:
                    user = await self._account_repo.create_user(
                        auth_provider=provider,
                        provider_subject=identity.subject,
                        email=normalized_email,
                        display_name=identity.display_name,
                        password_hash=None,
                        email_verified=identity.email_verified,
                        timezone=payload.timezone or settings.default_timezone,
                    )
                except IntegrityError as exc:
                    await self._session.rollback()
                    raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS) from exc

                user.consents = await self._consent_repo.upsert_consents(
                    user_id=user.id,
                    items=[
                        ConsentSubmitItem(
                            document="terms_privacy",
                            version=TERMS_PRIVACY_VERSION,
                        )
                    ],
                    accepted_at=now,
                )

                is_new_user = True
                reactivation_canceled = False

        token_pair = await self._issue_token_pair(user.id, now)
        await self._session.commit()

        logger.info(
            "auth.oauth.login_succeeded",
            extra={
                "user_id": str(user.id),
                "auth_provider": provider.value,
                "is_new_user": is_new_user,
                "reactivation_canceled": reactivation_canceled,
            },
        )
        return self._build_session_response(
            user,
            token_pair,
            is_new_user=is_new_user,
            reactivation_canceled=reactivation_canceled,
        )

    async def refresh_tokens(self, payload: RefreshTokenRequest) -> TokenPairResponse:
        """Atomically rotate a valid refresh token and return a fresh token pair."""
        rate_key = self._rate_limit_key("refresh", payload.refresh_token)
        await self._rate_limiter.check_and_increment(rate_key)

        now = utc_now()
        token_row = await self._auth_repo.get_refresh_token_by_hash(
            hash_token(payload.refresh_token)
        )
        if token_row is None:
            raise AppError(ErrorCode.INVALID_REFRESH_TOKEN)

        if token_row.revoked_at is not None:
            # Reuse of a revoked refresh token indicates possible theft; revoke all sessions.
            await self._auth_repo.revoke_all_user_refresh_tokens(token_row.user_id, now)
            await self._session.commit()
            logger.warning(
                "auth.token.replay_detected",
                extra={"user_id": str(token_row.user_id)},
            )
            raise AppError(ErrorCode.INVALID_REFRESH_TOKEN)

        if token_row.expires_at <= now:
            raise AppError(ErrorCode.INVALID_REFRESH_TOKEN)

        user = await self._account_repo.get_by_id(token_row.user_id)
        if user is None:
            raise AppError(ErrorCode.INVALID_REFRESH_TOKEN)

        if user.deleted_at is not None:
            if user.deletion_scheduled_for is not None and now > user.deletion_scheduled_for:
                raise AppError(ErrorCode.ACCOUNT_DELETED)
            raise AppError(ErrorCode.INVALID_REFRESH_TOKEN)

        revoked = await self._auth_repo.revoke_refresh_token_if_active(
            token_id=token_row.id,
            revoked_at=now,
        )
        if not revoked:
            await self._session.rollback()
            raise AppError(ErrorCode.INVALID_REFRESH_TOKEN)

        token_pair = await self._issue_token_pair(user.id, now)
        await self._session.commit()

        logger.info("auth.token.refreshed", extra={"user_id": str(user.id)})
        return token_pair

    async def logout(self, payload: LogoutRequest) -> LogoutResponse:
        """Revoke the provided refresh token idempotently."""
        now = utc_now()
        token_row = await self._auth_repo.get_refresh_token_by_hash(
            hash_token(payload.refresh_token)
        )
        if token_row is not None and token_row.revoked_at is None:
            revoked = await self._auth_repo.revoke_refresh_token_if_active(
                token_id=token_row.id,
                revoked_at=now,
            )
            if revoked:
                await self._session.commit()
                logger.info("auth.logout.revoked", extra={"user_id": str(token_row.user_id)})
        return LogoutResponse(revoked=True)

    async def get_linked_methods(self, user: User) -> AuthMethodsResponse:
        """List all login methods currently bound to this user account (RF-05)."""
        methods: set[AuthMethodName] = set()
        if user.auth_provider == AuthProvider.EMAIL.value or user.password_hash is not None:
            methods.add("email")
        if user.auth_provider == AuthProvider.GOOGLE.value:
            methods.add("google")
        if user.auth_provider == AuthProvider.APPLE.value:
            methods.add("apple")

        identities = await self._auth_repo.list_user_identities(user.id)
        for item in identities:
            if item.provider == "google":
                methods.add("google")
            elif item.provider == "apple":
                methods.add("apple")

        ordered: list[AuthMethodName] = [
            method for method in ("email", "google", "apple") if method in methods
        ]
        return AuthMethodsResponse(methods=ordered)

    async def link_email_password(
        self,
        user: User,
        payload: EmailLinkRequest,
    ) -> AuthMethodsResponse:
        """Bind email + password credentials to an existing account (RF-05)."""
        await self._rate_limiter.check_and_increment(
            self._rate_limit_key("link_email", str(user.id))
        )
        existing_owner = await self._account_repo.get_by_email(payload.email)
        if existing_owner is not None and existing_owner.id != user.id:
            raise AppError(ErrorCode.EMAIL_ALREADY_EXISTS)

        user.email = payload.email
        user.password_hash = hash_password(payload.password)
        user.email_verified = True
        await self._session.commit()

        logger.info("auth.link.email_succeeded", extra={"user_id": str(user.id)})
        return await self.get_linked_methods(user)

    async def link_oauth_provider(
        self,
        user: User,
        provider: AuthProvider,
        payload: OAuthLoginRequest,
    ) -> AuthMethodsResponse:
        """Link an Apple or Google identity to an existing account (RF-05)."""
        await self._rate_limiter.check_and_increment(
            self._rate_limit_key("link_oauth", str(user.id))
        )
        if provider == AuthProvider.APPLE:
            identity = await self._oauth_verifier.verify_apple_token(payload.id_token)
        else:
            identity = await self._oauth_verifier.verify_google_token(payload.id_token)

        if not identity.email_verified:
            raise AppError(ErrorCode.INVALID_OAUTH_TOKEN)

        primary_owner = await self._account_repo.get_by_provider_subject(provider, identity.subject)
        if primary_owner is not None and primary_owner.id != user.id:
            raise AppError(ErrorCode.PROVIDER_ALREADY_LINKED)

        existing_link = await self._auth_repo.get_identity_by_provider_subject(
            provider.value,
            identity.subject,
        )
        if existing_link is not None and existing_link.user_id != user.id:
            raise AppError(ErrorCode.PROVIDER_ALREADY_LINKED)

        if existing_link is None and (primary_owner is None or primary_owner.id != user.id):
            normalized_email = (
                validate_email_address(identity.email) if identity.email is not None else None
            )
            await self._auth_repo.create_auth_identity(
                user_id=user.id,
                provider=provider.value,
                provider_subject=identity.subject,
                email=normalized_email,
                created_at=utc_now(),
            )
            await self._session.commit()

        logger.info(
            "auth.link.oauth_succeeded",
            extra={"user_id": str(user.id), "provider": provider.value},
        )
        return await self.get_linked_methods(user)

    async def request_password_reset(
        self,
        payload: PasswordResetRequest,
    ) -> PasswordResetRequestResponse:
        """Send a one-time password recovery token without disclosing account existence (RF-05)."""
        rate_key = self._rate_limit_key("password_reset_req", payload.email)
        await self._rate_limiter.check_and_increment(rate_key)

        user = await self._account_repo.get_by_email(payload.email)
        if user is not None and user.deleted_at is None:
            now = utc_now()
            await self._auth_repo.revoke_unused_password_reset_tokens(user.id, now)
            raw_token = generate_opaque_token(24)
            await self._auth_repo.create_password_reset_token(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=now + timedelta(minutes=30),
                created_at=now,
            )
            await self._session.commit()
            await self._email_sender.send_password_reset_email(
                to_email=payload.email,
                token=raw_token,
                display_name=user.display_name,
            )
            logger.info("auth.password_reset.requested", extra={"user_id": str(user.id)})

        return PasswordResetRequestResponse(accepted=True)

    async def confirm_password_reset(
        self,
        payload: PasswordResetConfirmRequest,
        *,
        client_id: str = "global",
    ) -> PasswordResetConfirmResponse:
        """Apply a new password using a valid one-time token and revoke active sessions (RF-05)."""
        await self._rate_limiter.check_and_increment(
            self._rate_limit_key("password_reset_confirm_client", client_id)
        )
        rate_key = self._rate_limit_key("password_reset_confirm", payload.token)
        await self._rate_limiter.check_and_increment(rate_key)

        now = utc_now()
        record = await self._auth_repo.get_password_reset_token_by_hash(hash_token(payload.token))
        if record is None or record.used_at is not None or record.expires_at <= now:
            raise AppError(ErrorCode.INVALID_RESET_TOKEN)

        user = await self._account_repo.get_by_id(record.user_id)
        if user is None:
            raise AppError(ErrorCode.INVALID_RESET_TOKEN)
        if (
            user.deleted_at is not None
            and user.deletion_scheduled_for is not None
            and now > user.deletion_scheduled_for
        ):
            raise AppError(ErrorCode.ACCOUNT_DELETED)

        consumed = await self._auth_repo.consume_password_reset_token_if_unused(
            token_id=record.id,
            used_at=now,
        )
        if not consumed:
            await self._session.rollback()
            raise AppError(ErrorCode.INVALID_RESET_TOKEN)

        user.password_hash = hash_password(payload.new_password)
        user.email_verified = True
        await self._auth_repo.revoke_all_user_refresh_tokens(user.id, now)
        await self._session.commit()

        logger.info("auth.password_reset.confirmed", extra={"user_id": str(user.id)})
        return PasswordResetConfirmResponse(reset=True)

    @staticmethod
    def _rate_limit_key(scope: str, identifier: str) -> str:
        return f"auth:{scope}:{hash_token(identifier)}"

    async def _issue_token_pair(self, user_id: UUID, now: datetime) -> TokenPairResponse:
        access_token, expires_in = create_access_token(user_id)
        raw_refresh = generate_opaque_token(48)
        await self._auth_repo.create_refresh_token(
            user_id=user_id,
            token_hash=hash_token(raw_refresh),
            expires_at=now + timedelta(days=settings.refresh_token_expire_days),
            created_at=now,
        )
        return TokenPairResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            expires_in=expires_in,
        )

    @staticmethod
    def _handle_deletion_on_login(user: User, now: datetime) -> bool:
        if user.deleted_at is None:
            return False
        if user.deletion_scheduled_for is not None and now > user.deletion_scheduled_for:
            logger.info("auth.login_blocked_deleted", extra={"user_id": str(user.id)})
            raise AppError(ErrorCode.ACCOUNT_DELETED)
        user.deleted_at = None
        user.deletion_scheduled_for = None
        return True

    @staticmethod
    def _build_session_response(
        user: User,
        token_pair: TokenPairResponse,
        *,
        is_new_user: bool,
        reactivation_canceled: bool,
    ) -> AuthSessionResponse:
        return AuthSessionResponse(
            access_token=token_pair.access_token,
            refresh_token=token_pair.refresh_token,
            token_type=token_pair.token_type,
            expires_in=token_pair.expires_in,
            is_new_user=is_new_user,
            reactivation_canceled=reactivation_canceled,
            user=AccountService.build_profile(user),
        )
