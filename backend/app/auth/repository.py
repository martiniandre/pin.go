from datetime import datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import (
    AuthIdentity,
    EmailOtpCode,
    EmailVerificationToken,
    PasswordResetToken,
    RefreshToken,
)


class AuthRepository:
    """Async SQLAlchemy repository for refresh and email verification tokens."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_refresh_token(
        self,
        *,
        user_id: UUID,
        token_hash: str,
        expires_at: datetime,
        created_at: datetime,
    ) -> RefreshToken:
        token = RefreshToken(
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            created_at=created_at,
        )
        self._session.add(token)
        await self._session.flush()
        return token

    async def get_refresh_token_by_hash(self, token_hash: str) -> RefreshToken | None:
        stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def revoke_refresh_token_if_active(
        self,
        *,
        token_id: UUID,
        revoked_at: datetime,
    ) -> bool:
        """Atomically revoke an active refresh token and report whether 1 row was updated."""
        stmt = (
            update(RefreshToken)
            .where(
                RefreshToken.id == token_id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=revoked_at)
            .execution_options(synchronize_session=False)
        )
        result = await self._session.execute(stmt)
        return getattr(result, "rowcount", 0) == 1

    async def revoke_all_user_refresh_tokens(self, user_id: UUID, revoked_at: datetime) -> None:
        stmt = (
            update(RefreshToken)
            .where(
                RefreshToken.user_id == user_id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=revoked_at)
        )
        await self._session.execute(stmt)

    async def create_email_verification_token(
        self,
        *,
        user_id: UUID,
        token_hash: str,
        expires_at: datetime,
        created_at: datetime,
    ) -> EmailVerificationToken:
        token = EmailVerificationToken(
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            created_at=created_at,
        )
        self._session.add(token)
        await self._session.flush()
        return token

    async def get_verification_token_by_hash(
        self,
        token_hash: str,
    ) -> EmailVerificationToken | None:
        stmt = select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_auth_identity(
        self,
        *,
        user_id: UUID,
        provider: str,
        provider_subject: str,
        email: str | None,
        created_at: datetime,
    ) -> AuthIdentity:
        identity = AuthIdentity(
            user_id=user_id,
            provider=provider,
            provider_subject=provider_subject,
            email=email,
            created_at=created_at,
        )
        self._session.add(identity)
        await self._session.flush()
        return identity

    async def list_user_identities(self, user_id: UUID) -> list[AuthIdentity]:
        stmt = select(AuthIdentity).where(AuthIdentity.user_id == user_id)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def get_identity_by_provider_subject(
        self,
        provider: str,
        provider_subject: str,
    ) -> AuthIdentity | None:
        stmt = select(AuthIdentity).where(
            AuthIdentity.provider == provider,
            AuthIdentity.provider_subject == provider_subject,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_password_reset_token(
        self,
        *,
        user_id: UUID,
        token_hash: str,
        expires_at: datetime,
        created_at: datetime,
    ) -> PasswordResetToken:
        token = PasswordResetToken(
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            created_at=created_at,
        )
        self._session.add(token)
        await self._session.flush()
        return token

    async def get_password_reset_token_by_hash(
        self,
        token_hash: str,
    ) -> PasswordResetToken | None:
        stmt = select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def consume_password_reset_token_if_unused(
        self,
        *,
        token_id: UUID,
        used_at: datetime,
    ) -> bool:
        """Atomically mark a password reset token as used and report whether 1 row was updated."""
        stmt = (
            update(PasswordResetToken)
            .where(
                PasswordResetToken.id == token_id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=used_at)
            .execution_options(synchronize_session=False)
        )
        result = await self._session.execute(stmt)
        return getattr(result, "rowcount", 0) == 1

    async def revoke_unused_password_reset_tokens(
        self,
        user_id: UUID,
        revoked_at: datetime,
    ) -> None:
        """Invalidate any previously issued unused password reset tokens for a user."""
        stmt = (
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user_id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=revoked_at)
        )
        await self._session.execute(stmt)

    async def revoke_unused_email_otps(
        self,
        *,
        email: str,
        purpose: str,
        revoked_at: datetime,
    ) -> None:
        """Invalidate any previously issued unused OTP codes for an email and purpose."""
        stmt = (
            update(EmailOtpCode)
            .where(
                EmailOtpCode.email == email,
                EmailOtpCode.purpose == purpose,
                EmailOtpCode.used_at.is_(None),
            )
            .values(used_at=revoked_at)
        )
        await self._session.execute(stmt)

    async def create_email_otp(
        self,
        *,
        email: str,
        purpose: str,
        code_hash: str,
        expires_at: datetime,
        created_at: datetime,
    ) -> EmailOtpCode:
        otp = EmailOtpCode(
            email=email,
            purpose=purpose,
            code_hash=code_hash,
            attempts=0,
            expires_at=expires_at,
            created_at=created_at,
        )
        self._session.add(otp)
        await self._session.flush()
        return otp

    async def get_latest_active_email_otp(
        self,
        *,
        email: str,
        purpose: str,
    ) -> EmailOtpCode | None:
        stmt = (
            select(EmailOtpCode)
            .where(
                EmailOtpCode.email == email,
                EmailOtpCode.purpose == purpose,
                EmailOtpCode.used_at.is_(None),
            )
            .order_by(EmailOtpCode.created_at.desc())
            .limit(1)
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def consume_email_otp_if_unused(
        self,
        *,
        otp_id: UUID,
        used_at: datetime,
    ) -> bool:
        """Atomically mark an OTP code as used and report whether 1 row was updated."""
        stmt = (
            update(EmailOtpCode)
            .where(
                EmailOtpCode.id == otp_id,
                EmailOtpCode.used_at.is_(None),
            )
            .values(used_at=used_at)
            .execution_options(synchronize_session=False)
        )
        result = await self._session.execute(stmt)
        return getattr(result, "rowcount", 0) == 1
