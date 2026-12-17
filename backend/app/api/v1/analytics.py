import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.schemas.analytics import (
    SankeyResponse,
    JalaliHeatmapResponse,
    CumulativeBurnResponse,
    OutlierExpense,
    CategoryDonutResponse,
    AnalyticsOverviewResponse,
    CategoryDrillResponse,
    HeatmapDayResponse,
)
from backend.app.api.v1.deps import get_current_user
from backend.app.services.analytics_service import AnalyticsService
from backend.app.services.jalali import current_jalali

router = APIRouter(prefix="/analytics", tags=["analytics"])


def _resolve_jalali_period(year: Optional[int], month: Optional[int]) -> tuple[int, int]:
    cur_y, cur_m, _, _ = current_jalali()
    y = year or cur_y
    m = month or cur_m
    if m < 1 or m > 12:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="ماه شمسی باید بین ۱ تا ۱۲ باشد.")
    return y, m


@router.get("/sankey", response_model=SankeyResponse)
async def get_sankey_data(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    cur_y, cur_m, _, _ = current_jalali()
    y = year or cur_y
    m = month or cur_m
    return await AnalyticsService.get_sankey_flow(db, current_user.id, y, m)


@router.get("/jalali-heatmap", response_model=JalaliHeatmapResponse)
async def get_jalali_heatmap_data(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    cur_y, cur_m, _, _ = current_jalali()
    y = year or cur_y
    m = month or cur_m
    return await AnalyticsService.get_jalali_heatmap(db, current_user.id, y, m)


@router.get("/cumulative-burn", response_model=CumulativeBurnResponse)
async def get_cumulative_burn_data(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    cur_y, cur_m, _, _ = current_jalali()
    y = year or cur_y
    m = month or cur_m
    return await AnalyticsService.get_cumulative_burn(db, current_user.id, y, m)


@router.get("/outliers", response_model=List[OutlierExpense])
async def get_outlier_data(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    cur_y, cur_m, _, _ = current_jalali()
    y = year or cur_y
    m = month or cur_m
    return await AnalyticsService.get_top_outliers(db, current_user.id, y, m)


@router.get("/category-donut", response_model=CategoryDonutResponse)
async def get_category_donut_data(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    cur_y, cur_m, _, _ = current_jalali()
    y = year or cur_y
    m = month or cur_m
    return await AnalyticsService.get_category_donut(db, current_user.id, y, m)


@router.get("/overview", response_model=AnalyticsOverviewResponse)
async def get_monthly_overview(
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    y, m = _resolve_jalali_period(year, month)
    return await AnalyticsService.get_monthly_overview(db, current_user.id, y, m)


@router.get("/category-drill", response_model=CategoryDrillResponse)
async def get_category_drill(
    category_id: uuid.UUID = Query(...),
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    y, m = _resolve_jalali_period(year, month)
    data = await AnalyticsService.get_category_drill(db, current_user.id, category_id, y, m)
    if not data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")
    return data


@router.get("/heatmap-day", response_model=HeatmapDayResponse)
async def get_heatmap_day(
    day: int = Query(..., ge=1, le=31),
    year: Optional[int] = Query(None),
    month: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    y, m = _resolve_jalali_period(year, month)
    try:
        return await AnalyticsService.get_heatmap_day(db, current_user.id, y, m, day)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
