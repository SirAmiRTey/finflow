import pytest
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.services.ledger_engine import LedgerEngine, FinancialLedgerImbalanceError
from backend.app.services.currency import ktoman_to_rials


@pytest.mark.asyncio
async def test_account_balance_delta_rules():
    """Verifies standard double-entry accounting rules across all 5 account types."""
    # ASSET: DEBIT increases (+), CREDIT decreases (-)
    assert LedgerEngine.calculate_account_balance_delta("ASSET", "DEBIT", 1000) == 1000
    assert LedgerEngine.calculate_account_balance_delta("ASSET", "CREDIT", 1000) == -1000

    # EXPENSE: DEBIT increases (+), CREDIT decreases (-)
    assert LedgerEngine.calculate_account_balance_delta("EXPENSE", "DEBIT", 500) == 500
    assert LedgerEngine.calculate_account_balance_delta("EXPENSE", "CREDIT", 500) == -500

    # LIABILITY: CREDIT increases (+), DEBIT decreases (-)
    assert LedgerEngine.calculate_account_balance_delta("LIABILITY", "CREDIT", 2000) == 2000
    assert LedgerEngine.calculate_account_balance_delta("LIABILITY", "DEBIT", 2000) == -2000

    # EQUITY: CREDIT increases (+), DEBIT decreases (-)
    assert LedgerEngine.calculate_account_balance_delta("EQUITY", "CREDIT", 5000) == 5000
    assert LedgerEngine.calculate_account_balance_delta("EQUITY", "DEBIT", 5000) == -5000

    # INCOME: CREDIT increases (+), DEBIT decreases (-)
    assert LedgerEngine.calculate_account_balance_delta("INCOME", "CREDIT", 3000) == 3000
    assert LedgerEngine.calculate_account_balance_delta("INCOME", "DEBIT", 3000) == -3000


@pytest.mark.asyncio
async def test_imbalanced_transaction_rejected(db_session: AsyncSession, test_user: User):
    """Verifies that an imbalanced transaction (Debits != Credits) is strictly rejected."""
    acc_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
    )
    acc = acc_res.scalars().first()

    imbalanced_entries = [
        {"account_id": acc.id, "entry_type": "DEBIT", "amount": 100_000},
        {"account_id": acc.id, "entry_type": "CREDIT", "amount": 99_000}  # 1,000 difference
    ]

    with pytest.raises(FinancialLedgerImbalanceError) as exc_info:
        await LedgerEngine.post_transaction(
            session=db_session,
            user_id=test_user.id,
            tx_date=date.today(),
            description="تراکنش نامتوازن آزمایشی",
            entries_data=imbalanced_entries
        )

    assert "Total Debits (100000 IRR) != Total Credits (99000 IRR)" in str(exc_info.value)


@pytest.mark.asyncio
async def test_quick_expense_creates_balanced_ledger(db_session: AsyncSession, test_user: User):
    """Verifies quick expense posting and balance sheet equality."""
    # Get bank account
    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank_acc = b_res.scalars().first()
    initial_bank_bal = bank_acc.balance_cached

    # Get category
    c_res = await db_session.execute(
        select(Category).where(Category.user_id == test_user.id, Category.slug == "groceries")
    )
    category = c_res.scalars().first()

    amount_irr = ktoman_to_rials(250.0)  # 250 k-Toman = 2,500,000 IRR

    tx = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=amount_irr,
        bank_account_id=bank_acc.id,
        category=category,
        description="خرید سوپرمارکت افق کوروش"
    )
    await db_session.commit()

    # Verify transaction posted
    assert tx.id is not None
    assert tx.status == "POSTED"
    await db_session.refresh(tx, ["ledger_entries"])
    assert len(tx.ledger_entries) == 2

    # Verify bank account decremented
    await db_session.refresh(bank_acc)
    assert bank_acc.balance_cached == initial_bank_bal - amount_irr

    # Verify Balance Sheet remains in perfect balance: Assets = Liabilities + Equity + (Income - Expense)
    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True
    assert sheet["discrepancy_irr"] == 0
    assert sheet["expense_total_irr"] == amount_irr


@pytest.mark.asyncio
async def test_quick_income_and_transfer_balance(db_session: AsyncSession, test_user: User):
    """Verifies income posting and inter-account transfers preserve ledger integrity."""
    # Accounts
    b_pasargad = (await db_session.execute(select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD"))).scalars().first()
    b_blu = (await db_session.execute(select(Account).where(Account.user_id == test_user.id, Account.bank_name == "SAMAN"))).scalars().first()
    c_salary = (await db_session.execute(select(Category).where(Category.user_id == test_user.id, Category.slug == "salary"))).scalars().first()

    bal_pasargad_before = b_pasargad.balance_cached
    bal_blu_before = b_blu.balance_cached

    # 1. Post Income (Salary: 10,000 k-Toman = 100,000,000 IRR)
    salary_irr = ktoman_to_rials(10000.0)
    await LedgerEngine.create_quick_income(
        session=db_session,
        user_id=test_user.id,
        amount_irr=salary_irr,
        bank_account_id=b_pasargad.id,
        category=c_salary,
        description="حقوق آبان ماه"
    )

    # 2. Transfer from Pasargad to Blu (3,000 k-Toman = 30,000,000 IRR)
    transfer_irr = ktoman_to_rials(3000.0)
    await LedgerEngine.create_transfer(
        session=db_session,
        user_id=test_user.id,
        amount_irr=transfer_irr,
        from_account_id=b_pasargad.id,
        to_account_id=b_blu.id,
        description="انتقال کارت به کارت به بلو"
    )
    await db_session.commit()

    await db_session.refresh(b_pasargad)
    await db_session.refresh(b_blu)

    assert b_pasargad.balance_cached == bal_pasargad_before + salary_irr - transfer_irr
    assert b_blu.balance_cached == bal_blu_before + transfer_irr

    # Verify trial balance sheet
    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True
    assert sheet["discrepancy_irr"] == 0


@pytest.mark.asyncio
async def test_account_with_balance_cannot_be_deleted(db_session: AsyncSession, test_user: User):
    """Verifies that an account with non-zero balance cannot be deleted, preserving ledger balance."""
    from backend.app.api.v1.accounts import delete_account
    from fastapi import HTTPException

    b_pasargad = (await db_session.execute(select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD"))).scalars().first()
    assert b_pasargad.balance_cached != 0

    with pytest.raises(HTTPException) as exc_info:
        await delete_account(account_id=b_pasargad.id, current_user=test_user, db=db_session)

    assert exc_info.value.status_code == 400
    assert "غیرصفر" in exc_info.value.detail
