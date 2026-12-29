import logging
import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.debt import DebtLoan, DebtSettlement
from backend.app.schemas.debt import (
    DebtCreate,
    DebtTopUpRequest,
    DebtSettleRequest,
    DebtRead,
    DebtSettlementRead,
)
from backend.app.api.v1.deps import get_current_user
from backend.app.services.debt_service import DebtService
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/debts", tags=["debts"])


@router.get("/", response_model=List[DebtRead])
async def list_debts(
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    q = (
        select(DebtLoan)
        .options(
            selectinload(DebtLoan.settlements),
            selectinload(DebtLoan.income_category),
        )
        .where(DebtLoan.user_id == current_user.id)
        .order_by(DebtLoan.created_at.desc(), DebtLoan.id.desc())
        .offset(offset)
        .limit(limit)
    )
    res = await db.execute(q)
    debts = res.scalars().all()
    return [DebtRead.from_orm_model(d) for d in debts]


@router.post("/", response_model=DebtRead, status_code=status.HTTP_201_CREATED)
async def create_debt(
    debt_in: DebtCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    user_id = current_user.id
    amount_irr = ktoman_to_rials(debt_in.amount_ktoman)
    try:
        debt = await DebtService.create_debt(
            session=db,
            user_id=user_id,
            contact_name=debt_in.contact_name,
            debt_type=debt_in.type,
            total_amount_irr=amount_irr,
            bank_account_id=debt_in.bank_account_id,
            origin_type=debt_in.origin_type,
            income_category_id=debt_in.income_category_id,
            due_date=debt_in.due_date,
            contact_phone=debt_in.contact_phone,
            notes=debt_in.notes
        )
        await db.commit()

        q = select(DebtLoan).options(
            selectinload(DebtLoan.settlements),
            selectinload(DebtLoan.income_category)
        ).where(DebtLoan.id == debt.id)
        res = await db.execute(q)
        return DebtRead.from_orm_model(res.scalar_one())
    except ValueError:
        await db.rollback()
        logger.warning("Invalid debt operation for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات یا مبلغ عملیات بدهی/طلب نامعتبر است."
        )


@router.post("/{debt_id}/topup", response_model=DebtRead, status_code=status.HTTP_200_OK)
async def topup_debt(
    debt_id: uuid.UUID,
    topup_in: DebtTopUpRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    user_id = current_user.id
    amount_irr = ktoman_to_rials(topup_in.additional_amount_ktoman)
    try:
        debt = await DebtService.topup_debt(
            session=db,
            user_id=user_id,
            debt_id=debt_id,
            additional_amount_irr=amount_irr,
            bank_account_id=topup_in.bank_account_id,
            notes=topup_in.notes
        )
        await db.commit()

        q = select(DebtLoan).options(
            selectinload(DebtLoan.settlements),
            selectinload(DebtLoan.income_category)
        ).where(DebtLoan.id == debt.id)
        res = await db.execute(q)
        return DebtRead.from_orm_model(res.scalar_one())
    except ValueError:
        await db.rollback()
        logger.warning("Invalid debt operation for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات یا مبلغ عملیات بدهی/طلب نامعتبر است."
        )


@router.post("/{debt_id}/settle", response_model=DebtSettlementRead, status_code=status.HTTP_201_CREATED)
async def settle_debt(
    debt_id: uuid.UUID,
    settle_in: DebtSettleRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    user_id = current_user.id
    amount_irr = ktoman_to_rials(settle_in.amount_ktoman)
    try:
        settlement = await DebtService.settle_debt(
            session=db,
            user_id=user_id,
            debt_id=debt_id,
            settlement_amount_irr=amount_irr,
            bank_account_id=settle_in.bank_account_id,
            settlement_date=settle_in.settlement_date,
            notes=settle_in.notes
        )
        await db.commit()
        await db.refresh(settlement)

        return DebtSettlementRead(
            id=settlement.id,
            debt_id=settlement.debt_id,
            transaction_id=settlement.transaction_id,
            amount_irr=settlement.amount,
            amount_ktoman=rials_to_ktoman(settlement.amount),
            settlement_date=settlement.settlement_date,
            jalali_settlement_date=settlement.jalali_settlement_date,
            notes=settlement.notes,
            created_at=settlement.created_at
        )
    except ValueError:
        await db.rollback()
        logger.warning("Invalid debt operation for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات یا مبلغ عملیات بدهی/طلب نامعتبر است."
        )
