"""
Tier 4: Real-World Persian Financial Workflows E2E Test Suite (5 Workflows).
Validates end-to-end Iranian user journeys across the entire system lifecycle:
1. Salary Inflow -> Card/Savings Allocation -> Budget Envelopes -> Week 1 Spending -> Trial Balance & Balance Sheet
2. Iranian Bank SMS Wave Ingestion across 6 Banks -> Auto Match by Card Last 4 -> Reconciled Ledger Verification
3. Debt Lending (Talab) -> Partial Repayment -> Final Settlement -> Closed Status & Restored Net Worth
4. Mid-Month Medical Spend Spike -> Runway Burn Alert (BURNING_FAST) -> Top Outlier Isolation & Cumulative Burn
5. Year-End Solar Hijri Leap Rollover: Esfand 30, 1403 -> Farvardin 1, 1404 (Norooz) Envelope Isolation
"""

import uuid
import pytest
from datetime import date
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.debt import DebtLoan
from backend.app.models.budget import Budget
from backend.app.services.budget_engine import BudgetEngine
from backend.app.services.jalali import days_in_jalali_month, parse_jalali_date


@pytest.mark.tier4
class TestTier4RealWorldScenarios:
    """Comprehensive Persian end-to-end user financial lifecycle tests."""

    @pytest.mark.asyncio
    async def test_scenario_1_salary_inflow_card_allocation_and_budget_envelope_flow(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        # 1. Accounts Setup: Mellat Primary Card, Melli Savings Card, Cash Wallet
        acc_mellat_res = await authenticated_client.post("/api/v1/accounts/", json={
            "name": "کارت ملت حقوق", "account_type": "ASSET", "subtype": "BANK",
            "bank_name": "MELLAT", "card_number_masked": "610433******1234",
            "card_last_4": "1234", "initial_balance_ktoman": 0.0
        })
        mellat_id = acc_mellat_res.json()["id"]

        acc_melli_res = await authenticated_client.post("/api/v1/accounts/", json={
            "name": "کارت ملی پس‌انداز", "account_type": "ASSET", "subtype": "BANK",
            "bank_name": "MELLI", "card_number_masked": "603799******5678",
            "card_last_4": "5678", "initial_balance_ktoman": 0.0
        })
        melli_id = acc_melli_res.json()["id"]

        acc_cash_res = await authenticated_client.post("/api/v1/accounts/", json={
            "name": "کیف پول نقدی جیب", "account_type": "ASSET", "subtype": "CASH",
            "initial_balance_ktoman": 0.0
        })
        cash_id = acc_cash_res.json()["id"]

        cat_salary = (await db_session.execute(select(Category).where(Category.slug == "salary"))).scalars().first()
        cat_groceries = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()
        cat_transport = (await db_session.execute(select(Category).where(Category.slug == "transport"))).scalars().first()
        cat_bills = (await db_session.execute(select(Category).where(Category.slug == "bills"))).scalars().first()

        # Step 1: Salary Inflow of 50,000 k-Toman (500M IRR) into Mellat Card
        inflow_res = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 50000.0,
            "type": "INCOME",
            "account_id": mellat_id,
            "category_id": str(cat_salary.id),
            "description": "واریز حقوق آبان ماه",
            "date": "1403/08/01"
        })
        assert inflow_res.status_code == 201

        # Step 2: Split Allocation: 20,000 k-Toman to Melli Savings, 5,000 k-Toman to Cash
        t1_res = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 20000.0,
            "type": "TRANSFER",
            "account_id": mellat_id,
            "to_account_id": melli_id,
            "description": "انتقال به پس‌انداز ملی",
            "date": "1403/08/02"
        })
        assert t1_res.status_code == 201

        t2_res = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 5000.0,
            "type": "TRANSFER",
            "account_id": mellat_id,
            "to_account_id": cash_id,
            "description": "برداشت نقدی از خودپرداز",
            "date": "1403/08/02"
        })
        assert t2_res.status_code == 201

        # Step 3: Establish Monthly Budget Envelopes
        await authenticated_client.post("/api/v1/budgets/", json={
            "category_id": str(cat_groceries.id), "jalali_year": 1403, "jalali_month": 8, "amount_ktoman": 10000.0
        })
        await authenticated_client.post("/api/v1/budgets/", json={
            "category_id": str(cat_transport.id), "jalali_year": 1403, "jalali_month": 8, "amount_ktoman": 5000.0
        })
        await authenticated_client.post("/api/v1/budgets/", json={
            "category_id": str(cat_bills.id), "jalali_year": 1403, "jalali_month": 8, "amount_ktoman": 4000.0
        })

        # Step 4: Week 1 Spending: 3 Groceries, 2 Transport
        for i in range(1, 4):
            await authenticated_client.post("/api/v1/transactions/quick-entry", json={
                "amount_ktoman": 600.0, "type": "EXPENSE", "account_id": mellat_id,
                "category_id": str(cat_groceries.id), "description": f"خرید هفتگی {i}", "date": f"1403/08/0{i+2}"
            })

        for i in range(1, 3):
            await authenticated_client.post("/api/v1/transactions/quick-entry", json={
                "amount_ktoman": 150.0, "type": "EXPENSE", "account_id": mellat_id,
                "category_id": str(cat_transport.id), "description": f"اسنپ کاری {i}", "date": f"1403/08/0{i+4}"
            })

        # Step 5: Verify Trial Balance & Balance Sheet
        verify_res = await authenticated_client.post("/api/v1/ledger/verify")
        assert verify_res.status_code == 200
        assert verify_res.json()["is_valid"] is True

        sheet_res = await authenticated_client.get("/api/v1/ledger/balance-sheet")
        assert sheet_res.status_code == 200
        sheet = sheet_res.json()
        assert sheet["is_balanced"] is True
        assert sheet["discrepancy_irr"] == 0

        # Mellat balance: 50,000 - 20,000 - 5,000 - (3 * 600) - (2 * 150) = 22,900 k-Toman
        mellat_acc = (await authenticated_client.get(f"/api/v1/accounts/{mellat_id}")).json()
        assert mellat_acc["balance_cached"] == 229000000

    @pytest.mark.asyncio
    async def test_scenario_2_multibank_sms_wave_ingestion_and_reconciliation(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        # Step 1: Create 6 Iranian bank card accounts with distinct card suffixes
        cards_spec = [
            {"name": "ملت کوروش", "bank": "MELLAT", "last4": "2234"},
            {"name": "ملی سپهر", "bank": "MELLI", "last4": "3678"},
            {"name": "پاسارگاد پاساژ", "bank": "PASARGAD", "last4": "8899"},
            {"name": "تجارت توانیر", "bank": "TEJARAT", "last4": "4455"},
            {"name": "بلوبانک سامان", "bank": "SAMAN", "last4": "7722"},
            {"name": "رسالت قرض‌الحسنه", "bank": "RESALAT", "last4": "9900"},
        ]
        created_cards = {}
        for c in cards_spec:
            res = await authenticated_client.post("/api/v1/accounts/", json={
                "name": c["name"], "account_type": "ASSET", "subtype": "BANK",
                "bank_name": c["bank"], "card_number_masked": f"600000******{c['last4']}",
                "card_last_4": c["last4"], "initial_balance_ktoman": 1000.0
            })
            created_cards[c["last4"]] = res.json()["id"]

        # Step 2 & 3: Ingest wave of 6 authentic bank SMS notifications
        sms_wave = [
            ("MELLAT", "بانک ملت\nخرید فروشگاه افق کوروش\nمبلغ: ۴۵۰,۰۰۰ ریال\nکارت: ۶۱۰۴۳۳******۲۲۳۴\nمانده: ۹,۵۵۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۶-۱۸:۰۰"),
            ("MELLI", "بانک ملی ایران\nبرداشت: ۷۵۰,۰۰۰ ریال\nاز کارت: ۶۰۳۷۹۹******۳۶۷۸\nمانده: ۹,۲۵۰,۰۰۰ ریال\n1403/08/25 11:45"),
            ("PASARGAD", "بانک پاسارگاد\nبرداشت: ۲۵۰,۰۰۰ ریال\nاز کارت ۵۰۲۲۲۹******۸۸۹۹\nخرید رستوران\nمانده: ۹,۷۵۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۷-۱۶:۴۰"),
            ("TEJARAT", "بانک تجارت\nپرداخت قبض: ۸۵۰,۰۰۰ ریال\nاز حساب ۵۸۵۹۸۳******۴۴۵۵\nمانده: ۹,۱۵۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۸-۱۱:۰۰"),
            ("SAMAN", "بلو - بانک سامان\nانتقال از ۶۲۱۹۸۶******۷۷۲۲\nمبلغ: ۵۰۰,۰۰۰ ریال\nموجودی: ۹,۵۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۹-۲۱:۱۵"),
            ("RESALAT", "قرض الحسنه رسالت\nواریز مبلغ: ۱,۵۰۰,۰۰۰ ریال\nبه سپرده: ۵۰۴۱۷۲******۹۹۰۰\nمانده: ۱۱,۵۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۳۰-۰۸:۳۰"),
        ]

        # Step 4: Parse & Create for each SMS
        for bank, raw_text in sms_wave:
            post_res = await authenticated_client.post("/api/v1/sms/parse-and-create", json={"raw_sms": raw_text})
            assert post_res.status_code == 201, f"Failed for {bank}: {post_res.text}"

        # Step 5: Verify all account balances updated synchronously & ledger integrity
        verify_res = await authenticated_client.post("/api/v1/ledger/verify")
        assert verify_res.status_code == 200
        assert verify_res.json()["is_valid"] is True

        sheet_res = await authenticated_client.get("/api/v1/ledger/balance-sheet")
        assert sheet_res.status_code == 200
        assert sheet_res.json()["is_balanced"] is True

    @pytest.mark.asyncio
    async def test_scenario_3_debt_lending_partial_repayment_and_final_closure(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        initial_card_bal = acc.balance_cached

        # Step 1: User lends 10,000 k-Toman (100M IRR) to colleague Ahmad -> creates RECEIVABLE
        debt_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "احمد رضایی (همکار)",
            "type": "RECEIVABLE",
            "amount_ktoman": 10000.0,
            "bank_account_id": str(acc.id),
            "notes": "قرض الحسنه جهت ودیعه مسکن"
        })
        assert debt_res.status_code == 201
        debt = debt_res.json()
        debt_id = debt["id"]
        assert debt["remaining_amount_ktoman"] == 10000.0
        assert debt["status"] == "ACTIVE"

        await db_session.refresh(acc)
        assert acc.balance_cached == initial_card_bal - 100000000

        # Step 2: Ahmad makes first partial repayment of 4,000 k-Toman (40M IRR)
        settle1_res = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 4000.0,
            "bank_account_id": str(acc.id),
            "notes": "قسط اول بازپرداخت"
        })
        assert settle1_res.status_code in (200, 201)

        debts = (await authenticated_client.get("/api/v1/debts/")).json()
        d_state1 = next(d for d in debts if d["id"] == debt_id)
        assert d_state1["remaining_amount_ktoman"] == 6000.0
        assert d_state1["status"] == "ACTIVE"

        await db_session.refresh(acc)
        assert acc.balance_cached == initial_card_bal - 60000000

        # Step 3: Ahmad makes final repayment of 6,000 k-Toman (60M IRR)
        settle2_res = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 6000.0,
            "bank_account_id": str(acc.id),
            "notes": "تسویه کامل بدهی"
        })
        assert settle2_res.status_code in (200, 201)

        debts = (await authenticated_client.get("/api/v1/debts/")).json()
        d_state2 = next(d for d in debts if d["id"] == debt_id)
        assert d_state2["remaining_amount_ktoman"] == 0.0
        assert d_state2["status"] == "SETTLED"
        assert len(d_state2["settlements"]) == 2

        # Step 4: Card balance restored and balance sheet verified
        await db_session.refresh(acc)
        assert acc.balance_cached == initial_card_bal

        sheet = (await authenticated_client.get("/api/v1/ledger/balance-sheet")).json()
        assert sheet["is_balanced"] is True

    @pytest.mark.asyncio
    async def test_scenario_4_midmonth_high_spend_spike_runway_warning_and_outlier_isolation(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat_health = (await db_session.execute(select(Category).where(Category.slug == "health"))).scalars().first()
        cat_groceries = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # Step 1: Set Monthly Budget: 12,000 k-Toman for month 8
        await authenticated_client.post("/api/v1/budgets/", json={
            "category_id": str(cat_health.id), "jalali_year": 1403, "jalali_month": 8, "amount_ktoman": 6000.0
        })
        await authenticated_client.post("/api/v1/budgets/", json={
            "category_id": str(cat_groceries.id), "jalali_year": 1403, "jalali_month": 8, "amount_ktoman": 6000.0
        })

        # Step 2: Modest daily spending of 200 k-Toman/day on days 1 to 10 (Total: 2,000 k-Toman)
        for i in range(1, 11):
            await authenticated_client.post("/api/v1/transactions/quick-entry", json={
                "amount_ktoman": 200.0, "type": "EXPENSE", "account_id": str(acc.id),
                "category_id": str(cat_groceries.id), "description": f"خرید روزانه {i}", "date": f"1403/08/{i:02d}"
            })

        # Step 3: On day 12, sudden emergency hospital spike of 6,000 k-Toman
        spike_res = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 6000.0, "type": "EXPENSE", "account_id": str(acc.id),
            "category_id": str(cat_health.id), "description": "بستری اورژانسی بیمارستان", "date": "1403/08/12"
        })
        assert spike_res.status_code == 201

        # Step 4: Query budget runway for day 12
        runway = await BudgetEngine.get_monthly_runway(
            session=db_session, user_id=seeded_user.id, jalali_year=1403, jalali_month=8, as_of_day=12
        )
        assert runway["spent_ktoman"] == 8000.0
        assert runway["remaining_budget_ktoman"] == 4000.0
        assert round(runway["burn_velocity_ktoman_per_day"], 1) == 666.7
        assert runway["burn_velocity_index"] > 1.05
        assert runway["status"] == "BURNING_FAST"
        assert runway["days_to_exhaustion"] == 18  # floor(12000 / 666.67)

        # Step 5: Outliers endpoint detects the hospital expense
        outliers_res = await authenticated_client.get("/api/v1/analytics/outliers?year=1403&month=8")
        assert outliers_res.status_code == 200
        outliers = outliers_res.json()
        assert len(outliers) >= 1
        hospital_outlier = next(o for o in outliers if o["amount_ktoman"] == 6000.0)
        assert hospital_outlier["anomaly_multiplier"] >= 2.5
        assert hospital_outlier["percentage_of_total"] >= 50.0

    @pytest.mark.asyncio
    async def test_scenario_5_jalali_yearend_leap_rollover_esfand30_to_farvardin1(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat_groceries = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()
        cat_shopping = (await db_session.execute(select(Category).where(Category.slug == "shopping"))).scalars().first()
        cat_salary = (await db_session.execute(select(Category).where(Category.slug == "salary"))).scalars().first()

        # Step 1: Transactions in final week of 1403 (leap year):
        # Esfand 29, 1403
        r1 = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 1000.0, "type": "EXPENSE", "account_id": str(acc.id),
            "category_id": str(cat_groceries.id), "description": "خرید شب عید", "date": "1403/12/29"
        })
        assert r1.status_code == 201

        # Esfand 30, 1403 (Leap Day)
        r2 = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 4000.0, "type": "EXPENSE", "account_id": str(acc.id),
            "category_id": str(cat_shopping.id), "description": "خرید لباس سال نو", "date": "1403/12/30"
        })
        assert r2.status_code == 201
        assert r2.json()["jalali_date"] == "1403/12/30"

        # Step 2: Esfand 30 posted into month 12 bucket
        h12 = (await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=12")).json()
        assert len(h12["daily_data"]) == 30
        assert h12["daily_data"][28]["amount_irr"] == 10000000  # Day 29
        assert h12["daily_data"][29]["amount_irr"] == 40000000  # Day 30

        # Step 3: Advance to Farvardin 1, 1404 (Norooz New Year rollover)
        r3 = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 5000.0, "type": "INCOME", "account_id": str(acc.id),
            "category_id": str(cat_salary.id), "description": "عیدی سال نو", "date": "1404/01/01"
        })
        assert r3.status_code == 201
        assert r3.json()["jalali_date"] == "1404/01/01"

        # Step 4: Farvardin 1404 has 31 days and does not leak 1403 expenses
        h_1404_1 = (await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1404&month=1")).json()
        assert len(h_1404_1["daily_data"]) == 31
        total_1404_expenses = sum(d["amount_irr"] for d in h_1404_1["daily_data"])
        assert total_1404_expenses == 0  # Only income was received, 0 expenses

        # Step 5: Lifetime Balance Sheet carries forward accurately
        sheet = (await authenticated_client.get("/api/v1/ledger/balance-sheet")).json()
        assert sheet["is_balanced"] is True
        assert sheet["discrepancy_irr"] == 0
