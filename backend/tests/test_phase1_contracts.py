from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from pydantic import BaseModel, ValidationError

from app.account.schemas import (
    ACCOUNT_DELETION_GRACE_PERIOD_DAYS,
    AccountDeletionResponse,
    AccountProfileResponse,
    AuthProvider,
)
from app.auth.schemas import (
    AuthSessionResponse,
    EmailLoginRequest,
    EmailSignupRequest,
    EmailVerifyRequest,
    EmailVerifyResponse,
    LogoutRequest,
    LogoutResponse,
    OAuthLoginRequest,
    RefreshTokenRequest,
    TokenPairResponse,
)
from app.consent.schemas import (
    ConsentListResponse,
    ConsentRecord,
    ConsentSubmitItem,
    ConsentSubmitRequest,
)
from app.core.errors import (
    DEFAULT_ERROR_MESSAGES,
    DEFAULT_ERROR_STATUS_CODES,
    AppError,
    ErrorCode,
    ErrorResponse,
)
from app.export.schemas import AccountExportResponse, ExportAccountData


def _sample_consents(now: datetime) -> list[ConsentRecord]:
    return [
        ConsentRecord(
            id=uuid4(),
            document="terms_privacy",
            version="1.0",
            accepted_at=now,
        ),
        ConsentRecord(
            id=uuid4(),
            document="hydration_data",
            version="1.0",
            accepted_at=now,
        ),
    ]


def _sample_profile(now: datetime) -> AccountProfileResponse:
    return AccountProfileResponse(
        id=uuid4(),
        auth_provider=AuthProvider.EMAIL,
        email="ana@example.com",
        display_name="Ana",
        email_verified=True,
        timezone="America/Sao_Paulo",
        city=None,
        created_at=now,
        deleted_at=None,
        deletion_scheduled_for=None,
        has_required_consents=True,
        consents=_sample_consents(now),
    )


def test_error_codes_and_app_error_serialization() -> None:
    expected_phase1_codes = {
        "INVALID_CREDENTIALS",
        "EMAIL_ALREADY_EXISTS",
        "INVALID_OAUTH_TOKEN",
        "INVALID_VERIFICATION_TOKEN",
        "INVALID_REFRESH_TOKEN",
        "RATE_LIMITED",
        "ACCOUNT_DELETED",
        "MISSING_REQUIRED_CONSENTS",
        "UNAUTHORIZED",
        "VALIDATION_ERROR",
    }
    assert expected_phase1_codes.issubset({code.value for code in ErrorCode})
    assert set(DEFAULT_ERROR_STATUS_CODES.keys()) == set(ErrorCode)
    assert set(DEFAULT_ERROR_MESSAGES.keys()) == set(ErrorCode)

    error = AppError(ErrorCode.RATE_LIMITED, headers={"Retry-After": "60"})
    assert error.status_code == 429
    assert error.headers == {"Retry-After": "60"}
    payload = error.to_response()
    assert isinstance(payload, ErrorResponse)
    assert payload.model_dump() == {
        "code": "RATE_LIMITED",
        "message": DEFAULT_ERROR_MESSAGES[ErrorCode.RATE_LIMITED],
    }

    custom_error = AppError(
        ErrorCode.INVALID_CREDENTIALS,
        message="Custom error message.",
        status_code=401,
    )
    assert custom_error.to_response().model_dump() == {
        "code": "INVALID_CREDENTIALS",
        "message": "Custom error message.",
    }


def test_oauth_login_request_validation() -> None:
    req = OAuthLoginRequest(id_token="  apple-jwt-token  ", timezone="America/Sao_Paulo")
    assert req.id_token == "apple-jwt-token"
    assert req.timezone == "America/Sao_Paulo"

    req_no_tz = OAuthLoginRequest(id_token="google-token")
    assert req_no_tz.timezone is None

    with pytest.raises(ValidationError):
        OAuthLoginRequest(id_token="   ")

    with pytest.raises(ValidationError):
        OAuthLoginRequest.model_validate({"id_token": 123})

    with pytest.raises(ValidationError):
        OAuthLoginRequest(id_token="token", timezone="Invalid Zone")

    with pytest.raises(ValidationError):
        OAuthLoginRequest(id_token="token", timezone="Fake/Timezone")

    with pytest.raises(ValidationError):
        OAuthLoginRequest.model_validate({"id_token": "token", "extra_field": "nope"})


