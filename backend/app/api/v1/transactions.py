import uuid
from typing import List, Optional
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.category import Category
from backend.app.models.account import Account
from backend.app.schemas.transaction import (
    TransactionCreate, QuickEntryCreate, TransactionRead, LedgerEntryRead
)
from backend.app.api.v1.deps import get_current_user
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman, format_ktoman
from backend.app.services.jalali import parse_jalali_date, get_jalali_month_range
from backend.app.services.ledger_engine import LedgerEngine, FinancialLedgerImbalanceError

router = APIRouter(prefix="/transactions", tags=["transactions"])


def serialize_transaction(tx: Transaction) -> TransactionRead:
    entries_read = []
    total_amount = 0
    for e in tx.ledger_entries:
        entries_read.append(
            LedgerEntryRead(
                id=e.id,
                account_id=e.account_id,
                account_name=e.account.name if e.account else None,
                entry_type=e.entry_type,
                amount_irr=e.amount,
                amount_ktoman=rials_to_ktoman(e.amount),
                notes=e.notes
            )
        )
        if e.entry_type == "DEBIT":
            total_amount += e.amount

    return TransactionRead(
        id=tx.id,
        user_id=tx.user_id,
        transaction_date=tx.transaction_date,
        transaction_time=tx.transaction_time,
        jalali_date=tx.jalali_date,
        jalali_year=tx.jalali_year,
        jalali_month=tx.jalali_month,
        jalali_day=tx.jalali_day,
        description=tx.description,
        reference_number=tx.reference_number,
        source=tx.source,
        status=tx.status,
        category_id=tx.category_id,
        category_name=tx.category.name if tx.category else None,
        category_icon=tx.category.icon if tx.category else None,
        category_color=tx.category.color if tx.category else None,
        amount_irr=total_amount,
        amount_ktoman=rials_to_ktoman(total_amount),
        amount_formatted=format_ktoman(total_amount),
        entries=entries_read,
        created_at=tx.created_at
    )


@router.post("/quick-entry", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_quick_entry(
    entry_in: QuickEntryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Sub-3s quick entry endpoint:
    Converts amount in k-Toman to exact IRR and writes balanced double-entry.
    """
    amount_irr = ktoman_to_rials(entry_in.amount_ktoman)
    if amount_irr <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="مبلغ تراکنش باید بزرگتر از صفر باشد."
        )

    # Resolve date
    tx_date = date.today()
    if entry_in.date:
        try:
            _, _, _, tx_date = parse_jalali_date(entry_in.date)
        except Exception:
            try:
                tx_date = date.fromisoformat(entry_in.date)
            except Exception:
                pass

    entry_type = entry_in.type.upper()

    try:
        if entry_type == "TRANSFER":
            if not entry_in.to_account_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="برای انتقال بین حساب‌ها، حساب مقصد الزامی است."
                )
            tx = await LedgerEngine.create_transfer(
                session=db,
                user_id=current_user.id,
                amount_irr=amount_irr,
                from_account_id=entry_in.account_id,
                to_account_id=entry_in.to_account_id,
                description=entry_in.description,
                tx_date=tx_date
            )
        elif entry_type == "INCOME":
            category = None
            if entry_in.category_id:
                c_res = await db.execute(select(Category).where(Category.id == entry_in.category_id))
                category = c_res.scalar_one_or_none()
            if not category:
                # Default income category
                c_res = await db.execute(select(Category).where(Category.slug == "salary"))
                category = c_res.scalar_one_or_none() or Category(name="درآمد", slug="salary", type="INCOME")

            tx = await LedgerEngine.create_quick_income(
                session=db,
                user_id=current_user.id,
                amount_irr=amount_irr,
                bank_account_id=entry_in.account_id,
                category=category,
                description=entry_in.description,
                tx_date=tx_date,
                raw_sms=entry_in.raw_sms
            )
        else:  # EXPENSE
            category = None
            if entry_in.category_id:
                c_res = await db.execute(select(Category).where(Category.id == entry_in.category_id))
                category = c_res.scalar_one_or_none()
            if not category:
                c_res = await db.execute(select(Category).where(Category.slug == "other"))
                category = c_res.scalar_one_or_none() or Category(name="متفرقه", slug="other", type="EXPENSE")

            tx = await LedgerEngine.create_quick_expense(
                session=db,
                user_id=current_user.id,
                amount_irr=amount_irr,
                bank_account_id=entry_in.account_id,
                category=category,
                description=entry_in.description,
                tx_date=tx_date,
                raw_sms=entry_in.raw_sms
            )

        await db.commit()

        # Reload with relationships
        q = select(Transaction).options(
            selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
            selectinload(Transaction.category)
        ).where(Transaction.id == tx.id)
        full_tx = (await db.execute(q)).scalar_one()
        return serialize_transaction(full_tx)

    except FinancialLedgerImbalanceError as e:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_transaction(
    tx_in: TransactionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    entries_data = [
        {
            "account_id": e.account_id,
            "entry_type": e.entry_type,
            "amount": e.amount_irr,
            "notes": e.notes
        }
        for e in tx_in.entries
    ]

    try:
        tx = await LedgerEngine.post_transaction(
            session=db,
            user_id=current_user.id,
            tx_date=tx_in.transaction_date,
            tx_time=tx_in.transaction_time,
            description=tx_in.description,
            entries_data=entries_data,
            category_id=tx_in.category_id,
            reference_number=tx_in.reference_number
        )
        await db.commit()

        q = select(Transaction).options(
            selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
            selectinload(Transaction.category)
        ).where(Transaction.id == tx.id)
        full_tx = (await db.execute(q)).scalar_one()
        return serialize_transaction(full_tx)

    except FinancialLedgerImbalanceError as e:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/", response_model=List[TransactionRead])
async def list_transactions(
    year: Optional[int] = Query(None, description="Jalali Year"),
    month: Optional[int] = Query(None, description="Jalali Month"),
    account_id: Optional[uuid.UUID] = None,
    category_id: Optional[uuid.UUID] = None,
    search: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = select(Transaction).options(
        selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
        selectinload(Transaction.category)
    ).where(Transaction.user_id == current_user.id)

    if year and month:
        start_d, end_d = get_jalali_month_range(year, month)
        query = query.where(Transaction.transaction_date >= start_d, Transaction.transaction_date <= end_d)
    elif year:
        query = query.where(Transaction.jalali_year == year)

    if category_id:
        query = query.where(Transaction.category_id == category_id)

    if account_id:
        query = query.join(Transaction.ledger_entries).where(LedgerEntry.account_id == account_id)

    if search:
        query = query.where(Transaction.description.ilike(f"%{search}%"))

    query = query.order_by(Transaction.transaction_date.desc(), Transaction.created_at.desc()).offset(offset).limit(limit)
    res = await db.execute(query)
    txs = res.scalars().all()
    return [serialize_transaction(tx) for tx in txs]


@router.delete("/{tx_id}")
async def delete_transaction(
    tx_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    q = select(Transaction).options(
        selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account)
    ).where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
    res = await db.execute(q)
    tx = res.scalar_one_or_none()
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="تراکنش مورد نظر یافت نشد.")

    # Reverse account balances
    for entry in tx.ledger_entries:
        if entry.account:
            rev_type = "CREDIT" if entry.entry_type == "DEBIT" else "DEBIT"
            delta = LedgerEngine.calculate_account_balance_delta(
                entry.account.account_type, rev_type, entry.amount
            )
            entry.account.balance_cached += delta

    await db.delete(tx)
    await db.commit()
    return {"success": True, "message": "تراکنش حذف و تراز حساب‌ها به روزرسانی شد."}
