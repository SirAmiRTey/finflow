import importlib
import pytest
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    """Test GET /health endpoint."""
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["version"] == "2.3.0"


@pytest.mark.asyncio
async def test_root_endpoint(client: AsyncClient):
    """Test GET / root endpoint."""
    response = await client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "به سرویس مدیریت مالی FinFlow خوش آمدید" in data["message"]
    assert data["docs_url"] == "/docs"


@pytest.mark.asyncio
async def test_production_disables_docs_and_openapi(monkeypatch):
    """Test that production mode disables /docs, /redoc, and /openapi.json."""
    import backend.app.main as main_mod
    from backend.app.core.config import settings

    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    prod_main = importlib.reload(main_mod)
    try:
        transport = ASGITransport(app=prod_main.app)
        async with AsyncClient(transport=transport, base_url="http://test") as prod_client:
            for path in ("/docs", "/redoc", "/openapi.json"):
                res = await prod_client.get(path)
                assert res.status_code == 404, f"Expected 404 for {path} in production"

            health = await prod_client.get("/health")
            assert health.status_code == 200
            assert health.json() == {"status": "healthy", "version": "2.3.0"}

            root = await prod_client.get("/")
            assert root.status_code == 200
            assert root.json()["docs_url"] is None
    finally:
        monkeypatch.undo()
        importlib.reload(main_mod)
