import pytest
from httpx import AsyncClient

from app.core.config import settings


@pytest.mark.asyncio
async def test_public_legal_pages_return_html(client: AsyncClient) -> None:
    privacy = await client.get("/privacy")
    assert privacy.status_code == 200
    assert "text/html" in privacy.headers["content-type"]
    assert "Política de Privacidade" in privacy.text
    assert "pin.go" in privacy.text

    terms = await client.get("/terms")
    assert terms.status_code == 200
    assert "text/html" in terms.headers["content-type"]
    assert "Termos de Uso" in terms.text
    assert "pin.go" in terms.text

    delete_page = await client.get("/delete-account")
    assert delete_page.status_code == 200
    assert "text/html" in delete_page.headers["content-type"]
    assert "Exclusão de Conta" in delete_page.text
    assert "30 dias" in delete_page.text


@pytest.mark.asyncio
async def test_review_demo_otp_login_when_configured(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "review_demo_email", "reviewer@pingo.app")
    monkeypatch.setattr(settings, "review_demo_otp", "424242")

    req_res = await client.post(
        "/v1/auth/email/otp/request",
        json={"email": "reviewer@pingo.app", "purpose": "login", "locale": "en"},
    )
    assert req_res.status_code == 200
    assert req_res.json()["sent"] is True

    bad_res = await client.post(
        "/v1/auth/email/otp/verify",
        json={"email": "reviewer@pingo.app", "purpose": "login", "code": "000000"},
    )
    assert bad_res.status_code == 401

    ok_res = await client.post(
        "/v1/auth/email/otp/verify",
        json={"email": "reviewer@pingo.app", "purpose": "login", "code": "424242"},
    )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["user"]["email"] == "reviewer@pingo.app"
    assert body["access_token"]
