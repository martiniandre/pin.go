from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UTCDateTime, utc_now


class WaterLog(Base):
    """Hydration entry created on device with client-generated UUID idempotency."""

    __tablename__ = "water_logs"
    __table_args__ = (Index("ix_water_logs_user_logged_at", "user_id", "logged_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    logged_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    volume_ml: Mapped[int] = mapped_column(Integer, nullable=False)
    container: Mapped[str] = mapped_column(String(16), nullable=False)
    drink: Mapped[str] = mapped_column(String(16), nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False, default=utc_now)


class ContainerPreset(Base):
    """User's saved cup and bottle sizes in milliliters."""

    __tablename__ = "container_presets"
    __table_args__ = (UniqueConstraint("user_id", "kind", name="uq_container_presets_user_kind"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    volume_ml: Mapped[int] = mapped_column(Integer, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
