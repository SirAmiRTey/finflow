from datetime import datetime, timedelta, timezone
import re
import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select, func, update
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.security import (
    DUMMY_PASSWORD_HASH,
    verify_password,
    get_password_hash,
    create_access_token,
    generate_refresh_token,
    hash_refresh_token,
)
from backend.app.models.refresh_token import RefreshToken
from backend.app.models.user import User
from backend.app.schemas.user import (
    AuthResponse,
    ChangePasswordRequest,
    LoginRequest,
    Token,
    UserCreate,
    UserRead,
    UserUpdate,
)
from backend.app.services.seed import seed_user_defaults
from backend.app.api.v1.deps import get_current_user, validate_csrf_origin

router = APIRouter(prefix="/auth", tags=["auth"])

_REFRESH_COOKIE_PATH = "/api/v1/auth"


def _is_cookie_secure() -> bool:
    if settings.COOKIE_SECURE is not None:
        return settings.COOKIE_SECURE
    return settings.ENVIRONMENT == "production"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _set_auth_cookies(response: Response, access_token: str, raw_refresh: str) -> None:
    secure = _is_cookie_secure()
    response.set_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
        httponly=True,
        samesite=settings.COOKIE_SAMESITE,
        secure=secure,
    )
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=raw_refresh,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path=_REFRESH_COOKIE_PATH,
        httponly=True,
        samesite=settings.COOKIE_SAMESITE,
        secure=secure,
    )


def _clear_auth_cookies(response: Response) -> None:
    secure = _is_cookie_secure()
    response.delete_cookie(
        key=settings.ACCESS_COOKIE_NAME,
        path="/",
        httponly=True,
        samesite=settings.COOKIE_SAMESITE,
        secure=secure,
    )
    response.delete_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        path=_REFRESH_COOKIE_PATH,
        httponly=True,
        samesite=settings.COOKIE_SAMESITE,
        secure=secure,
    )


def _unauthorized_cookie_response(detail: str) -> JSONResponse:
    err_resp = JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={"detail": detail},
        headers={"WWW-Authenticate": "Bearer"},
    )
    _clear_auth_cookies(err_resp)
    return err_resp


async def _revoke_family(db: AsyncSession, family_id: uuid.UUID, now: datetime) -> None:
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


async def _revoke_all_user_refresh_tokens(
    db: AsyncSession, user_id: uuid.UUID, now: datetime
) -> None:
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


async def _issue_session(
    db: AsyncSession,
    request: Request,
    response: Response,
    user: User,
) -> str:
    now = datetime.now(timezone.utc)
    access_token = create_access_token(subject=str(user.id))
    raw_refresh = generate_refresh_token()
    user_agent = (request.headers.get("user-agent") or "").strip()[:255] or None

    refresh_row = RefreshToken(
        user_id=user.id,
        family_id=uuid.uuid4(),
        token_hash=hash_refresh_token(raw_refresh),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        user_agent=user_agent,
    )
    db.add(refresh_row)
    await db.commit()

    _set_auth_cookies(response, access_token, raw_refresh)
    return access_token


async def _derive_unique_username(db: AsyncSession, email: str, preferred: str | None) -> str:
    if preferred and preferred.strip():
        candidate = preferred.strip()
        existing = (
            await db.execute(
                select(User.id).where(func.lower(func.trim(User.username)) == candidate.lower())
            )
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="نام کاربری یا ایمیل وارد شده قبلاً ثبت شده است."
            )
        return candidate

    local_part = email.split("@", 1)[0].lower()
    base = re.sub(r"[^a-z0-9._-]", "_", local_part).strip("_") or "user"
    base = base[:40]
    candidate = base
    existing = (
        await db.execute(
            select(User.id).where(func.lower(func.trim(User.username)) == candidate.lower())
        )
    ).scalar_one_or_none()
    if existing:
        candidate = f"{base[:31]}-{uuid.uuid4().hex[:8]}"
    return candidate


async def _authenticate_user(db: AsyncSession, identifier: str, password: str) -> User:
    ident_norm = identifier.strip().lower()
    res = await db.execute(
        select(User).where(
            (func.lower(func.trim(User.email)) == ident_norm)
            | (func.lower(func.trim(User.username)) == ident_norm)
        )
    )
    user = res.scalar_one_or_none()
    if not user:
        verify_password(password, DUMMY_PASSWORD_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="نام کاربری یا رمز عبور اشتباه است.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    password_ok = verify_password(password, user.hashed_password)
    if not password_ok or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="نام کاربری یا رمز عبور اشتباه است.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    user_in: UserCreate,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    if not settings.ALLOW_PUBLIC_REGISTRATION:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ثبت‌نام عمومی غیرفعال است."
        )

    norm_email = str(user_in.email).strip().lower()

    # Check if email exists (case-insensitive)
    res = await db.execute(select(User).where(func.lower(func.trim(User.email)) == norm_email))
    if res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="نام کاربری یا ایمیل وارد شده قبلاً ثبت شده است."
        )

    username = await _derive_unique_username(db, norm_email, user_in.username)

    user = User(
        username=username,
        email=norm_email,
        hashed_password=get_password_hash(user_in.password),
        full_name=user_in.full_name.strip() if user_in.full_name else None,
        currency_preference=user_in.currency_preference,
        is_active=True,
    )
    db.add(user)
    await db.flush()

    await seed_user_defaults(db, user, include_demo_accounts=False)
    await db.commit()
    await db.refresh(user)

    access_token = await _issue_session(db, request, response, user)
    return AuthResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.post("/token", response_model=Token)
