from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import json
from typing import Any, Optional
import uuid

from fastapi import HTTPException, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.idempotency_key import IdempotencyKey

IDEMPOTENCY_HEADER = "Idempotency-Key"
REPLAY_HEADER = "X-Idempotent-Replayed"
MAX_KEY_LENGTH = 128
DEFAULT_TTL_HOURS = 24


@dataclass
class IdempotencyClaim:
    record: Optional[IdempotencyKey] = None
    replay_response: Optional[JSONResponse] = None


def _as_utc(dt: datetime) -> datetime:
    """Normalize naive SQLite timestamps to UTC-aware datetimes."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def normalize_idempotency_key(raw_key: Optional[str]) -> Optional[str]:
    """Validate optional Idempotency-Key header (1..128 trimmed characters)."""
    if raw_key is None:
        return None
    cleaned = raw_key.strip()
    if not cleaned or len(cleaned) > MAX_KEY_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"هدر {IDEMPOTENCY_HEADER} باید بین ۱ تا {MAX_KEY_LENGTH} کاراکتر باشد.",
        )
    return cleaned


def compute_request_hash(
    payload: Any,
    path_params: Optional[dict[str, Any]] = None,
) -> str:
    """Compute canonical SHA-256 hash over request body and path parameters."""
    body = payload.model_dump(mode="json") if isinstance(payload, BaseModel) else jsonable_encoder(payload)
    canonical = json.dumps(
        {"body": body, "path": path_params or {}},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        default=str,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


async def begin_idempotency(
    db: AsyncSession,
    user_id: uuid.UUID,
    endpoint: str,
    raw_key: Optional[str],
    request_hash: str,
    ttl_hours: int = DEFAULT_TTL_HOURS,
) -> IdempotencyClaim:
    """Claim an idempotency key inside the caller's transaction, or return a replay response."""
    key = normalize_idempotency_key(raw_key)
    if key is None:
        return IdempotencyClaim()

    now = datetime.now(timezone.utc)
    stmt = select(IdempotencyKey).where(
        IdempotencyKey.user_id == user_id,
        IdempotencyKey.endpoint == endpoint,
        IdempotencyKey.key == key,
    )
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()

    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        if _as_utc(existing.expires_at) <= now:
            await db.delete(existing)
            await db.flush()
        else:
            if existing.request_hash != request_hash:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="کلید Idempotency-Key قبلاً با درخواست متفاوتی استفاده شده است.",
                )
            if existing.status_code is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="درخواست دیگری با این کلید Idempotency-Key در حال پردازش است.",
                )
            return IdempotencyClaim(
                replay_response=JSONResponse(
                    status_code=existing.status_code,
                    content=existing.response_body,
                    headers={REPLAY_HEADER: "true"},
                )
            )

    record = IdempotencyKey(
        user_id=user_id,
        endpoint=endpoint,
        key=key,
        request_hash=request_hash,
        status_code=None,
        response_body=None,
        created_at=now,
        expires_at=now + timedelta(hours=ttl_hours),
    )
    is_pg = bind is not None and bind.dialect.name == "postgresql"
    try:
        if is_pg:
            async with db.begin_nested():
                db.add(record)
                await db.flush()
        else:
            # SQLite/aiosqlite treats RELEASE of an outermost SAVEPOINT as COMMIT,
            # which breaks outer rollback when an implicit BEGIN has not been sent.
            db.add(record)
            await db.flush()
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="درخواست دیگری با این کلید Idempotency-Key در حال پردازش است.",
        )

    return IdempotencyClaim(record=record)


def complete_idempotency(
    record: Optional[IdempotencyKey],
    status_code: int,
    response_body: Any,
) -> None:
    """Attach final HTTP status and JSON body to an in-flight claim without committing."""
    if record is None:
        return
    record.status_code = status_code
    record.response_body = jsonable_encoder(response_body)


def is_duplicate_reference_error(exc: IntegrityError) -> bool:
    """Check whether an IntegrityError originated from the transaction reference unique index."""
    raw = f"{exc.orig} {exc}".lower()
    return "uq_transactions_user_source_ref" in raw or (
        "reference_number" in raw and ("unique" in raw or "duplicate" in raw)
    )
