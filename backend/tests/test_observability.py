import asyncio
import json
import logging
import uuid
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.core import logging as obs_logging
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.main import app


@pytest.fixture(autouse=True)
def _reset_alert_cooldown():
    obs_logging.reset_alert_state()
    yield
    obs_logging.reset_alert_state()


def _is_uuid4(value: str) -> bool:
    try:
        parsed = uuid.UUID(value, version=4)
        return str(parsed) == value
    except (ValueError, AttributeError, TypeError):
        return False


@pytest.mark.asyncio
async def test_request_id_valid_echoed_and_context_reset(unauth_client: AsyncClient):
    custom_id = "req_abc-123.XYZ"
    res = await unauth_client.get("/health", headers={"X-Request-ID": custom_id})
    assert res.status_code == 200
    assert res.headers.get("X-Request-ID") == custom_id
    assert obs_logging.get_request_id() is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "bad_id",
    [
        "",
        "   ",
        "bad id with spaces",
        "bad/slash",
        "bad;injection",
        "a" * 65,
        "req\nheader-inject",
    ],
)
async def test_request_id_invalid_replaced_with_uuid4(unauth_client: AsyncClient, bad_id: str):
    if "\n" in bad_id:
        assert obs_logging.resolve_request_id(bad_id) != bad_id
        assert _is_uuid4(obs_logging.resolve_request_id(bad_id))
        return
    res = await unauth_client.get("/health", headers={"X-Request-ID": bad_id})
    assert res.status_code == 200
    echoed = res.headers.get("X-Request-ID")
    assert echoed is not None
    assert echoed != bad_id
    assert _is_uuid4(echoed)


@pytest.mark.asyncio
async def test_request_id_generated_when_missing_and_echoed_on_404(unauth_client: AsyncClient):
    res_ok = await unauth_client.get("/health")
    assert res_ok.status_code == 200
    assert _is_uuid4(res_ok.headers.get("X-Request-ID", ""))

    custom_id = "not-found-req-42"
    res_404 = await unauth_client.get("/does-not-exist", headers={"X-Request-ID": custom_id})
    assert res_404.status_code == 404
    assert res_404.headers.get("X-Request-ID") == custom_id


@pytest.mark.asyncio
async def test_request_id_echoed_on_unhandled_500_exception(monkeypatch):
    class ExplodingSession:
        async def execute(self, *args, **kwargs):
            raise RuntimeError("boom secret=super-secret")

    async def boom_route():
        raise RuntimeError("unhandled boom password=hunter2")

    route_path = "/__test_unhandled_500__"
    app.add_api_route(route_path, boom_route, methods=["GET"])
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            res = await ac.get(route_path, headers={"X-Request-ID": "err-req-500"})
        assert res.status_code == 500
        assert res.headers.get("X-Request-ID") == "err-req-500"
        assert res.json() == {"detail": "Internal Server Error"}
        assert "hunter2" not in res.text
        assert obs_logging.get_request_id() is None
    finally:
        app.router.routes = [r for r in app.router.routes if getattr(r, "path", None) != route_path]


@pytest.mark.asyncio
async def test_cors_allows_idempotency_key_and_exposes_headers(unauth_client: AsyncClient):
    origin = "http://localhost:5173"
    preflight = await unauth_client.options(
        "/api/v1/transactions/quick-entry",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization,Content-Type,Idempotency-Key",
            "X-Request-ID": "cors-preflight-1",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("X-Request-ID") == "cors-preflight-1"
    allowed = {
        h.strip().lower()
        for h in preflight.headers.get("access-control-allow-headers", "").split(",")
        if h.strip()
    }
    assert "idempotency-key" in allowed

    actual = await unauth_client.get("/health", headers={"Origin": origin})
    assert actual.status_code == 200
    exposed = {
        h.strip().lower()
        for h in actual.headers.get("access-control-expose-headers", "").split(",")
        if h.strip()
    }
    assert {"x-total-count", "x-idempotent-replayed", "x-request-id"}.issubset(exposed)


def test_json_formatter_binds_request_id_and_redacts_secrets():
    formatter = obs_logging.JsonFormatter()
    token = obs_logging.request_id_ctx.set("ctx-req-99")
    try:
        record = logging.LogRecord(
            name="finflow.test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg=(
                "Auth header Authorization: Bearer secret-bearer-123 "
                "jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature12345 "
                "Cookie: finflow_access=abc123; finflow_refresh=xyz789 "
                "password=my-plain-password"
            ),
            args=(),
            exc_info=None,
        )
        record.headers = {
            "Authorization": "Bearer nested-secret",
            "Cookie": "finflow_access=cookie-val",
            "X-Safe": "visible",
        }
        record.password = "direct-password"
        record.token = "direct-token"
        record.nested = [{"api_key": "k-999", "label": "ok"}]

        formatted = formatter.format(record)
    finally:
        obs_logging.request_id_ctx.reset(token)

    data = json.loads(formatted)
    assert data["level"] == "INFO"
    assert data["logger"] == "finflow.test"
    assert data["request_id"] == "ctx-req-99"
    assert "timestamp" in data

    # Secrets must not appear anywhere in serialized output
    for leaked in (
        "secret-bearer-123",
        "eyJhbGciOiJIUzI1NiJ9",
        "abc123",
        "xyz789",
        "my-plain-password",
        "nested-secret",
        "cookie-val",
        "direct-password",
        "direct-token",
        "k-999",
    ):
        assert leaked not in formatted

    # Non-sensitive fields remain intact
    assert data["headers"]["X-Safe"] == "visible"
    assert data["nested"][0]["label"] == "ok"


