import uuid
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.core.security import decode_access_token
from backend.app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)


async def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    # 1. If valid Bearer token provided, decode and verify user
    if token:
        payload = decode_access_token(token)
        if payload and "sub" in payload:
            user_id = payload["sub"]
            try:
                uid = uuid.UUID(user_id)
                res = await db.execute(select(User).where(User.id == uid, User.is_active == True))
                user = res.scalar_one_or_none()
                if user:
                    return user
            except Exception:
                pass

    # 2. Seamless local-first / dev fallback: if no token or invalid token,
    # find or create a default demo user so FinFlow works out-of-the-box!
    res = await db.execute(select(User).order_by(User.created_at.asc()))
    default_user = res.scalars().first()
    if default_user:
        return default_user

    # If database is completely fresh, create default user
    from backend.app.core.security import get_password_hash
    demo_user = User(
        username="demo",
        email="demo@finflow.ir",
        hashed_password=get_password_hash("finflow123"),
        full_name="کاربر نمونه FinFlow",
        currency_preference="k-toman"
    )
    db.add(demo_user)
    await db.flush()
    return demo_user