async def login(
    credentials: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    user = await _authenticate_user(db, credentials.get_identifier(), credentials.password)
    access_token = await _issue_session(db, request, response, user)
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.post("/login/json", response_model=AuthResponse)
async def login_json(
    credentials: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    user = await _authenticate_user(db, credentials.get_identifier(), credentials.password)
    access_token = await _issue_session(db, request, response, user)
    return AuthResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.post("/refresh", response_model=AuthResponse)
async def refresh_session(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    validate_csrf_origin(request)

    raw_refresh = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if not raw_refresh:
        return _unauthorized_cookie_response("نشست معتبر یافت نشد.")

    now = datetime.now(timezone.utc)
    stmt = select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_refresh))
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()

    row = (await db.execute(stmt)).scalar_one_or_none()
    if not row:
        return _unauthorized_cookie_response("نشست نامعتبر است.")

    # Reuse detection: replaying any revoked token revokes the entire token family.
    if row.revoked_at is not None:
        await _revoke_family(db, row.family_id, now)
        await db.commit()
        return _unauthorized_cookie_response("نشست باطل شده است. لطفاً دوباره وارد شوید.")

    if _ensure_utc(row.expires_at) <= now:
        row.revoked_at = now
        await db.commit()
        return _unauthorized_cookie_response("نشست منقضی شده است.")

    user = (await db.execute(select(User).where(User.id == row.user_id))).scalar_one_or_none()
    if not user or not user.is_active:
        await _revoke_family(db, row.family_id, now)
        await db.commit()
        return _unauthorized_cookie_response("حساب کاربری غیرفعال است.")

    raw_new_refresh = generate_refresh_token()
    user_agent = (request.headers.get("user-agent") or "").strip()[:255] or None
    new_row = RefreshToken(
        user_id=user.id,
        family_id=row.family_id,
        token_hash=hash_refresh_token(raw_new_refresh),
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        user_agent=user_agent,
    )
    db.add(new_row)
    await db.flush()

    row.revoked_at = now
    row.replaced_by_id = new_row.id
    await db.commit()

    access_token = create_access_token(subject=str(user.id))
    _set_auth_cookies(response, access_token, raw_new_refresh)
    return AuthResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    raw_refresh = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    has_auth_cookie = bool(raw_refresh or request.cookies.get(settings.ACCESS_COOKIE_NAME))
    if has_auth_cookie:
        validate_csrf_origin(request)

    if raw_refresh:
        row = (
            await db.execute(
                select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_refresh))
            )
        ).scalar_one_or_none()
        if row:
            await _revoke_family(db, row.family_id, datetime.now(timezone.utc))
            await db.commit()

    _clear_auth_cookies(response)
    return {"success": True}


class AuthConfigResponse(BaseModel):
    allow_public_registration: bool


@router.get("/config", response_model=AuthConfigResponse)
async def get_auth_config():
    return AuthConfigResponse(
        allow_public_registration=bool(settings.ALLOW_PUBLIC_REGISTRATION)
    )


@router.get("/me", response_model=UserRead)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserRead)
async def update_me(
    user_in: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    updates = user_in.model_dump(exclude_unset=True)
    if "full_name" in updates:
        current_user.full_name = updates["full_name"]
    if "currency_preference" in updates:
        if updates["currency_preference"] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="واحد پول انتخاب‌شده نامعتبر است.",
            )
        current_user.currency_preference = updates["currency_preference"]
    if updates:
        await db.commit()
        await db.refresh(current_user)
    return current_user


@router.post("/change-password", response_model=AuthResponse)
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="رمز عبور فعلی اشتباه است.",
        )
    if payload.new_password == payload.current_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="رمز عبور جدید نباید با رمز عبور فعلی یکسان باشد.",
        )

    now = datetime.now(timezone.utc)
    await _revoke_all_user_refresh_tokens(db, current_user.id, now)
    current_user.hashed_password = get_password_hash(payload.new_password)
    await db.commit()
    await db.refresh(current_user)

    access_token = await _issue_session(db, request, response, current_user)
    return AuthResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(current_user),
    )
