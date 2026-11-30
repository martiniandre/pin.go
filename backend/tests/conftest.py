from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from app.account.models import User  # noqa: F401
from app.auth.dependencies import get_email_sender, get_oauth_verifier, get_rate_limiter
from app.auth.models import EmailVerificationToken, RefreshToken  # noqa: F401
from app.auth.providers import FakeEmailSender, FakeOAuthVerifier, InMemoryRateLimiter
from app.consent.models import Consent  # noqa: F401
from app.core.clock import FakeClock, get_clock
from app.core.database import Base, get_db
from app.goal.models import DailyGoal  # noqa: F401
from app.main import app
from app.observability.models import FeatureFlag  # noqa: F401
from app.pet.models import Pet, PointsEvent  # noqa: F401
from app.reminders.dependencies import get_push_provider
from app.reminders.models import PushToken, Reminder  # noqa: F401
from app.reminders.providers import FakePushProvider
from app.subscription.models import Subscription, WebhookEvent  # noqa: F401
from app.water.dependencies import get_water_rate_limiter
from app.water.models import ContainerPreset, WaterLog  # noqa: F401


@pytest.fixture
async def db_engine() -> AsyncGenerator[AsyncEngine, None]:
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection: Any, connection_record: Any) -> None:
        _ = connection_record
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    yield engine

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture
async def db_session(db_engine: AsyncEngine) -> AsyncGenerator[AsyncSession, None]:
    session_factory = async_sessionmaker(
        bind=db_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
    async with session_factory() as session:
        yield session


@pytest.fixture
def fake_oauth() -> FakeOAuthVerifier:
    return FakeOAuthVerifier()


@pytest.fixture
def fake_email_sender() -> FakeEmailSender:
    return FakeEmailSender()


@pytest.fixture
def rate_limiter() -> InMemoryRateLimiter:
    return InMemoryRateLimiter(max_attempts=5, window_seconds=900)


@pytest.fixture
def water_rate_limiter() -> InMemoryRateLimiter:
    return InMemoryRateLimiter(max_attempts=20, window_seconds=60)


@pytest.fixture
def fake_clock() -> FakeClock:
    return FakeClock(datetime(2026, 11, 30, 15, 0, tzinfo=UTC))


@pytest.fixture
def fake_push_provider() -> FakePushProvider:
    return FakePushProvider()


@pytest.fixture
async def client(
    db_engine: AsyncEngine,
    fake_oauth: FakeOAuthVerifier,
    fake_email_sender: FakeEmailSender,
    rate_limiter: InMemoryRateLimiter,
    water_rate_limiter: InMemoryRateLimiter,
    fake_clock: FakeClock,
    fake_push_provider: FakePushProvider,
) -> AsyncGenerator[AsyncClient, None]:
    session_factory = async_sessionmaker(
        bind=db_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_oauth_verifier] = lambda: fake_oauth
    app.dependency_overrides[get_email_sender] = lambda: fake_email_sender
    app.dependency_overrides[get_rate_limiter] = lambda: rate_limiter
    app.dependency_overrides[get_water_rate_limiter] = lambda: water_rate_limiter
    app.dependency_overrides[get_clock] = lambda: fake_clock
    app.dependency_overrides[get_push_provider] = lambda: fake_push_provider

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as async_client:
        yield async_client

    app.dependency_overrides.clear()
