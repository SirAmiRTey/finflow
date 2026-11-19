import pytest
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.budget import Budget
from backend.app.services.budget_engine import BudgetEngine
from backend.app.services.debt_service import DebtService
from backend.app.services.ledger_engine import LedgerEngine
from backend.app.services.currency import ktoman_to_rials


@pytest.mark.asyncio
async def test_budget_runway_calculations(db_session: AsyncSession, test_user: User):
    """Tests budget runway, daily burn velocity, and exhaustion metrics."""
    # 1. Set budget of 6,000 k-Toman for month 8 (30 days total)
    c_res = await db_session.execute(
        select(Category).where(Category.user_id == test_user.id, Category.slug == "groceries")
    )
    cat = c_res.scalars().first()

    budget_irr = ktoman_to_rials(6000.0)  # 60,000,000 IRR
    budget = Budget(
        user_id=test_user.id,
        category_id=cat.id,
        jalali_year=1403,
        jalali_month=8,
        amount=budget_irr
    )
    db_session.add(budget)

    # 2. Add an expense of 1,500 k-Toman on day 10
    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank = b_res.scalars().first()

    from backend.app.services.jalali import jalali_to_gregorian
    tx_date = jalali_to_gregorian(1403, 8, 10)

    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(1500.0),
        bank_account_id=bank.id,
        category=cat,
        description="خرید اقلام ماهانه",
        tx_date=tx_date
    )
    await db_session.commit()

    # Query runway as of day 10
    runway = await BudgetEngine.get_monthly_runway(
        session=db_session,
        user_id=test_user.id,
        jalali_year=1403,
        jalali_month=8,
        as_of_day=10
    )

    assert runway["total_budget_ktoman"] == 6000.0
    assert runway["spent_ktoman"] == 1500.0
    assert runway["remaining_budget_ktoman"] == 4500.0
    assert runway["days_in_month"] == 30
    assert runway["day_of_month"] == 10
    assert runway["days_remaining"] == 20
    # Daily runway: 4500 / 20 = 225 k-Toman / day
    assert runway["daily_runway_ktoman"] == 225.0
    # Actual velocity: 1500 / 10 = 150 k-Toman / day
    assert runway["burn_velocity_ktoman_per_day"] == 150.0
    # Ideal velocity: 6000 / 30 = 200 k-Toman / day
    # Burn index: 150 / 200 = 0.75 -> FRUGAL
    assert runway["burn_velocity_index"] == 0.75
    assert runway["status"] == "FRUGAL"
    assert runway["days_to_exhaustion"] is None


@pytest.mark.asyncio
async def test_debt_and_settlement_lifecycle(db_session: AsyncSession, test_user: User):
    """Tests creating loan receivable (Talab), partial settlement, and full settlement."""
    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank = b_res.scalars().first()
    bank_bal_before = bank.balance_cached

    # 1. User lends 1,000 k-Toman (10M IRR) to Ali
    debt_amount = ktoman_to_rials(1000.0)
    debt = await DebtService.create_debt(
        session=db_session,
        user_id=test_user.id,
        contact_name="علی رضایی",
        debt_type="RECEIVABLE",
        total_amount_irr=debt_amount,
        bank_account_id=bank.id,
        notes="قرض الحسنه به علی"
    )
    await db_session.commit()

    assert debt.status == "ACTIVE"
    assert debt.remaining_amount == debt_amount
    await db_session.refresh(bank)
    # Bank was credited (decreased)
    assert bank.balance_cached == bank_bal_before - debt_amount

    # Net worth must not change because Bank Asset converted to Loan Asset!
    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True

    # 2. Ali repays 400 k-Toman (4M IRR)
    partial_settle = ktoman_to_rials(400.0)
    settlement1 = await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt.id,
        settlement_amount_irr=partial_settle,
        bank_account_id=bank.id,
        notes="قسط اول"
    )
    await db_session.commit()

    await db_session.refresh(debt)
    assert debt.status == "ACTIVE"
    assert debt.remaining_amount == debt_amount - partial_settle

    # 3. Over-settlement test: attempt to pay 700 k-Toman on 600 remaining
    with pytest.raises(ValueError) as exc:
        await DebtService.settle_debt(
            session=db_session,
            user_id=test_user.id,
            debt_id=debt.id,
            settlement_amount_irr=ktoman_to_rials(700.0),
            bank_account_id=bank.id
        )
    assert "exceeds remaining debt" in str(exc.value)

    # 4. Settle exact remaining amount (600 k-Toman)
    settlement2 = await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt.id,
        settlement_amount_irr=debt.remaining_amount,
        bank_account_id=bank.id,
        notes="تسویه نهایی"
    )
    await db_session.commit()

    await db_session.refresh(debt)
    assert debt.remaining_amount == 0
    assert debt.status == "SETTLED"

    # Bank restored to original balance
    await db_session.refresh(bank)
    assert bank.balance_cached == bank_bal_before


@pytest.mark.asyncio
async def test_api_quick_entry_and_sms_endpoints(client):
    """End-to-end integration test of API endpoints via HTTP client."""
    # 1. Fetch accounts
    acc_res = await client.get("/api/v1/accounts/")
    assert acc_res.status_code == 200
    accounts = acc_res.json()
    assert len(accounts) >= 1
    bank_acc = accounts[0]

    # 2. Sub-3s Quick Entry
    payload = {
        "amount_ktoman": 120.5,
        "type": "EXPENSE",
        "account_id": bank_acc["id"],
        "description": "ناهار رستوران ارکیده"
    }
    tx_res = await client.post("/api/v1/transactions/quick-entry", json=payload)
    assert tx_res.status_code == 201
    tx_data = tx_res.json()
    assert tx_data["amount_ktoman"] == 120.5
    assert tx_data["amount_irr"] == 1_205_000

    # 3. SMS Parse Endpoint
    sms_text = """بانک ملت
برداشت: ۹۵۰,۰۰۰ ریال
از: ۶۱۰۴۳۳******۱۲۳۴
مانده: ۱۲,۳۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۲-۱۶:۴۰
اسنپ تاکسی"""
    parse_res = await client.post("/api/v1/sms/parse", json={"raw_sms": sms_text})
    assert parse_res.status_code == 200
    sms_data = parse_res.json()
    assert sms_data["bank"] == "MELLAT"
    assert sms_data["amount_irr"] == 950_000
    assert sms_data["amount_ktoman"] == 95.0
    assert sms_data["detected_category_slug"] == "transport"

    # 4. Verify Ledger Audit
    verify_res = await client.post("/api/v1/ledger/verify")
    assert verify_res.status_code == 200
    assert verify_res.json()["is_valid"] is True
    assert len(verify_res.json()["imbalanced_transaction_ids"]) == 0
