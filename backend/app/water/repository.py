from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.water.models import ContainerPreset, WaterLog
from app.water.schemas import ContainerPresetItem


@dataclass(frozen=True, slots=True)
class WaterLogProjection:
    """Lightweight projection avoiding full ORM hydration for streak and summary calculations."""

    logged_at: datetime
    volume_ml: int


class WaterRepository:
    """Async SQLAlchemy repository for WaterLog and ContainerPreset records."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, log_id: str) -> WaterLog | None:
        stmt = select(WaterLog).where(WaterLog.id == log_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_id_for_user(self, log_id: str, user_id: UUID) -> WaterLog | None:
        stmt = select(WaterLog).where(
            WaterLog.id == log_id,
            WaterLog.user_id == user_id,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_all_for_user(self, user_id: UUID) -> list[WaterLog]:
        stmt = (
            select(WaterLog)
            .where(WaterLog.user_id == user_id)
            .order_by(WaterLog.logged_at.asc(), WaterLog.created_at.asc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def list_projections_for_user(self, user_id: UUID) -> list[WaterLogProjection]:
        """Fetch only (logged_at, volume_ml) without hydrating full ORM entities."""
        stmt = (
            select(WaterLog.logged_at, WaterLog.volume_ml)
            .where(WaterLog.user_id == user_id)
            .order_by(WaterLog.logged_at.asc())
        )
        result = await self._session.execute(stmt)
        return [
            WaterLogProjection(logged_at=row.logged_at, volume_ml=row.volume_ml)
            for row in result.all()
        ]

    async def list_in_range(
        self,
        *,
        user_id: UUID,
        start_utc: datetime,
        end_utc: datetime,
    ) -> list[WaterLog]:
        stmt = (
            select(WaterLog)
            .where(
                WaterLog.user_id == user_id,
                WaterLog.logged_at >= start_utc,
                WaterLog.logged_at < end_utc,
            )
            .order_by(WaterLog.logged_at.desc(), WaterLog.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def create_log(
        self,
        *,
        log_id: str,
        user_id: UUID,
        logged_at: datetime,
        volume_ml: int,
        container: str,
        drink: str,
        source: str,
        created_at: datetime,
    ) -> WaterLog:
        log = WaterLog(
            id=log_id,
            user_id=user_id,
            logged_at=logged_at,
            volume_ml=volume_ml,
            container=container,
            drink=drink,
            source=source,
            created_at=created_at,
        )
        self._session.add(log)
        await self._session.flush()
        return log

    async def delete_log(self, log: WaterLog) -> None:
        await self._session.delete(log)
        await self._session.flush()

    async def list_container_presets(self, user_id: UUID) -> list[ContainerPreset]:
        stmt = select(ContainerPreset).where(ContainerPreset.user_id == user_id)
        result = await self._session.execute(stmt)
        items = list(result.scalars().all())
        return sorted(items, key=lambda item: 0 if item.kind == "cup" else 1)

    async def ensure_default_presets(self, user_id: UUID) -> tuple[list[ContainerPreset], bool]:
        existing = await self.list_container_presets(user_id)
        if existing:
            return existing, False

        defaults = [
            ContainerPreset(
                user_id=user_id,
                kind="cup",
                volume_ml=250,
                is_default=True,
            ),
            ContainerPreset(
                user_id=user_id,
                kind="bottle",
                volume_ml=500,
                is_default=False,
            ),
        ]
        try:
            async with self._session.begin_nested():
                self._session.add_all(defaults)
                await self._session.flush()
            return defaults, True
        except IntegrityError:
            return await self.list_container_presets(user_id), False

    async def replace_container_presets(
        self,
        user_id: UUID,
        items: Sequence[ContainerPresetItem],
    ) -> list[ContainerPreset]:
        await self._session.execute(
            delete(ContainerPreset).where(ContainerPreset.user_id == user_id)
        )
        created = [
            ContainerPreset(
                user_id=user_id,
                kind=item.kind,
                volume_ml=item.volume_ml,
                is_default=item.is_default,
            )
            for item in sorted(items, key=lambda i: 0 if i.kind == "cup" else 1)
        ]
        self._session.add_all(created)
        await self._session.flush()
        return created
