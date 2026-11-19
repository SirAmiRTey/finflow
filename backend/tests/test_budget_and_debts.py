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
async def test_debt_topup_and_incremental_ledger(db_session: AsyncSession, test_user: User):
    """Tests incremental top-up on an existing debt and double-entry consistency."""
    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank = b_res.scalars().first()
    bank_bal_start = bank.balance_cached

    # 1. User lends 1,000 k-Toman to Amirali
    debt1 = await DebtService.create_debt(
        session=db_session,
        user_id=test_user.id,
        contact_name="امیرعلی",
        debt_type="RECEIVABLE",
        total_amount_irr=ktoman_to_rials(1000.0),
        bank_account_id=bank.id,
        origin_type="CASH_OUTFLOW"
    )
    await db_session.commit()
    await db_session.refresh(bank)
    assert bank.balance_cached == bank_bal_start - ktoman_to_rials(1000.0)
    assert debt1.total_amount == ktoman_to_rials(1000.0)
    assert debt1.remaining_amount == ktoman_to_rials(1000.0)

    # 2. Top-up Amirali's debt with an additional 500 k-Toman
    updated_debt = await DebtService.topup_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt1.id,
        additional_amount_irr=ktoman_to_rials(500.0),
        bank_account_id=bank.id,
        notes="وام تکمیلی ۵۰۰ هزار تومانی"
    )
    await db_session.commit()
    await db_session.refresh(bank)
    # Bank reduced by another 500 k-Toman
    assert bank.balance_cached == bank_bal_start - ktoman_to_rials(1500.0)
    assert updated_debt.total_amount == ktoman_to_rials(1500.0)
    assert updated_debt.remaining_amount == ktoman_to_rials(1500.0)
    assert updated_debt.status == "ACTIVE"

    # 3. Partial settlement of 500 k-Toman
    await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=updated_debt.id,
        settlement_amount_irr=ktoman_to_rials(500.0),
        bank_account_id=bank.id
    )
    await db_session.commit()
    await db_session.refresh(updated_debt)
    assert updated_debt.total_amount == ktoman_to_rials(1500.0)
    assert updated_debt.remaining_amount == ktoman_to_rials(1000.0)

    # 4. Top-up again by 200 k-Toman
    await DebtService.topup_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=updated_debt.id,
        additional_amount_irr=ktoman_to_rials(200.0),
        bank_account_id=bank.id
    )
    await db_session.commit()
    await db_session.refresh(updated_debt)
    assert updated_debt.total_amount == ktoman_to_rials(1700.0)
    assert updated_debt.remaining_amount == ktoman_to_rials(1200.0)

    # Invariant audit
    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True


@pytest.mark.asyncio
async def test_debt_service_income_accrual_lifecycle(db_session: AsyncSession, test_user: User):
    """Tests service rendered receivable: no bank outflow at creation, recognized income upon settlement."""
    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank_pasargad = b_res.scalars().first()
    pasargad_bal_before = bank_pasargad.balance_cached

    # Find or create income category
    cat_res = await db_session.execute(
        select(Category).where(Category.user_id == test_user.id, Category.type == "INCOME")
    )
    inc_cat = cat_res.scalars().first()
    assert inc_cat is not None

    # Step 1: Create Service Rendered receivable for "رضا" (2,000 k-Toman)
    service_debt = await DebtService.create_debt(
        session=db_session,
        user_id=test_user.id,
        contact_name="رضا کریمی",
        debt_type="RECEIVABLE",
        total_amount_irr=ktoman_to_rials(2000.0),
        origin_type="SERVICE_INCOME",
        income_category_id=inc_cat.id,
        notes="پروژه طراحی وب سایت"
    )
    await db_session.commit()

    # CRITICAL CHECK: No money left bank account at creation!
    await db_session.refresh(bank_pasargad)
    assert bank_pasargad.balance_cached == pasargad_bal_before
    assert service_debt.origin_type == "SERVICE_INCOME"
    assert service_debt.remaining_amount == ktoman_to_rials(2000.0)

    # Step 2: Settle Reza's 2,000 k-Toman into Blu Bank
    blu_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "SAMAN")
    )
    blu_bank = blu_res.scalars().first()
    blu_bal_before = blu_bank.balance_cached

    settlement = await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=service_debt.id,
        settlement_amount_irr=ktoman_to_rials(2000.0),
        bank_account_id=blu_bank.id,
        notes="واریز دستمزد به بلو بانک"
    )
    await db_session.commit()

    # CRITICAL CHECKS:
    # 1. Debt is settled
    await db_session.refresh(service_debt)
    assert service_debt.status == "SETTLED"
    assert service_debt.remaining_amount == 0

    # 2. Blu Bank increased by 2,000 k-Toman
    await db_session.refresh(blu_bank)
    assert blu_bank.balance_cached == blu_bal_before + ktoman_to_rials(2000.0)

    # 3. Transaction has the income category id
    from backend.app.models.transaction import Transaction
    tx_res = await db_session.execute(
        select(Transaction).where(Transaction.id == settlement.transaction_id)
    )
    settle_tx = tx_res.scalar_one()
    assert settle_tx.category_id == inc_cat.id

    # 4. Double-entry ledger integrity
    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True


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


