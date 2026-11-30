from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.account.models import User
from app.consent.models import Consent
from app.consent.repository import ConsentRepository
from app.consent.schemas import (
    REQUIRED_CONSENT_DOCUMENTS,
    ConsentListResponse,
    ConsentRecord,
    ConsentSubmitRequest,
)
from app.core.database import utc_now
from app.core.logging import get_logger

logger = get_logger("consent")


class ConsentService:
    """Business rules for LGPD consent acceptance and verification."""

    @staticmethod
    def has_required_consents(consents: Sequence[Consent]) -> bool:
        """Return True only when all mandatory consent documents are accepted."""
        accepted_documents = {consent.document for consent in consents}
        return all(doc in accepted_documents for doc in REQUIRED_CONSENT_DOCUMENTS)

    @staticmethod
    def to_records(consents: Sequence[Consent]) -> list[ConsentRecord]:
        """Sort and map ORM consents to API response schemas."""
        ordered = sorted(
            consents,
            key=lambda item: (item.accepted_at, item.document, item.version),
        )
        return [ConsentRecord.model_validate(item) for item in ordered]

    async def submit_consents(
        self,
        session: AsyncSession,
        user: User,
        payload: ConsentSubmitRequest,
    ) -> ConsentListResponse:
        """Persist submitted LGPD consent records and return updated status."""
        now = utc_now()
        repository = ConsentRepository(session)
        consents = await repository.upsert_consents(
            user_id=user.id,
            items=payload.consents,
            accepted_at=now,
        )
        await session.commit()

        has_required = self.has_required_consents(consents)
        logger.info(
            "consent.submitted",
            extra={
                "user_id": str(user.id),
                "documents": [item.document for item in payload.consents],
                "has_required_consents": has_required,
            },
        )
        return ConsentListResponse(
            has_required_consents=has_required,
            consents=self.to_records(consents),
        )
