import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict
from backend.app.services.currency import rials_to_ktoman, format_ktoman


class BudgetBase(BaseModel):
    category_id: uuid.UUID
    jalali_year: int
    jalali_month: int
    amount_ktoman: float = Field(ge=0)


class BudgetCreate(BudgetBase):
    pass


class BudgetRead(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    category_id: uuid.UUID
    category_name: Optional[str] = None
    category_color: Optional[str] = None
    jalali_year: int
    jalali_month: int
    amount_irr: int
    amount_ktoman: float
    amount_formatted: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BudgetRunwayResponse(BaseModel):
    jalali_year: int
    jalali_month: int
    days_in_month: int
    day_of_month: int
    days_remaining: int
    total_budget_irr: int
    total_budget_ktoman: float
    spent_irr: int
    spent_ktoman: float
    remaining_budget_irr: int
    remaining_budget_ktoman: float
    daily_runway_irr: int
    daily_runway_ktoman: float
    burn_velocity_irr_per_day: int
    burn_velocity_ktoman_per_day: float
    burn_velocity_index: float
    projected_spend_irr: int
    projected_spend_ktoman: float
    days_to_exhaustion: Optional[int] = None
    status: str
