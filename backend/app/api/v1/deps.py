import uuid
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.config import settings
from backend.app.core.database import get_db
from backend.app.core.security import decode_access_token
from backend.app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)


def _unauthorized_exception(detail: str = "احراز هویت نامعتبر یا منقضی شده است.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    # 1. Strictly validate Bearer token whenever supplied
    if token:
        payload = decode_access_token(token)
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

    # 2. Missing token: allow demo fallback ONLY in explicit local dev fallback mode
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
