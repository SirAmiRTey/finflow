import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, field_validator


class CategoryBase(BaseModel):
    name: str
    slug: str
    type: str = "EXPENSE"  # EXPENSE or INCOME
    parent_id: Optional[uuid.UUID] = None
    icon: Optional[str] = None
    color: Optional[str] = None

    @field_validator("parent_id", mode="before")
    @classmethod
    def sanitize_parent_id(cls, v):
        if v == "" or v is None:
            return None
        return v


class CategoryCreate(CategoryBase):
    pass


class CategoryRead(CategoryBase):
    id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    is_system: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
