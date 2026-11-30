from datetime import UTC, date, datetime
from uuid import uuid4

import pytest
from pydantic import BaseModel, ValidationError

from app.core.errors import (
    DEFAULT_ERROR_MESSAGES,
    DEFAULT_ERROR_STATUS_CODES,
    AppError,
    ErrorCode,
)
from app.goal.schemas import (
    DEFAULT_GOAL_ML,
    GOAL_MIN_ML,
    GoalResponse,
    GoalUpdateRequest,
)
from app.pet.schemas import (
    PET_MAX_LIVES,
    PetResponse,
    PetTodaySummary,
    PetUpdateRequest,
)
from app.water.schemas import (
    ContainerPresetItem,
    ContainerPresetsResponse,
    ContainerPresetsUpdateRequest,
    WaterLogCreateRequest,
    WaterLogCreateResponse,
    WaterLogDeleteResponse,
    WaterLogListResponse,
    WaterLogMutationResponse,
    WaterLogResponse,
    WaterLogUpdateRequest,
)


def _sample_pet(now: datetime) -> PetResponse:
    return PetResponse(
        id=str(uuid4()),
        name="Pingo",
        color="blue",
        state="happy",
        lives=2,
        max_lives=PET_MAX_LIVES,
        streak=1,
        days_to_next_life=6,
        points=10,
        pause_until=None,
        needs_setup=False,
        today=PetTodaySummary(
            date=date(2026, 11, 30),
            total_ml=250,
            goal_ml=DEFAULT_GOAL_ML,
            logs=1,
            last_log_at=now,
            safety_cap_ml=4000,
            safety_cap_reached=False,
        ),
        pending_events=["celebrate"],
    )


def test_phase2_error_codes_and_statuses() -> None:
    expected_phase2_codes = {
        "FUTURE_DATE": 422,
        "RETRO_LIMIT": 422,
        "GOAL_ABOVE_CAP": 422,
        "GOAL_BELOW_MIN": 422,
        "WATER_LOG_NOT_FOUND": 404,
        "PET_NOT_FOUND": 404,
    }
    for code_name, expected_status in expected_phase2_codes.items():
        code = ErrorCode(code_name)
        assert DEFAULT_ERROR_STATUS_CODES[code] == expected_status
        assert DEFAULT_ERROR_MESSAGES[code]
        err = AppError(code)
        assert err.status_code == expected_status
        assert err.to_response().model_dump() == {
            "code": code_name,
            "message": DEFAULT_ERROR_MESSAGES[code],
        }


def test_pet_schemas_validation() -> None:
    now = datetime.now(tz=UTC)
    pet = _sample_pet(now)
    assert pet.max_lives == 4
    assert pet.today.safety_cap_reached is False

    update = PetUpdateRequest(name="  Gotinha  ", color="teal")
    assert update.name == "Gotinha"
    assert update.color == "teal"

    partial_color_only = PetUpdateRequest(color="lilac")
    assert partial_color_only.name is None
    assert partial_color_only.color == "lilac"

    with pytest.raises(ValidationError):
        PetUpdateRequest(name="   ")

    with pytest.raises(ValidationError):
        PetUpdateRequest(name="A" * 21)

    with pytest.raises(ValidationError):
        PetUpdateRequest.model_validate({"color": "pink"})

    with pytest.raises(ValidationError):
        PetUpdateRequest.model_validate({"name": "Pingo", "weight": 60})


def test_water_log_schemas_validation() -> None:
    now = datetime.now(tz=UTC)
    log_id = uuid4()

    req = WaterLogCreateRequest(
        id=log_id,
        logged_at=now,
        volume_ml=250,
        container="cup",
        drink="tea",
        source="widget",
    )
    assert req.id == log_id
    assert req.drink == "tea"
    assert req.source == "widget"

    default_req = WaterLogCreateRequest(id=log_id, logged_at=now, volume_ml=500)
    assert default_req.container == "cup"
    assert default_req.drink == "water"
    assert default_req.source == "tap"

    # Naive timestamps without timezone offset must fail
    with pytest.raises(ValidationError):
        WaterLogCreateRequest.model_validate(
            {
                "id": str(log_id),
                "logged_at": "2026-11-30T15:00:00",
                "volume_ml": 250,
            }
        )

    with pytest.raises(ValidationError):
        WaterLogCreateRequest(id=log_id, logged_at=now, volume_ml=0)

    with pytest.raises(ValidationError):
        WaterLogCreateRequest(id=log_id, logged_at=now, volume_ml=2001)

    with pytest.raises(ValidationError):
        WaterLogCreateRequest.model_validate(
            {
                "id": str(log_id),
                "logged_at": now.isoformat(),
                "volume_ml": 250,
                "calories": 0,
            }
        )

    update_req = WaterLogUpdateRequest(volume_ml=300, drink="coffee")
    assert update_req.volume_ml == 300
    assert update_req.logged_at is None

    with pytest.raises(ValidationError):
        WaterLogUpdateRequest.model_validate({"logged_at": "2026-11-30T10:00:00"})

    log_resp = WaterLogResponse(
        id=str(log_id),
        logged_at=now,
        volume_ml=250,
        container="cup",
        drink="water",
        source="tap",
        created_at=now,
    )
    pet = _sample_pet(now)
    create_resp = WaterLogCreateResponse(
        log=log_resp,
        pet=pet,
        events=["celebrate"],
        points_awarded=10,
        duplicate=False,
    )
    assert create_resp.duplicate is False
    assert WaterLogListResponse(items=[log_resp]).items[0].id == str(log_id)
    assert WaterLogMutationResponse(log=log_resp, pet=pet).log.volume_ml == 250
    assert WaterLogDeleteResponse(deleted_id=str(log_id), pet=pet).deleted_id == str(log_id)


