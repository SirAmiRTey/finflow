import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, ConfigDict, Field, model_validator


class UserBase(BaseModel):
    username: str
    email: EmailStr
    full_name: Optional[str] = None
    currency_preference: str = "k-toman"


class UserCreate(BaseModel):
    username: Optional[str] = None
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: Optional[str] = None
    currency_preference: str = "k-toman"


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
