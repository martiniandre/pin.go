from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UTCDateTime, utc_now


class Pet(Base):
    """User's virtual drop pet (computed state is never persisted)."""

    __tablename__ = "pets"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    name: Mapped[str] = mapped_column(String(20), nullable=False, default="Pingo")
    color: Mapped[str] = mapped_column(String(16), nullable=False, default="blue")
    scene: Mapped[str] = mapped_column(String(32), nullable=False, default="default")
    accessory: Mapped[str] = mapped_column(String(32), nullable=False, default="none")
    lives: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_log_day: Mapped[date | None] = mapped_column(Date, nullable=True)
    pause_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    setup_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pending_events: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    life_gain_days: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    life_loss_days: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    last_rollover_day: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime(),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )


class PointsEvent(Base):
    """Positive points ledger entry tied to a pet and local calendar day."""

    __tablename__ = "points_events"
    __table_args__ = (
        Index("ix_points_events_pet_day", "pet_id", "event_day"),
        UniqueConstraint(
            "pet_id",
            "reason",
            "event_day",
            name="uq_points_events_pet_reason_day",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    pet_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reason: Mapped[str] = mapped_column(String(32), nullable=False)
    event_day: Mapped[date] = mapped_column(Date, nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False, default=utc_now)
