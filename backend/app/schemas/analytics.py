from typing import List, Optional, Any
from pydantic import BaseModel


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
    amount_irr: int
    amount_ktoman: float
    count: int


class JalaliHeatmapResponse(BaseModel):
    jalali_year: int
    jalali_month: int
    days_in_month: int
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
