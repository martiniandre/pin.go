from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.account.models import User
from app.core.clock import ClockPort, get_clock
from app.core.security import require_consented_user
from app.water.dependencies import get_water_service
from app.water.schemas import (
    ContainerPresetsResponse,
    ContainerPresetsUpdateRequest,
    HistoryResponse,
    WaterLogCreateRequest,
    WaterLogCreateResponse,
    WaterLogDeleteResponse,
    WaterLogListResponse,
    WaterLogMutationResponse,
    WaterLogUpdateRequest,
)
from app.water.service import WaterService

water_logs_router = APIRouter(prefix="/water-logs", tags=["water"])
containers_router = APIRouter(prefix="/containers", tags=["containers"])
history_router = APIRouter(prefix="/history", tags=["history"])


@water_logs_router.post(
    "",
    response_model=WaterLogCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_water_log(
    payload: WaterLogCreateRequest,
    response: Response,
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> WaterLogCreateResponse:
    """Create a hydration log idempotently by device UUID."""
    result = await service.create_log(current_user, payload, clock.now_utc())
    if result.duplicate:
        response.status_code = status.HTTP_200_OK
    return result


@water_logs_router.get("", response_model=WaterLogListResponse)
async def list_water_logs(
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    from_date: Annotated[date | None, Query(alias="from")] = None,
    to_date: Annotated[date | None, Query(alias="to")] = None,
) -> WaterLogListResponse:
    """List hydration logs filtered by local date range (defaults to today)."""
    return await service.list_logs(
        current_user,
        from_date=from_date,
        to_date=to_date,
        now_utc=clock.now_utc(),
    )


@water_logs_router.patch("/{log_id}", response_model=WaterLogMutationResponse)
async def update_water_log(
    log_id: UUID,
    payload: WaterLogUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> WaterLogMutationResponse:
    """Edit an existing hydration log and recalculate pet state and points."""
    return await service.update_log(current_user, log_id, payload, clock.now_utc())


@water_logs_router.delete("/{log_id}", response_model=WaterLogDeleteResponse)
async def delete_water_log(
    log_id: UUID,
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
    clock: Annotated[ClockPort, Depends(get_clock)],
) -> WaterLogDeleteResponse:
    """Delete a hydration log (e.g. undo) and recalculate pet state and points."""
    return await service.delete_log(current_user, log_id, clock.now_utc())


@containers_router.get("", response_model=ContainerPresetsResponse)
async def get_containers(
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
) -> ContainerPresetsResponse:
    """Return user's cup and bottle presets."""
    return await service.get_containers(current_user)


@containers_router.put("", response_model=ContainerPresetsResponse)
async def update_containers(
    payload: ContainerPresetsUpdateRequest,
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
) -> ContainerPresetsResponse:
    """Replace user's cup and bottle presets."""
    return await service.update_containers(current_user, payload)


@history_router.get("", response_model=HistoryResponse)
async def get_history(
    current_user: Annotated[User, Depends(require_consented_user)],
    service: Annotated[WaterService, Depends(get_water_service)],
    clock: Annotated[ClockPort, Depends(get_clock)],
    days: Annotated[int, Query(ge=1, le=90)] = 7,
) -> HistoryResponse:
    """Return daily hydration history (up to 7 days free; >7 requires Premium)."""
    return await service.get_history(current_user, days=days, now_utc=clock.now_utc())
