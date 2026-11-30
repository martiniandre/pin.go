from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import JSON, Boolean, Date, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UTCDateTime, utc_now

DEFAULT_REMINDER_TIMES_LIST: tuple[str, ...] = ("09:00", "11:30", "14:00", "16:30", "19:00")


class Reminder(Base):
    """User's hydration reminder schedule and daily dispatch counters."""

    __tablename__ = "reminders"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="fixed")
    times: Mapped[list[str]] = mapped_column(
        JSON,
        nullable=False,
        default=lambda: list(DEFAULT_REMINDER_TIMES_LIST),
    )
    interval_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=120)
    interval_start: Mapped[str] = mapped_column(String(5), nullable=False, default="09:00")
    interval_end: Mapped[str] = mapped_column(String(5), nullable=False, default="20:00")
    quiet_start: Mapped[str] = mapped_column(String(5), nullable=False, default="22:00")
    quiet_end: Mapped[str] = mapped_column(String(5), nullable=False, default="08:00")
    max_per_day: Mapped[int] = mapped_column(Integer, nullable=False, default=6)
    sent_today_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sent_today_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    last_sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )


class PushToken(Base):
    """Registered Expo push notification device token."""

    __tablename__ = "push_tokens"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    platform: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )
