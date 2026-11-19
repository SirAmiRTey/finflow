import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    """Test GET /health endpoint."""
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["app"] == "FinFlow"


@pytest.mark.asyncio
async def test_root_endpoint(client: AsyncClient):
    """Test GET / root endpoint."""
    response = await client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert "به سرویس مدیریت مالی FinFlow خوش آمدید" in data["message"]
    assert data["docs_url"] == "/docs"
