import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.schemas.account import AccountCreate, AccountUpdate, AccountRead
from backend.app.api.v1.deps import get_current_user
from backend.app.services.currency import ktoman_to_rials
from backend.app.services.jalali import tehran_today
from backend.app.services.ledger_engine import LedgerEngine

router = APIRouter(prefix="/accounts", tags=["accounts"])


@router.get("/", response_model=List[AccountRead])
async def list_accounts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = select(Account).where(
        Account.user_id == current_user.id,
        Account.is_active == True
    ).order_by(Account.created_at.asc())
    result = await db.execute(query)
    accounts = result.scalars().all()
    return [AccountRead.from_orm_model(acc) for acc in accounts]


@router.post("/", response_model=AccountRead, status_code=status.HTTP_201_CREATED)
async def create_account(
    acc_in: AccountCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    account = Account(
        user_id=current_user.id,
        name=acc_in.name,
        account_type=acc_in.account_type.upper(),
        subtype=acc_in.subtype,
        bank_name=acc_in.bank_name,
        card_number_masked=acc_in.card_number_masked,
        card_last_4=acc_in.card_last_4 or (acc_in.card_number_masked[-4:] if acc_in.card_number_masked and len(acc_in.card_number_masked) >= 4 else None),
        account_number=acc_in.account_number,
        balance_cached=0,
        color=acc_in.color or "#0F172A",
        icon=acc_in.icon or "credit-card"
    )
    db.add(account)
    await db.flush()

    # If opening balance > 0, post balanced double-entry with Equity Opening Balance
    if acc_in.initial_balance_ktoman > 0:
        initial_irr = ktoman_to_rials(acc_in.initial_balance_ktoman)
        # Find or create equity opening balance account
        eq_res = await db.execute(
            select(Account).where(
                Account.user_id == current_user.id,
                Account.account_type == "EQUITY",
                Account.subtype == "opening_balance"
            )
        )
        equity_acc = eq_res.scalar_one_or_none()
        if not equity_acc:
            equity_acc = Account(
                user_id=current_user.id,
                name="موجودی اولیه (سرمایه)",
                account_type="EQUITY",
                subtype="opening_balance",
                balance_cached=0,
                color="#A855F7"
            )
            db.add(equity_acc)
            await db.flush()

        entries = [
            {"account_id": account.id, "entry_type": "DEBIT", "amount": initial_irr, "notes": "ثبت موجودی اولیه کارت"},
            {"account_id": equity_acc.id, "entry_type": "CREDIT", "amount": initial_irr, "notes": "سرمایه اولیه حساب"}
        ]
        await LedgerEngine.post_transaction(
            session=db,
            user_id=current_user.id,
            tx_date=tehran_today(),
            description=f"موجودی اولیه {account.name}",
            entries_data=entries,
            source="MANUAL"
        )

    await db.commit()
    await db.refresh(account)
    return AccountRead.from_orm_model(account)


@router.get("/{account_id}", response_model=AccountRead)
async def get_account(
    account_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="حساب مورد نظر یافت نشد.")
    return AccountRead.from_orm_model(account)


@router.put("/{account_id}", response_model=AccountRead)
async def update_account(
    account_id: uuid.UUID,
    acc_update: AccountUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="حساب مورد نظر یافت نشد.")

    for field, val in acc_update.model_dump(exclude_unset=True).items():
        setattr(account, field, val)

    await db.commit()
    await db.refresh(account)
    return AccountRead.from_orm_model(account)


@router.delete("/{account_id}")
async def delete_account(
    account_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(
        select(Account).where(Account.id == account_id, Account.user_id == current_user.id)
    )
    account = res.scalar_one_or_none()
    if not account:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="حساب مورد نظر یافت نشد.")

    # Guard: An account with non-zero balance cannot be deleted/deactivated without transferring funds
    if account.balance_cached != 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="امکان غیرفعال‌سازی حسابی با مانده غیرصفر وجود ندارد. لطفاً ابتدا موجودی حساب را تسویه یا منتقل نمایید."
        )

    # Soft delete to preserve double-entry audit trail
    account.is_active = False
    await db.commit()
    return {"success": True, "message": "حساب با موفقیت غیرفعال شد."}