def test_configure_logging_is_idempotent():
    obs_logging.configure_logging()
    obs_logging.configure_logging()
    json_handlers = [
        h for h in logging.getLogger().handlers if getattr(h, "_finflow_json_handler", False)
    ]
    assert len(json_handlers) == 1


@pytest.mark.asyncio
async def test_5xx_webhook_cooldown_zero_pii_and_fail_safe(monkeypatch):
    posted: list[tuple[str, dict]] = []
    fail_next = {"value": False}

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, json):
            if fail_next["value"]:
                raise httpx.ConnectError("webhook down")
            posted.append((url, json))
            return MagicMock(status_code=200)

    monkeypatch.setattr(obs_logging.httpx, "AsyncClient", FakeAsyncClient)
    monkeypatch.setattr(settings, "ALERT_WEBHOOK_URL", "https://alerts.example.invalid/hook")

    class FailingSession:
        async def execute(self, *args, **kwargs):
            raise RuntimeError("db down")

    async def override_get_db():
        yield FailingSession()

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            # 1. 404 must NOT trigger webhook
            r404 = await ac.get("/no-such-page?email=user@example.com")
            assert r404.status_code == 404
            await asyncio.sleep(0)
            assert len(posted) == 0

            # 2. First 503 on /readyz triggers webhook with zero PII
            r1 = await ac.get(
                "/readyz?email=user@example.com&token=secret-qs",
                headers={
                    "X-Request-ID": "alert-req-1",
                    "Authorization": "Bearer secret-auth",
                    "Cookie": "finflow_access=secret-cookie",
                },
            )
            assert r1.status_code == 503
            await asyncio.sleep(0)
            assert len(posted) == 1
            url, payload = posted[0]
            assert url == "https://alerts.example.invalid/hook"
            assert set(payload.keys()) == {
                "event",
                "method",
                "path",
                "status_code",
                "request_id",
                "timestamp",
            }
            assert payload["event"] == "http_5xx"
            assert payload["method"] == "GET"
            assert payload["path"] == "/readyz"
            assert payload["status_code"] == 503
            assert payload["request_id"] == "alert-req-1"
            serialized = json.dumps(payload)
            for pii in ("user@example.com", "secret-qs", "secret-auth", "secret-cookie"):
                assert pii not in serialized

            # 3. Second 503 on same path within 60s is rate-limited
            r2 = await ac.get("/readyz", headers={"X-Request-ID": "alert-req-2"})
            assert r2.status_code == 503
            await asyncio.sleep(0)
            assert len(posted) == 1

            # 4. Different path triggers independently and webhook failure never breaks response
            fail_next["value"] = True
            boom_path = "/__test_alert_fail_safe__"

            async def boom_route():
                raise RuntimeError("boom")

            app.add_api_route(boom_path, boom_route, methods=["GET"])
            try:
                r3 = await ac.get(boom_path, headers={"X-Request-ID": "alert-req-3"})
                assert r3.status_code == 500
                assert r3.headers.get("X-Request-ID") == "alert-req-3"
                await asyncio.sleep(0)
            finally:
                app.router.routes = [
                    r for r in app.router.routes if getattr(r, "path", None) != boom_path
                ]
    finally:
        app.dependency_overrides.clear()

    # 5. Cooldown helper allows sending again after 60s
    obs_logging.reset_alert_state()
    assert obs_logging.should_send_5xx_alert("/readyz", now=100.0) is True
    assert obs_logging.should_send_5xx_alert("/readyz", now=159.9) is False
    assert obs_logging.should_send_5xx_alert("/readyz", now=160.0) is True


@pytest.mark.asyncio
async def test_5xx_webhook_skipped_when_unconfigured(monkeypatch):
    mock_post = AsyncMock()
    monkeypatch.setattr(obs_logging, "send_5xx_alert_webhook", mock_post)
    monkeypatch.setattr(settings, "ALERT_WEBHOOK_URL", None)

    assert obs_logging.schedule_5xx_alert("GET", "/readyz", 503, "req-1", None) is False
    assert obs_logging.schedule_5xx_alert("GET", "/readyz", 503, "req-2", "   ") is False
    mock_post.assert_not_awaited()
