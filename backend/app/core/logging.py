import asyncio
import json
import logging
import re
import sys
import time
import uuid
from contextvars import ContextVar
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

REQUEST_ID_HEADER = "X-Request-ID"
REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,64}\Z")
REDACTED = "[REDACTED]"
ALERT_COOLDOWN_SECONDS = 60.0
MAX_ALERT_TRACKED_PATHS = 1000

request_id_ctx: ContextVar[Optional[str]] = ContextVar("request_id", default=None)

_STANDARD_RECORD_ATTRS = frozenset(
    {
        "args",
        "asctime",
        "created",
        "exc_info",
        "exc_text",
        "filename",
        "funcName",
        "levelname",
        "levelno",
        "lineno",
        "module",
        "msecs",
        "message",
        "msg",
        "name",
        "pathname",
        "process",
        "processName",
        "relativeCreated",
        "stack_info",
        "taskName",
        "thread",
        "threadName",
    }
)

_SENSITIVE_KEY_PATTERN = re.compile(
    r"(authorization|cookie|set[-_]?cookie|password|passwd|secret|"
    r"token|api[-_]?key|credential|session[-_]?id|finflow_access|finflow_refresh)",
    re.IGNORECASE,
)

_JWT_PATTERN = re.compile(r"\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b")
_AUTH_SCHEME_PATTERN = re.compile(r"(?i)\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+")
_COOKIE_HEADER_PATTERN = re.compile(r"(?i)\b(Set-Cookie|Cookie)(\s*:\s*)[^\r\n'\"]+")
_KV_SECRET_PATTERN = re.compile(
    r"(?i)\b(authorization|password|passwd|secret|secret_key|token|"
    r"access[_-]?token|refresh[_-]?token|api[-_]?key|credential|"
    r"session[-_]?id|finflow_access|finflow_refresh|set[-_]?cookie|cookie)"
    r"(['\"]?\s*[:=]\s*['\"]?)([^'\"\s,;}\]]+)"
)

_alert_last_sent: dict[str, float] = {}
_pending_alert_tasks: set[asyncio.Task[Any]] = set()
_logger = logging.getLogger(__name__)


def get_request_id() -> Optional[str]:
    """Return the active request ID from context, if any."""
    return request_id_ctx.get()


def resolve_request_id(raw_value: Optional[str]) -> str:
    """Validate an incoming X-Request-ID or generate a fresh UUID4."""
    if isinstance(raw_value, str) and REQUEST_ID_PATTERN.fullmatch(raw_value):
        return raw_value
    return str(uuid.uuid4())


def redact_text(text: str) -> str:
    """Scrub tokens, auth headers, cookies, passwords, and secrets from free text."""
    if not text:
        return text
    redacted = _JWT_PATTERN.sub(REDACTED, text)
    redacted = _AUTH_SCHEME_PATTERN.sub(rf"\1 {REDACTED}", redacted)
    redacted = _COOKIE_HEADER_PATTERN.sub(rf"\1\2{REDACTED}", redacted)
    redacted = _KV_SECRET_PATTERN.sub(rf"\1\2{REDACTED}", redacted)
    return redacted


def redact_value(value: Any, key: Optional[str] = None) -> Any:
    """Recursively redact sensitive keys and secret-like string values."""
    if key is not None and _SENSITIVE_KEY_PATTERN.search(key):
        return REDACTED
    if isinstance(value, dict):
        return {str(k): redact_value(v, key=str(k)) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [redact_value(item) for item in value]
    if isinstance(value, str):
        return redact_text(value)
    return value


class JsonFormatter(logging.Formatter):
    """Structured JSON log formatter with request ID binding and secret redaction."""

    def format(self, record: logging.LogRecord) -> str:
        req_id = getattr(record, "request_id", None) or get_request_id()
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_text(record.getMessage()),
            "request_id": req_id,
        }

        for attr, val in record.__dict__.items():
            if attr in _STANDARD_RECORD_ATTRS or attr == "request_id" or attr.startswith("_"):
                continue
            payload[attr] = redact_value(val, key=attr)

        if record.exc_info:
            payload["exception"] = redact_text(self.formatException(record.exc_info))
        if record.stack_info:
            payload["stack_info"] = redact_text(self.formatStack(record.stack_info))

        return json.dumps(payload, ensure_ascii=False, default=lambda obj: redact_text(str(obj)))


def configure_logging(level: int | str = logging.INFO) -> None:
    """Attach the structured JSON handler to the root logger idempotently."""
    root = logging.getLogger()
    root.setLevel(level)
    for existing in root.handlers:
        if getattr(existing, "_finflow_json_handler", False):
            existing.setFormatter(JsonFormatter())
            return

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    handler._finflow_json_handler = True  # type: ignore[attr-defined]
    root.addHandler(handler)


def reset_alert_state() -> None:
    """Clear cooldown tracking state (used by tests)."""
    _alert_last_sent.clear()


def _prune_stale_alerts(now: float, cooldown_seconds: float) -> None:
    if len(_alert_last_sent) <= MAX_ALERT_TRACKED_PATHS:
        return
    cutoff = now - cooldown_seconds
    expired = [path for path, ts in _alert_last_sent.items() if ts <= cutoff]
    for path in expired:
        _alert_last_sent.pop(path, None)
    if len(_alert_last_sent) > MAX_ALERT_TRACKED_PATHS:
        _alert_last_sent.clear()


def should_send_5xx_alert(
    path: str,
    now: Optional[float] = None,
    cooldown_seconds: float = ALERT_COOLDOWN_SECONDS,
) -> bool:
    """Enforce a per-path cooldown and atomically claim the send slot."""
    clean_path = (path or "/").split("?", 1)[0]
    current = time.monotonic() if now is None else now
    _prune_stale_alerts(current, cooldown_seconds)

    last_sent = _alert_last_sent.get(clean_path)
    if last_sent is not None and (current - last_sent) < cooldown_seconds:
        return False

    _alert_last_sent[clean_path] = current
    return True


def build_5xx_alert_payload(
    method: str,
    path: str,
    status_code: int,
    request_id: Optional[str],
) -> dict[str, Any]:
    """Construct a zero-PII alert payload containing only request metadata."""
    clean_path = (path or "/").split("?", 1)[0]
    return {
        "event": "http_5xx",
        "method": method,
        "path": clean_path,
        "status_code": status_code,
        "request_id": request_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


async def send_5xx_alert_webhook(webhook_url: str, payload: dict[str, Any]) -> None:
    """POST a 5xx metadata alert asynchronously and swallow delivery failures."""
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            await client.post(webhook_url, json=payload)
    except Exception:
        _logger.warning(
            "Failed to deliver 5xx alert webhook",
            extra={"event": "alert_webhook_failed", "status_code": payload.get("status_code")},
        )


def schedule_5xx_alert(
    method: str,
    path: str,
    status_code: int,
    request_id: Optional[str],
    webhook_url: Optional[str],
) -> bool:
    """Schedule a non-blocking, rate-limited 5xx webhook alert if configured."""
    url = (webhook_url or "").strip()
    if not url or status_code < 500:
        return False
    if not should_send_5xx_alert(path):
        return False

    payload = build_5xx_alert_payload(method, path, status_code, request_id)
    try:
        loop = asyncio.get_running_loop()
        task = loop.create_task(send_5xx_alert_webhook(url, payload))
        _pending_alert_tasks.add(task)
        task.add_done_callback(_pending_alert_tasks.discard)
        return True
    except Exception:
        _logger.warning(
            "Failed to schedule 5xx alert webhook",
            extra={"event": "alert_webhook_schedule_failed", "status_code": status_code},
        )
        return False
