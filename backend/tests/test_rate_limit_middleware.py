import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.rate_limit_middleware import IpRateLimitMiddleware


def _build_guarded_app(
    *,
    general_max: int = 4,
    auth_max: int = 2,
    edge_shared_secret: str | None = None,
) -> FastAPI:
    app = FastAPI()
    app.add_middleware(
        IpRateLimitMiddleware,
        api_prefix="/v1",
        general_max=general_max,
        auth_max=auth_max,
        window_seconds=60,
        edge_shared_secret=edge_shared_secret,
        enabled=True,
    )

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/v1/auth/google")
    async def auth_google() -> dict[str, str]:
        return {"ok": "auth"}

    @app.get("/v1/pet")
    async def get_pet() -> dict[str, str]:
        return {"ok": "pet"}

    return app


@pytest.mark.asyncio
async def test_ip_rate_limiter_enforces_strict_auth_bucket_and_ignores_spoofed_xff() -> None:
    app = _build_guarded_app(general_max=5, auth_max=2)
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r1 = await client.post(
            "/v1/auth/google",
            headers={"Fly-Client-IP": "198.51.100.10", "X-Forwarded-For": "1.1.1.1"},
        )
        r2 = await client.post(
            "/v1/auth/google",
            headers={"Fly-Client-IP": "198.51.100.10", "X-Forwarded-For": "2.2.2.2"},
        )
        r3 = await client.post(
            "/v1/auth/google",
            headers={"Fly-Client-IP": "198.51.100.10", "X-Forwarded-For": "3.3.3.3"},
        )
        other_ip = await client.post(
            "/v1/auth/google",
            headers={"Fly-Client-IP": "198.51.100.11"},
        )

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert r3.json()["code"] == "RATE_LIMITED"
    assert int(r3.headers["Retry-After"]) >= 1
    assert other_ip.status_code == 200


@pytest.mark.asyncio
async def test_ip_rate_limiter_never_throttles_health_endpoint() -> None:
    app = _build_guarded_app(general_max=2, auth_max=1)
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        for _ in range(5):
            res = await client.get("/health", headers={"Fly-Client-IP": "198.51.100.20"})
            assert res.status_code == 200


@pytest.mark.asyncio
async def test_edge_shared_secret_blocks_direct_origin_bypass() -> None:
    app = _build_guarded_app(edge_shared_secret="super-secret-edge-token")
    transport = ASGITransport(app=app)

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        health_ok = await client.get("/health")
        blocked = await client.get("/v1/pet")
        wrong = await client.get("/v1/pet", headers={"X-Edge-Secret": "wrong"})
        allowed = await client.get("/v1/pet", headers={"X-Edge-Secret": "super-secret-edge-token"})

    assert health_ok.status_code == 200
    assert blocked.status_code == 403
    assert wrong.status_code == 403
    assert allowed.status_code == 200
