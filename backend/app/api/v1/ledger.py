from fastapi import APIRouter, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.schemas.ledger import BalanceSheetResponse, LedgerVerificationResponse
from backend.app.api.v1.deps import get_current_user
from backend.app.services.ledger_engine import LedgerEngine

router = APIRouter(prefix="/ledger", tags=["ledger"])


@router.get("/balance-sheet", response_model=BalanceSheetResponse)
async def get_balance_sheet(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    sheet = await LedgerEngine.compute_balance_sheet(db, current_user.id)
    return sheet


@router.post("/verify", response_model=LedgerVerificationResponse)
async def verify_ledger_integrity(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Performs global audit of the Double-Entry Ledger:
    Verifies that for every transaction, sum(Debits) == sum(Credits).
    """
    # Group by transaction_id and entry_type
    q = select(
        Transaction.id,
        LedgerEntry.entry_type,
        func.sum(LedgerEntry.amount)
    ).join(
        LedgerEntry, Transaction.id == LedgerEntry.transaction_id
    ).where(
        Transaction.user_id == current_user.id
    ).group_by(Transaction.id, LedgerEntry.entry_type)

    res = await db.execute(q)
    tx_entries = {}
    for tx_id, etype, total in res.all():
        if tx_id not in tx_entries:
            tx_entries[tx_id] = {"DEBIT": 0, "CREDIT": 0}
        tx_entries[tx_id][etype] = int(total or 0)

    imbalanced = []
    for tx_id, amounts in tx_entries.items():
        if amounts["DEBIT"] != amounts["CREDIT"]:
            imbalanced.append(str(tx_id))

    is_valid = (len(imbalanced) == 0)
    msg = "تمامی اسناد دفتر کل با تراز دوطرفه (Debits == Credits) همخوانی دارند و کاملاً معتبرند." if is_valid else f"تعداد {len(imbalanced)} سند دارای عدم تراز شناسایی شد."

    return LedgerVerificationResponse(
        is_valid=is_valid,
        total_transactions_verified=len(tx_entries),
        imbalanced_transaction_ids=imbalanced,
        message=msg
    )