def test_container_presets_and_goal_schemas_validation() -> None:
    presets = ContainerPresetsUpdateRequest(
        items=[
            ContainerPresetItem(kind="cup", volume_ml=250, is_default=True),
            ContainerPresetItem(kind="bottle", volume_ml=500, is_default=False),
        ]
    )
    assert len(presets.items) == 2

    # Reject missing bottle or duplicate cup
    with pytest.raises(ValidationError):
        ContainerPresetsUpdateRequest(
            items=[
                ContainerPresetItem(kind="cup", volume_ml=250, is_default=True),
                ContainerPresetItem(kind="cup", volume_ml=300, is_default=False),
            ]
        )

    # Reject zero or two defaults
    with pytest.raises(ValidationError):
        ContainerPresetsUpdateRequest(
            items=[
                ContainerPresetItem(kind="cup", volume_ml=250, is_default=False),
                ContainerPresetItem(kind="bottle", volume_ml=500, is_default=False),
            ]
        )
    with pytest.raises(ValidationError):
        ContainerPresetsUpdateRequest(
            items=[
                ContainerPresetItem(kind="cup", volume_ml=250, is_default=True),
                ContainerPresetItem(kind="bottle", volume_ml=500, is_default=True),
            ]
        )

    # Reject below 50 ml or above 2000 ml
    with pytest.raises(ValidationError):
        ContainerPresetItem(kind="cup", volume_ml=49, is_default=True)
    with pytest.raises(ValidationError):
        ContainerPresetItem(kind="bottle", volume_ml=2001, is_default=False)

    # GoalUpdateRequest permits >0 so service enforces GOAL_BELOW_MIN & GOAL_ABOVE_CAP
    assert GoalUpdateRequest(goal_ml=300).goal_ml == 300
    assert GoalUpdateRequest(goal_ml=5000).goal_ml == 5000
    with pytest.raises(ValidationError):
        GoalUpdateRequest(goal_ml=0)

    goal_resp = GoalResponse(
        goal_ml=DEFAULT_GOAL_ML,
        min_goal_ml=GOAL_MIN_ML,
        safety_cap_ml=4000,
        valid_from=date(2026, 11, 30),
    )
    assert goal_resp.min_goal_ml == 500


def test_phase2_from_attributes_coerces_uuid_and_rejects_body_fields() -> None:
    now = datetime.now(tz=UTC)
    pet_uuid = uuid4()
    log_uuid = uuid4()

    class OrmToday:
        date = date(2026, 11, 30)
        total_ml = 250
        goal_ml = 2000
        logs = 1
        last_log_at = now
        safety_cap_ml = 4000
        safety_cap_reached = False

    class OrmPet:
        id = pet_uuid
        name = "Pingo"
        color = "blue"
        state = "happy"
        lives = 2
        max_lives = 4
        streak = 1
        days_to_next_life = 6
        points = 10
        pause_until = None
        needs_setup = False
        today = OrmToday()
        pending_events: list[str] = []

    class OrmLog:
        id = log_uuid
        logged_at = now
        volume_ml = 250
        container = "cup"
        drink = "water"
        source = "tap"
        created_at = now

    pet_model = PetResponse.model_validate(OrmPet())
    assert pet_model.id == str(pet_uuid)

    log_model = WaterLogResponse.model_validate(OrmLog())
    assert log_model.id == str(log_uuid)

    forbidden_fields = {"age", "weight", "height", "body_type", "calories"}
    for model_cls in (
        PetUpdateRequest,
        PetResponse,
        WaterLogCreateRequest,
        WaterLogUpdateRequest,
        GoalUpdateRequest,
        ContainerPresetsUpdateRequest,
    ):
        assert forbidden_fields.isdisjoint(model_cls.model_fields.keys())


@pytest.mark.parametrize(
    "model_cls",
    [
        PetTodaySummary,
        PetResponse,
        PetUpdateRequest,
        WaterLogCreateRequest,
        WaterLogUpdateRequest,
        WaterLogResponse,
        WaterLogCreateResponse,
        WaterLogListResponse,
        WaterLogMutationResponse,
        WaterLogDeleteResponse,
        ContainerPresetItem,
        ContainerPresetsUpdateRequest,
        ContainerPresetsResponse,
        GoalUpdateRequest,
        GoalResponse,
    ],
)
def test_all_phase2_contract_models_generate_json_schema(model_cls: type[BaseModel]) -> None:
    schema = model_cls.model_json_schema()
    assert isinstance(schema, dict)
    assert "properties" in schema
