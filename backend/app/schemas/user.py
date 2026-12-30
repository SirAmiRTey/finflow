import uuid
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator, model_validator

CurrencyPreference = Literal["k-toman", "toman", "rial"]
MAX_PASSWORD_UTF8_BYTES = 72


def _validate_new_password(value: str) -> str:
    if not value.strip():
        raise ValueError("رمز عبور نمی‌تواند فقط شامل فاصله باشد.")
    if len(value.encode("utf-8")) > MAX_PASSWORD_UTF8_BYTES:
        raise ValueError("طول رمز عبور نباید بیش از ۷۲ بایت (UTF-8) باشد.")
    return value


class UserBase(BaseModel):
    username: str
    email: EmailStr
    full_name: Optional[str] = None
    currency_preference: str = "k-toman"


class UserCreate(BaseModel):
    username: Optional[str] = None
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: Optional[str] = None
    currency_preference: str = "k-toman"

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return _validate_new_password(value)


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    currency_preference: Optional[CurrencyPreference] = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            return None
        if len(trimmed) > 100:
            raise ValueError("نام و نام خانوادگی نباید بیش از ۱۰۰ کاراکتر باشد.")
        return trimmed


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return _validate_new_password(value)


class UserRead(UserBase):
    id: uuid.UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Optional[UserRead] = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class LoginRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    identifier: Optional[str] = None
    password: str

    @model_validator(mode="after")
    def validate_identifier(self) -> "LoginRequest":
        ident = (self.identifier or self.email or self.username or "").strip()
        if not ident:
            raise ValueError("One of username, email, or identifier is required.")
        return self

    def get_identifier(self) -> str:
        return (self.identifier or self.email or self.username or "").strip()
