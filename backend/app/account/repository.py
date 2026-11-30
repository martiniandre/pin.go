from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.account.models import User
from app.account.schemas import AuthProvider


class AccountRepository:
    """Async SQLAlchemy repository for user accounts."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, user_id: UUID) -> User | None:
        stmt = select(User).options(selectinload(User.consents)).where(User.id == user_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_email(self, email: str) -> User | None:
        stmt = select(User).options(selectinload(User.consents)).where(User.email == email)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_provider_subject(
        self,
        provider: AuthProvider,
        subject: str,
    ) -> User | None:
        stmt = (
            select(User)
            .options(selectinload(User.consents))
            .where(
                User.auth_provider == provider.value,
                User.provider_subject == subject,
            )
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_user(
        self,
        *,
        auth_provider: AuthProvider,
        provider_subject: str | None,
        email: str | None,
        display_name: str | None,
        password_hash: str | None,
        email_verified: bool,
        timezone: str,
    ) -> User:
        user = User(
            auth_provider=auth_provider.value,
            provider_subject=provider_subject,
            email=email,
            display_name=display_name,
            password_hash=password_hash,
            email_verified=email_verified,
            timezone=timezone,
            consents=[],
        )
        self._session.add(user)
        await self._session.flush()
        return user
