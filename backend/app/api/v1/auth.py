import re
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.security import verify_password, get_password_hash, create_access_token
from backend.app.models.user import User
from backend.app.schemas.user import UserCreate, UserRead, Token, AuthResponse, LoginRequest
from backend.app.services.seed import seed_user_defaults
from backend.app.api.v1.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])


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
    if not user or not user.is_active or not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="نام کاربری یا رمز عبور اشتباه است.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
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

    await seed_user_defaults(db, user)
    await db.commit()
    await db.refresh(user)

    access_token = create_access_token(subject=str(user.id))
    return AuthResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.post("/token", response_model=Token)
async def login(credentials: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await _authenticate_user(db, credentials.get_identifier(), credentials.password)
    access_token = create_access_token(subject=str(user.id))
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.post("/login/json", response_model=AuthResponse)
async def login_json(credentials: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await _authenticate_user(db, credentials.get_identifier(), credentials.password)
    access_token = create_access_token(subject=str(user.id))
    return AuthResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserRead.model_validate(user),
    )


@router.get("/me", response_model=UserRead)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user
