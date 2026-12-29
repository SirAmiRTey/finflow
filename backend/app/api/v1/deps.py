import uuid
from typing import Optional
from urllib.parse import urlparse
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.security import decode_access_token
from backend.app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)

_MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _unauthorized_exception(detail: str = "احراز هویت نامعتبر یا منقضی شده است.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _normalize_origin(raw: str | None) -> Optional[str]:
    if not raw:
        return None
    stripped = raw.strip()
    if not stripped or stripped.lower() == "null":
        return None
    parsed = urlparse(stripped)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        return None
    return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"


def validate_csrf_origin(request: Request) -> None:
    """Fail-closed Origin/Referer validation for cookie-authenticated mutations."""
    if request.method.upper() not in _MUTATING_METHODS:
        return

    allowed: set[str] = set()
    for configured in settings.BACKEND_CORS_ORIGINS:
        norm = _normalize_origin(configured)
        if norm:
            allowed.add(norm)

    forwarded_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    scheme = forwarded_proto if forwarded_proto in {"http", "https"} else (request.url.scheme or "http").lower()
    host = (request.headers.get("host") or "").strip().lower()
    if host and scheme in {"http", "https"}:
        allowed.add(f"{scheme}://{host}")

    origin_header = request.headers.get("origin")
    candidate = _normalize_origin(origin_header) if origin_header is not None else _normalize_origin(request.headers.get("referer"))

    if not candidate or candidate not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="درخواست نامعتبر است (CSRF).",
        )


async def _load_active_user_from_token(db: AsyncSession, raw_token: str) -> User:
    payload = decode_access_token(raw_token)
    if not payload or "sub" not in payload:
        raise _unauthorized_exception()
    try:
        uid = uuid.UUID(str(payload["sub"]))
    except (ValueError, TypeError):
        raise _unauthorized_exception()

    res = await db.execute(select(User).where(User.id == uid))
    user = res.scalar_one_or_none()
    if not user or not user.is_active:
        raise _unauthorized_exception()
    return user


async def get_current_user(
    request: Request,
    token: Optional[str] = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    # 1. Strictly validate Bearer token whenever supplied (API/test compatibility; bypasses cookie CSRF)
    if token:
        return await _load_active_user_from_token(db, token)

    # 2. Fall back to HttpOnly access cookie with CSRF origin check on mutations
    cookie_token = request.cookies.get(settings.ACCESS_COOKIE_NAME)
    if cookie_token:
        user = await _load_active_user_from_token(db, cookie_token)
        validate_csrf_origin(request)
        return user

    # 3. Missing credentials: allow demo fallback ONLY in explicit local dev fallback mode
    if settings.ENVIRONMENT == "development" and settings.ALLOW_DEMO_AUTH_FALLBACK:
        res = await db.execute(
            select(User).where(User.is_active == True).order_by(User.created_at.asc())
        )
        default_user = res.scalars().first()
        if default_user:
            return default_user

        from backend.app.core.security import get_password_hash
        demo_user = User(
            username="demo",
            email="demo@finflow.ir",
            hashed_password=get_password_hash("finflow123"),
            full_name="کاربر نمونه FinFlow",
            currency_preference="k-toman",
            is_active=True,
        )
        db.add(demo_user)
        await db.flush()
        return demo_user

    raise _unauthorized_exception("احراز هویت الزامی است.")