def test_email_signup_and_login_request_validation() -> None:
    signup = EmailSignupRequest(
        email="  Pessoa@Example.COM ",
        password=" my passphrase ",
        display_name="  Ana Clara  ",
        timezone="UTC",
    )
    assert signup.email == "pessoa@example.com"
    assert signup.password == " my passphrase "
    assert signup.display_name == "Ana Clara"
    assert signup.timezone == "UTC"

    signup_blank_name = EmailSignupRequest(
        email="ana@example.com",
        password="password123",
        display_name="   ",
    )
    assert signup_blank_name.display_name is None

    with pytest.raises(ValidationError):
        EmailSignupRequest(
            email="ana@example.com",
            password="password123",
            display_name="a" * 81,
        )

    with pytest.raises(ValidationError):
        EmailSignupRequest.model_validate(
            {
                "email": "ana@example.com",
                "password": "password123",
                "display_name": 123,
            }
        )

    with pytest.raises(ValidationError):
        EmailSignupRequest(email="not-an-email", password="password123")

    with pytest.raises(ValidationError):
        EmailSignupRequest(email="ana@domain..com", password="password123")

    with pytest.raises(ValidationError):
        EmailSignupRequest(email="ana@example.com", password="short")

    with pytest.raises(ValidationError):
        EmailSignupRequest(email="ana@example.com", password="        ")

    for forbidden_field in ("age", "weight", "height", "body_type"):
        with pytest.raises(ValidationError):
            EmailSignupRequest.model_validate(
                {
                    "email": "ana@example.com",
                    "password": "password123",
                    forbidden_field: 25,
                }
            )

    login = EmailLoginRequest(email="ANA@EXAMPLE.COM", password="pw")
    assert login.email == "ana@example.com"
    assert login.password == "pw"

    with pytest.raises(ValidationError):
        EmailLoginRequest(email="ana@example.com", password="")


def test_verify_refresh_logout_and_session_schemas() -> None:
    verify_req = EmailVerifyRequest(token="  verify-123  ")
    assert verify_req.token == "verify-123"
    assert EmailVerifyResponse().email_verified is True

    refresh_req = RefreshTokenRequest(refresh_token="  refresh-abc  ")
    assert refresh_req.refresh_token == "refresh-abc"

    logout_req = LogoutRequest(refresh_token="  refresh-abc  ")
    assert logout_req.refresh_token == "refresh-abc"
    assert LogoutResponse().revoked is True

    token_pair = TokenPairResponse(
        access_token="jwt-access",
        refresh_token="jwt-refresh",
        expires_in=1800,
    )
    assert token_pair.token_type == "bearer"

    now = datetime.now(tz=UTC)
    session = AuthSessionResponse(
        access_token="jwt-access",
        refresh_token="jwt-refresh",
        expires_in=1800,
        is_new_user=True,
        reactivation_canceled=False,
        user=_sample_profile(now),
    )
    dumped = session.model_dump()
    assert dumped["token_type"] == "bearer"
    assert dumped["is_new_user"] is True
    assert dumped["user"]["has_required_consents"] is True


