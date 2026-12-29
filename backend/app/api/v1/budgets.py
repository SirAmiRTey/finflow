import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.budget import Budget
from backend.app.models.category import Category
from backend.app.schemas.budget import BudgetCreate, BudgetRead, BudgetRunwayResponse
from backend.app.api.v1.deps import get_current_user
from backend.app.services.budget_engine import BudgetEngine
from backend.app.services.category_utils import get_accessible_category
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman, format_ktoman
from backend.app.services.jalali import current_jalali

router = APIRouter(prefix="/budgets", tags=["budgets"])


def _dialect_insert(session: AsyncSession):
    bind = session.get_bind()
    dialect_name = bind.dialect.name if bind is not None else ""
    if dialect_name == "postgresql":
        return pg_insert
    if dialect_name == "sqlite":
        return sqlite_insert
    raise RuntimeError(f"Unsupported database dialect for Budget upsert: {dialect_name}")


def _resolve_jalali_period(year: Optional[int], month: Optional[int]) -> tuple[int, int]:
    cur_y, cur_m, _, _ = current_jalali()
    y = cur_y if year is None else year
    m = cur_m if month is None else month
    if m < 1 or m > 12:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="ماه شمسی باید بین ۱ تا ۱۲ باشد.")
    return y, m


@router.get("/", response_model=List[BudgetRead])
async def list_budgets(
    year: Optional[int] = None,
    month: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    year, month = _resolve_jalali_period(year, month)

    q = select(Budget).options(
        selectinload(Budget.category)
    ).where(
        Budget.user_id == current_user.id,
        Budget.jalali_year == year,
        Budget.jalali_month == month
    )
    res = await db.execute(q)
    budgets = res.scalars().all()

    return [
        BudgetRead(
            id=b.id,
            user_id=b.user_id,
            category_id=b.category_id,
            category_name=b.category.name if b.category else None,
            category_color=b.category.color if b.category else None,
            jalali_year=b.jalali_year,
            jalali_month=b.jalali_month,
            amount_irr=b.amount,
            amount_ktoman=rials_to_ktoman(b.amount),
            amount_formatted=format_ktoman(b.amount),
            created_at=b.created_at
        )
        for b in budgets
    ]


@router.post("/", response_model=BudgetRead, status_code=status.HTTP_201_CREATED)
async def upsert_budget(
    budget_in: BudgetCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    amount_irr = ktoman_to_rials(budget_in.amount_ktoman)

    # Check category ownership / global system scope
    cat = await get_accessible_category(db, current_user.id, budget_in.category_id)
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")

    # Atomic dialect-aware upsert (PostgreSQL & SQLite compatible)
    now = datetime.now(timezone.utc)
    insert_fn = _dialect_insert(db)
    stmt = insert_fn(Budget).values(
        id=uuid.uuid4(),
        user_id=current_user.id,
        category_id=budget_in.category_id,
        jalali_year=budget_in.jalali_year,
        jalali_month=budget_in.jalali_month,
        amount=amount_irr,
        created_at=now,
        updated_at=now,
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["user_id", "category_id", "jalali_year", "jalali_month"],
        set_={
            "amount": stmt.excluded.amount,
            "updated_at": stmt.excluded.updated_at,
        },
    )
    await db.execute(stmt)
    await db.commit()

    q = select(Budget).where(
        Budget.user_id == current_user.id,
        Budget.category_id == budget_in.category_id,
        Budget.jalali_year == budget_in.jalali_year,
        Budget.jalali_month == budget_in.jalali_month,
    )
    budget = (await db.execute(q)).scalar_one()

    return BudgetRead(
        id=budget.id,
        user_id=budget.user_id,
        category_id=budget.category_id,
        category_name=cat.name,
        category_color=cat.color,
        jalali_year=budget.jalali_year,
        jalali_month=budget.jalali_month,
        amount_irr=budget.amount,
        amount_ktoman=rials_to_ktoman(budget.amount),
        amount_formatted=format_ktoman(budget.amount),
        created_at=budget.created_at
    )


@router.get("/runway", response_model=BudgetRunwayResponse)
async def get_budget_runway(
    year: Optional[int] = Query(None, description="Jalali Year (defaults to current)"),
    month: Optional[int] = Query(None, description="Jalali Month (defaults to current)"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    y, m = _resolve_jalali_period(year, month)

    metrics = await BudgetEngine.get_monthly_runway(
        session=db,
        user_id=current_user.id,
        jalali_year=y,
        jalali_month=m
    )
    return metrics
