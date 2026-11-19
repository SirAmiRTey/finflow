import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class CategoryBase(BaseModel):
    name: str
    slug: str
    type: str = "EXPENSE"  # EXPENSE or INCOME
    parent_id: Optional[uuid.UUID] = None
    icon: Optional[str] = None
    color: Optional[str] = None


class CategoryCreate(CategoryBase):
    pass


class CategoryRead(CategoryBase):
    id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    is_system: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