def test_consent_schemas_validation() -> None:
    req = ConsentSubmitRequest(
        consents=[
            ConsentSubmitItem(document="terms_privacy", version=" 1.0 "),
            ConsentSubmitItem(document="hydration_data", version="1.0"),
        ]
    )
    assert req.consents[0].version == "1.0"

    single_req = ConsentSubmitRequest(
        consents=[ConsentSubmitItem(document="terms_privacy", version="1.0")]
    )
    assert len(single_req.consents) == 1

    with pytest.raises(ValidationError):
        ConsentSubmitRequest(consents=[])

    with pytest.raises(ValidationError):
        ConsentSubmitRequest(
            consents=[
                ConsentSubmitItem(document="terms_privacy", version="1.0"),
                ConsentSubmitItem(document="terms_privacy", version="1.1"),
            ]
        )

    with pytest.raises(ValidationError):
        ConsentSubmitRequest.model_validate(
            {"consents": [{"document": "marketing", "version": "1.0"}]}
        )

    with pytest.raises(ValidationError):
        ConsentSubmitItem(document="terms_privacy", version="   ")

    with pytest.raises(ValidationError):
        ConsentSubmitItem.model_validate({"document": "terms_privacy", "version": 123})

    now = datetime.now(tz=UTC)
    resp = ConsentListResponse(has_required_consents=True, consents=_sample_consents(now))
    assert resp.has_required_consents is True


def test_from_attributes_and_privacy_safety_invariants() -> None:
    now = datetime.now(tz=UTC)

    class OrmConsent:
        id = uuid4()
        document = "terms_privacy"
        version = "1.0"
        accepted_at = now

    class OrmAccount:
        id = uuid4()
        auth_provider = "apple"
        email = None
        display_name = None
        email_verified = True
        timezone = "America/Sao_Paulo"
        city = None
        created_at = now
        deleted_at = None
        deletion_scheduled_for = None
        has_required_consents = False
        consents = [OrmConsent()]

    profile = AccountProfileResponse.model_validate(OrmAccount())
    assert profile.auth_provider == AuthProvider.APPLE
    assert profile.email is None
    assert len(profile.consents) == 1

    export_account = ExportAccountData.model_validate(OrmAccount())
    assert export_account.id == profile.id

    forbidden_fields = {
        "age",
        "weight",
        "height",
        "body_type",
        "coordinates",
        "latitude",
        "longitude",
        "password_hash",
    }
    for model_cls in (
        OAuthLoginRequest,
        EmailSignupRequest,
        EmailLoginRequest,
        AccountProfileResponse,
        AccountExportResponse,
        ExportAccountData,
    ):
        assert forbidden_fields.isdisjoint(model_cls.model_fields.keys())


def test_account_deletion_and_export_schemas() -> None:
    now = datetime.now(tz=UTC)
    scheduled = now + timedelta(days=ACCOUNT_DELETION_GRACE_PERIOD_DAYS)
    deletion = AccountDeletionResponse(
        deleted_at=now,
        deletion_scheduled_for=scheduled,
    )
    assert deletion.grace_period_days == 30

    account_data = ExportAccountData(
        id=uuid4(),
        auth_provider=AuthProvider.GOOGLE,
        email="ana@example.com",
        display_name="Ana",
        email_verified=True,
        timezone="America/Sao_Paulo",
        city=None,
        created_at=now,
    )
    assert "password_hash" not in ExportAccountData.model_fields
    assert "password_hash" not in AccountProfileResponse.model_fields

    export_payload = AccountExportResponse(
        exported_at=now,
        account=account_data,
        consents=_sample_consents(now),
    )
    assert export_payload.pet is None
    assert export_payload.water_logs == []
    assert export_payload.daily_goals == []
    assert export_payload.container_presets == []
    assert export_payload.reminders == []
    assert export_payload.points_events == []


@pytest.mark.parametrize(
    "model_cls",
    [
        ErrorResponse,
        OAuthLoginRequest,
        EmailSignupRequest,
        EmailVerifyRequest,
        EmailVerifyResponse,
        EmailLoginRequest,
        RefreshTokenRequest,
        LogoutRequest,
        LogoutResponse,
        TokenPairResponse,
        AuthSessionResponse,
        ConsentSubmitItem,
        ConsentSubmitRequest,
        ConsentRecord,
        ConsentListResponse,
        AccountProfileResponse,
        AccountDeletionResponse,
        AccountExportResponse,
    ],
)
def test_all_contract_models_generate_json_schema(model_cls: type[BaseModel]) -> None:
    schema = model_cls.model_json_schema()
    assert isinstance(schema, dict)
    assert "properties" in schema
