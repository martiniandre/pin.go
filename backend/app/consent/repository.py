from collections.abc import Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.consent.models import Consent
from app.consent.schemas import ConsentSubmitItem


class ConsentRepository:
    """Async SQLAlchemy repository for user LGPD consents."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_for_user(self, user_id: UUID) -> list[Consent]:
        stmt = (
            select(Consent)
            .where(Consent.user_id == user_id)
            .order_by(Consent.accepted_at.asc(), Consent.document.asc(), Consent.version.asc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def upsert_consents(
        self,
        user_id: UUID,
        items: Sequence[ConsentSubmitItem],
        accepted_at: datetime,
    ) -> list[Consent]:
        existing = await self.list_for_user(user_id)
        by_key = {(c.document, c.version): c for c in existing}

        for item in items:
            key = (item.document, item.version)
            record = by_key.get(key)
            if record is not None:
                record.accepted_at = accepted_at
            else:
                new_record = Consent(
                    user_id=user_id,
                    document=item.document,
                    version=item.version,
                    accepted_at=accepted_at,
                )
                self._session.add(new_record)

        await self._session.flush()
        return await self.list_for_user(user_id)
