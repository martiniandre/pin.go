import hashlib
import secrets
from datetime import timedelta
from typing import Annotated
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.account.models import User
from app.consent.schemas import REQUIRED_CONSENT_DOCUMENTS
from app.core.config import settings
from app.core.database import get_db, utc_now
from app.core.errors import AppError, ErrorCode

_password_hasher = PasswordHasher()
_bearer_scheme = HTTPBearer(auto_error=False)
_BEARER_HEADERS = {"WWW-Authenticate": "Bearer"}


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2 hash."""
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def generate_opaque_token(num_bytes: int = 48) -> str:
    """Generate a cryptographically secure URL-safe opaque token."""
    return secrets.token_urlsafe(num_bytes)


def hash_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest of an opaque token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(
    user_id: UUID,
    expires_delta: timedelta | None = None,
) -> tuple[str, int]:
    """Create a signed JWT access token and return (token, expires_in_seconds)."""
    now = utc_now()
    delta = expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    expires_at = now + delta
    payload: dict[str, object] = {
        "sub": str(user_id),
        "type": "access",
        "jti": str(uuid4()),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return token, max(1, int(delta.total_seconds()))


def decode_access_token(token: str) -> UUID:
    """Decode and validate a JWT access token, returning the user UUID."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.InvalidTokenError as exc:
        raise AppError(ErrorCode.UNAUTHORIZED, headers=_BEARER_HEADERS) from exc

    token_type = payload.get("type")
    subject = payload.get("sub")
    if token_type != "access" or not isinstance(subject, str):
        raise AppError(ErrorCode.UNAUTHORIZED, headers=_BEARER_HEADERS)

    try:
        return UUID(subject)
    except ValueError as exc:
        raise AppError(ErrorCode.UNAUTHORIZED, headers=_BEARER_HEADERS) from exc


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """FastAPI dependency returning the authenticated, active User."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError(ErrorCode.UNAUTHORIZED, headers=_BEARER_HEADERS)

    user_id = decode_access_token(credentials.credentials)
    stmt = select(User).options(selectinload(User.consents)).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if user is None:
        raise AppError(ErrorCode.UNAUTHORIZED, headers=_BEARER_HEADERS)

    if user.deleted_at is not None:
        now = utc_now()
        if user.deletion_scheduled_for is not None and now > user.deletion_scheduled_for:
            raise AppError(ErrorCode.ACCOUNT_DELETED)
        raise AppError(
            ErrorCode.UNAUTHORIZED,
            message="Account is scheduled for deletion. Sign in again to reactivate.",
            headers=_BEARER_HEADERS,
        )

    return user


async def require_consented_user(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Ensure the authenticated user has accepted all required LGPD consents."""
    accepted_documents = {consent.document for consent in current_user.consents}
    if not all(doc in accepted_documents for doc in REQUIRED_CONSENT_DOCUMENTS):
        raise AppError(ErrorCode.MISSING_REQUIRED_CONSENTS)
    return current_user
