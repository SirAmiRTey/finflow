from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from typing import Any, Union, Optional
import bcrypt
import jwt
from jwt.exceptions import InvalidTokenError
from backend.app.core.config import settings

# Precomputed bcrypt hash used on missing/inactive user logins to equalize response timing.
DUMMY_PASSWORD_HASH: str = bcrypt.hashpw(b"finflow-timing-dummy", bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8")
        )
    except Exception:
        return False


def get_password_hash(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(subject: Union[str, dict, Any], expires_delta: Optional[timedelta] = None) -> str:
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    if isinstance(subject, dict):
        to_encode = {**subject, "exp": expire, "iat": now, "typ": "access"}
        if "sub" in to_encode:
            to_encode["sub"] = str(to_encode["sub"])
    else:
        to_encode = {"exp": expire, "iat": now, "sub": str(subject), "typ": "access"}
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            options={"require": ["exp", "sub", "typ"]},
        )
        if payload.get("typ") != "access":
            return None
        return payload
    except (InvalidTokenError, ValueError, TypeError):
        return None
