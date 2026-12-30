import logging
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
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
from backend.app.services.idempotency import (
    IDEMPOTENCY_HEADER,
    begin_idempotency,
    complete_idempotency,
    compute_request_hash,
)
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
    db: AsyncSession = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, alias=IDEMPOTENCY_HEADER),
):
    user_id = current_user.id
    request_hash = compute_request_hash(debt_in)
    try:
        claim = await begin_idempotency(
            db=db,
            user_id=user_id,
            endpoint="POST /api/v1/debts/",
            raw_key=idempotency_key,
            request_hash=request_hash,
        )
        if claim.replay_response is not None:
            return claim.replay_response

        amount_irr = ktoman_to_rials(debt_in.amount_ktoman)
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

        q = select(DebtLoan).options(
            selectinload(DebtLoan.settlements),
            selectinload(DebtLoan.income_category)
        ).where(DebtLoan.id == debt.id)
        res = await db.execute(q)
        response_data = DebtRead.from_orm_model(res.scalar_one())
        complete_idempotency(
            claim.record,
            status.HTTP_201_CREATED,
            response_data.model_dump(mode="json"),
        )
        await db.commit()
        return response_data
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="درخواست تکراری یا تعارض در ثبت بدهی/طلب رخ داد."
        )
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
    db: AsyncSession = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, alias=IDEMPOTENCY_HEADER),
):
    user_id = current_user.id
    request_hash = compute_request_hash(topup_in, path_params={"debt_id": str(debt_id)})
    try:
        claim = await begin_idempotency(
            db=db,
            user_id=user_id,
            endpoint="POST /api/v1/debts/{debt_id}/topup",
            raw_key=idempotency_key,
            request_hash=request_hash,
        )
        if claim.replay_response is not None:
            return claim.replay_response

        amount_irr = ktoman_to_rials(topup_in.additional_amount_ktoman)
        debt = await DebtService.topup_debt(
            session=db,
            user_id=user_id,
            debt_id=debt_id,
            additional_amount_irr=amount_irr,
            bank_account_id=topup_in.bank_account_id,
            notes=topup_in.notes
        )

        q = select(DebtLoan).options(
            selectinload(DebtLoan.settlements),
            selectinload(DebtLoan.income_category)
        ).where(DebtLoan.id == debt.id)
        res = await db.execute(q)
        response_data = DebtRead.from_orm_model(res.scalar_one())
        complete_idempotency(
            claim.record,
            status.HTTP_200_OK,
            response_data.model_dump(mode="json"),
        )
        await db.commit()
        return response_data
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="درخواست تکراری یا تعارض در افزایش بدهی/طلب رخ داد."
        )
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
    db: AsyncSession = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, alias=IDEMPOTENCY_HEADER),
):
    user_id = current_user.id
    request_hash = compute_request_hash(settle_in, path_params={"debt_id": str(debt_id)})
    try:
        claim = await begin_idempotency(
            db=db,
            user_id=user_id,
            endpoint="POST /api/v1/debts/{debt_id}/settle",
            raw_key=idempotency_key,
            request_hash=request_hash,
        )
        if claim.replay_response is not None:
            return claim.replay_response

        amount_irr = ktoman_to_rials(settle_in.amount_ktoman)
        settlement = await DebtService.settle_debt(
            session=db,
            user_id=user_id,
            debt_id=debt_id,
            settlement_amount_irr=amount_irr,
            bank_account_id=settle_in.bank_account_id,
            settlement_date=settle_in.settlement_date,
            notes=settle_in.notes
        )

        response_data = DebtSettlementRead(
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
        complete_idempotency(
            claim.record,
            status.HTTP_201_CREATED,
            response_data.model_dump(mode="json"),
        )
        await db.commit()
        return response_data
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="درخواست تکراری یا تعارض در تسویه بدهی/طلب رخ داد."
        )
    except ValueError:
        await db.rollback()
        logger.warning("Invalid debt operation for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات یا مبلغ عملیات بدهی/طلب نامعتبر است."
        )
