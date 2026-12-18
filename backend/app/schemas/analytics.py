import uuid
from typing import List, Optional, Literal
from pydantic import BaseModel
from backend.app.schemas.transaction import TransactionRead


TimeRange = Literal["month", "7d", "30d", "1y", "all"]
BucketType = Literal["day", "month"]


class SankeyNode(BaseModel):
    name: str
    depth: int


class SankeyLink(BaseModel):
    source: str
    target: str
    value: float


class SankeyResponse(BaseModel):
    nodes: List[SankeyNode]
    links: List[SankeyLink]


class JalaliDaySpending(BaseModel):
    day: int
    jalali_year: int
    jalali_month: int
    jalali_day: Optional[int] = None
    jalali_date: str
    label: str
    bucket_type: BucketType = "day"
    amount_irr: int
    amount_ktoman: float
    count: int


class JalaliHeatmapResponse(BaseModel):
    jalali_year: int
    jalali_month: int
    days_in_month: int
    range: str = "month"
    period_label: str
    bucket_type: BucketType = "day"
    daily_data: List[JalaliDaySpending]


class CumulativeBurnResponse(BaseModel):
    days: List[str]
    actual_spend: List[Optional[float]]
    ideal_spend: List[float]
    projected_spend: List[Optional[float]]
    budget_cap_ktoman: float


class OutlierExpense(BaseModel):
    id: str
    title: str
    category: str
    category_slug: str
    amount_irr: int
    amount_ktoman: float
    jalali_date: str
    anomaly_multiplier: float
    percentage_of_total: float


class CategoryDonutSlice(BaseModel):
    category_id: Optional[str] = None
    name: str
    value: float
    amount_irr: int
    color: str
    percentage: float


class CategoryDonutResponse(BaseModel):
    total_irr: int
    total_ktoman: float
    total_formatted: str
    series: List[CategoryDonutSlice]


class AnalyticsOverviewResponse(BaseModel):
    jalali_year: int
    jalali_month: int
    range: str = "month"
    period_label: str
    income_irr: int
    income_ktoman: float
    expense_irr: int
    expense_ktoman: float
    net_savings_irr: int
    net_savings_ktoman: float
    transaction_count: int


class CategoryDrillCategory(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    type: str
    icon: Optional[str] = None
    color: Optional[str] = None


class CategoryDrillResponse(BaseModel):
    jalali_year: int
    jalali_month: int
    range: str = "month"
    period_label: str
    category: CategoryDrillCategory
    total_irr: int
    total_ktoman: float
    total_formatted: str
    transaction_count: int
    budget_cap_irr: Optional[int] = None
    budget_cap_ktoman: Optional[float] = None
    budget_percentage: Optional[float] = None
    transactions: List[TransactionRead]


class HeatmapDayResponse(BaseModel):
    jalali_year: int
    jalali_month: int
    jalali_day: int
    jalali_date: str
    period_label: str
    income_irr: int
    income_ktoman: float
    expense_irr: int
    expense_ktoman: float
    net_irr: int
    net_ktoman: float
    transaction_count: int
    transactions: List[TransactionRead]
