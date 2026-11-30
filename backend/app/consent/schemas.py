from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.schemas import NonEmptyStr

ConsentDocument = Literal["terms_privacy", "hydration_data"]

REQUIRED_CONSENT_DOCUMENTS: tuple[ConsentDocument, ...] = (
    "terms_privacy",
    "hydration_data",
)


class ConsentSubmitItem(BaseModel):
    """Single LGPD consent document acceptance submitted by the client."""

    model_config = ConfigDict(extra="forbid")

    document: ConsentDocument
    version: NonEmptyStr = Field(min_length=1, max_length=32)


class ConsentSubmitRequest(BaseModel):
    """Request body for POST /v1/consents."""

    model_config = ConfigDict(extra="forbid")

    consents: list[ConsentSubmitItem] = Field(min_length=1, max_length=2)

    @field_validator("consents")
    @classmethod
    def ensure_unique_documents(cls, value: list[ConsentSubmitItem]) -> list[ConsentSubmitItem]:
        """Reject duplicate document entries in a single consent submission."""
        seen: set[ConsentDocument] = set()
        for item in value:
            if item.document in seen:
                raise ValueError(f"Duplicate consent document: {item.document}")
            seen.add(item.document)
        return value


class ConsentRecord(BaseModel):
    """Persisted proof of LGPD consent acceptance."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document: ConsentDocument
    version: str
    accepted_at: datetime


class ConsentListResponse(BaseModel):
    """Response body for POST /v1/consents."""

    model_config = ConfigDict(from_attributes=True)

    has_required_consents: bool
    consents: list[ConsentRecord]