@pytest.mark.asyncio
async def test_debt_empty_uuid_validation_and_partial_partitioned_settlements(db_session: AsyncSession, test_user: User):
    """Tests schema sanitization for empty UUID strings and multi-step partitioned settlement of SERVICE_INCOME."""
    from backend.app.schemas.debt import DebtCreate, DebtTopUpRequest
    from backend.app.schemas.category import CategoryCreate
    from backend.app.schemas.transaction import QuickEntryCreate

    # 1. Pydantic schema empty string sanitization
    cat_create = CategoryCreate(name="Testing", slug="testing", parent_id="")
    assert cat_create.parent_id is None

    debt_create = DebtCreate(contact_name="Amirali", type="RECEIVABLE", origin_type="SERVICE_INCOME", amount_ktoman=2000, income_category_id="", bank_account_id="")
    assert debt_create.income_category_id is None
    assert debt_create.bank_account_id is None

    topup_create = DebtTopUpRequest(additional_amount_ktoman=500, bank_account_id="")
    assert topup_create.bank_account_id is None

    quick_create = QuickEntryCreate(amount_ktoman=50, type="EXPENSE", category_id="", to_account_id="", account_id=test_user.id, description="Test")
    assert quick_create.category_id is None
    assert quick_create.to_account_id is None

    # 2. Get 2 bank accounts for test_user
    accs = (await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
    )).scalars().all()
    assert len(accs) >= 2
    bank1, bank2 = accs[0], accs[1]
    b1_start, b2_start = bank1.balance_cached, bank2.balance_cached

    # 3. Create SERVICE_INCOME receivable with no explicit income_category_id (falls back to default)
    debt = await DebtService.create_debt(
        session=db_session,
        user_id=test_user.id,
        contact_name="امیرعلی نوری",
        debt_type="RECEIVABLE",
        total_amount_irr=ktoman_to_rials(2000.0),
        origin_type="SERVICE_INCOME",
        income_category_id=None,
        notes="قرارداد سئو سایت"
    )
    await db_session.commit()
    assert debt.total_amount == ktoman_to_rials(2000.0)
    assert debt.remaining_amount == ktoman_to_rials(2000.0)
    assert debt.status == "ACTIVE"

    # Verify zero deduction from bank1 and bank2 at creation
    await db_session.refresh(bank1)
    await db_session.refresh(bank2)
    assert bank1.balance_cached == b1_start
    assert bank2.balance_cached == b2_start

    # 4. Partial settlement: Amirali pays 800 k-Toman into Bank 1
    s1 = await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt.id,
        settlement_amount_irr=ktoman_to_rials(800.0),
        bank_account_id=bank1.id,
        notes="پرداخت قسط اول سئو"
    )
    await db_session.commit()
    await db_session.refresh(debt)
    await db_session.refresh(bank1)
    assert debt.status == "ACTIVE"
    assert debt.remaining_amount == ktoman_to_rials(1200.0)
    assert bank1.balance_cached == b1_start + ktoman_to_rials(800.0)

    # 5. Top-up: Amirali requests additional feature (+500 k-Toman) with zero bank outflow
    await DebtService.topup_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt.id,
        additional_amount_irr=ktoman_to_rials(500.0),
        notes="تغییرات تکمیلی قالب"
    )
    await db_session.commit()
    await db_session.refresh(debt)
    assert debt.total_amount == ktoman_to_rials(2500.0)
    assert debt.remaining_amount == ktoman_to_rials(1700.0)
    assert debt.status == "ACTIVE"

    # 6. Settle remaining 1,700 k-Toman into Bank 2
    s2 = await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt.id,
        settlement_amount_irr=ktoman_to_rials(1700.0),
        bank_account_id=bank2.id,
        notes="تسویه نهایی پروژه"
    )
    await db_session.commit()
    await db_session.refresh(debt)
    await db_session.refresh(bank2)
    assert debt.status == "SETTLED"
    assert debt.remaining_amount == 0
    assert bank2.balance_cached == b2_start + ktoman_to_rials(1700.0)

    # 7. Invariant check: Ledger is completely balanced
    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True

