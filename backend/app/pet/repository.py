from collections.abc import Sequence
from datetime import date, datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.pet.models import Pet, PointsEvent
from app.pet.schemas import PET_DEFAULT_COLOR, PET_DEFAULT_NAME, PET_INITIAL_LIVES


class PetRepository:
    """Async SQLAlchemy repository for Pet and PointsEvent records."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_user_id(self, user_id: UUID, *, for_update: bool = False) -> Pet | None:
        stmt = select(Pet).where(Pet.user_id == user_id)
        if for_update:
            bind = self._session.get_bind()
            if bind is not None and bind.dialect.name == "postgresql":
                stmt = stmt.with_for_update()
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_default_pet(
        self,
        *,
        user_id: UUID,
        today: date,
        now_utc: datetime,
    ) -> Pet:
        pet = Pet(
            user_id=user_id,
            name=PET_DEFAULT_NAME,
            color=PET_DEFAULT_COLOR,
            lives=PET_INITIAL_LIVES,
            points=0,
            streak=0,
            last_log_day=None,
            pause_until=None,
            setup_completed=False,
            pending_events=[],
            life_gain_days=[],
            life_loss_days=[],
            last_rollover_day=today - timedelta(days=1),
            created_at=now_utc,
            updated_at=now_utc,
        )
        self._session.add(pet)
        await self._session.flush()
        return pet

    async def list_points_events(self, pet_id: UUID) -> list[PointsEvent]:
        stmt = (
            select(PointsEvent)
            .where(PointsEvent.pet_id == pet_id)
            .order_by(PointsEvent.created_at.asc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def list_points_events_for_day(
        self,
        pet_id: UUID,
        event_day: date,
    ) -> list[PointsEvent]:
        stmt = select(PointsEvent).where(
            PointsEvent.pet_id == pet_id,
            PointsEvent.event_day == event_day,
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def add_points_event(
        self,
        *,
        pet_id: UUID,
        reason: str,
        event_day: date,
        points: int,
        created_at: datetime,
    ) -> PointsEvent | None:
        """Insert a points event idempotently; returns None on duplicate (pet, reason, day)."""
        event = PointsEvent(
            pet_id=pet_id,
            reason=reason,
            event_day=event_day,
            points=points,
            created_at=created_at,
        )
        try:
            async with self._session.begin_nested():
                self._session.add(event)
                await self._session.flush()
            return event
        except IntegrityError:
            return None

    async def delete_day_points_events_by_reasons(
        self,
        *,
        pet_id: UUID,
        event_day: date,
        reasons: Sequence[str],
    ) -> None:
        if not reasons:
            return
        stmt = delete(PointsEvent).where(
            PointsEvent.pet_id == pet_id,
            PointsEvent.event_day == event_day,
            PointsEvent.reason.in_(reasons),
        )
        await self._session.execute(stmt)

    async def sum_points(self, pet_id: UUID) -> int:
        stmt = select(func.coalesce(func.sum(PointsEvent.points), 0)).where(
            PointsEvent.pet_id == pet_id
        )
        result = await self._session.execute(stmt)
        return int(result.scalar_one())
