"""
Tier 1: Feature Coverage E2E Test Suite (34 Tests).
Validates core features F1 through F6 against public API endpoints and database invariants.
Category-Partition Equivalence Classes:
- F1: Bank SMS Parsing across 6 major Iranian banks (6 tests)
- F2: Sub-3s Quick Entry API with atomic Rial conversion (5 tests)
- F3: Double-Entry Balancing & Atomic Rial Storage Invariant (6 tests)
- F4: Jalali Calendar & Budget Burn Runway (6 tests)
- F5: 5 Visual Analytics Endpoints (6 tests)
- F6: Multi-Account & Debt Settlement Lifecycle (5 tests)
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
from backend.app.services.jalali import days_in_jalali_month, gregorian_to_jalali
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman


# ============================================================================
# Feature F1: Bank SMS Parsing & Normalization (6 Tests)
# ============================================================================

@pytest.mark.tier1
@pytest.mark.sms
class TestTier1F1BankSMSParsing:
    """Verifies SMS parsing and normalization across 6 major Iranian banks."""

    @pytest.mark.asyncio
    async def test_f1_01_mellat_debit_sms_parsing(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "بانک ملت\nبرداشت: ۱,۲۵۰,۰۰۰ ریال\nاز: ۶۱۰۴۳۳******۱۲۳۴\nمانده: ۴۵,۲۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۵-۱۴:۳۲"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "MELLAT"
        assert data["transaction_type"] == "DEBIT"
        assert data["amount_irr"] == 1250000
        assert data["amount_ktoman"] == 125.0
        assert data["balance_irr"] == 45200000
        assert data["balance_ktoman"] == 4520.0
        assert data["jalali_date"] == "1403/08/25"
        assert data["card_last_4"] == "1234"
        assert data["is_valid"] is True

    @pytest.mark.asyncio
    async def test_f1_02_melli_credit_sms_parsing(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "بانک ملی ایران\nواریز مبلغ: ۳۰,۰۰۰,۰۰۰ ریال\nبه حساب: ۰۱۰۲۵۶۷۸۹۰۰۱\nمانده: ۵۲,۰۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۶ ۱۰:۱۵"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "MELLI"
        assert data["transaction_type"] == "CREDIT"
        assert data["amount_irr"] == 30000000
        assert data["amount_ktoman"] == 3000.0
        assert data["balance_irr"] == 52000000
        assert data["jalali_date"] == "1403/08/26"
        assert data["is_valid"] is True

    @pytest.mark.asyncio
    async def test_f1_03_pasargad_debit_sms_parsing(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "بانک پاسارگاد\nبرداشت مبلغ ۲۵۰,۰۰۰ ریال\nاز کارت ۵۰۲۲۲۹******۸۸۹۹\nخرید کافه رستوران سنتی\nمانده: ۱۸,۷۵۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۷-۱۶:۴۰:۱۲"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "PASARGAD"
        assert data["transaction_type"] == "DEBIT"
        assert data["amount_irr"] == 250000
        assert data["amount_ktoman"] == 25.0
        assert data["card_last_4"] == "8899"
        assert data["detected_category_slug"] == "dining"
        assert data["is_valid"] is True

    @pytest.mark.asyncio
    async def test_f1_04_tejarat_debit_bill_sms_parsing(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "بانک تجارت\nپرداخت قبض: ۸۵۰,۰۰۰ ریال\nاز حساب ۵۸۵۹۸۳******۴۴۵۵\nمانده: ۱۲,۳۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۸-۱۱:۰۰"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "TEJARAT"
        assert data["transaction_type"] == "DEBIT"
        assert data["amount_irr"] == 850000
        assert data["amount_ktoman"] == 85.0
        assert data["card_last_4"] == "4455"
        assert data["detected_category_slug"] == "bills"
        assert data["is_valid"] is True

    @pytest.mark.asyncio
    async def test_f1_05_saman_blubank_transfer_sms_parsing(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "بلو - بانک سامان\nانتقال از ۶۲۱۹۸۶******۷۷۲۲\nمبلغ: ۵,۰۰۰,۰۰۰ ریال\nموجودی: ۳۴,۵۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۹-۲۱:۱۵"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "SAMAN"
        assert data["transaction_type"] == "DEBIT"
        assert data["amount_irr"] == 5000000
        assert data["amount_ktoman"] == 500.0
        assert data["card_last_4"] == "7722"
        assert data["balance_irr"] == 34500000
        assert data["is_valid"] is True

    @pytest.mark.asyncio
    async def test_f1_06_resalat_loan_deposit_sms_parsing(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "قرض الحسنه رسالت\nواریز مبلغ: ۱۵,۰۰۰,۰۰۰ ریال\nبه سپرده: ۵۰۴۱۷۲******۹۹۰۰\nمانده: ۱۶,۲۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۳۰-۰۸:۳۰"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "RESALAT"
        assert data["transaction_type"] == "CREDIT"
        assert data["amount_irr"] == 15000000
        assert data["amount_ktoman"] == 1500.0
        assert data["card_last_4"] == "9900"
        assert data["is_valid"] is True


# ============================================================================
# Feature F2: Sub-3s Quick Entry API (5 Tests)
# ============================================================================

@pytest.mark.tier1
class TestTier1F2QuickEntry:
    """Verifies sub-3s quick entry endpoint with balanced entries."""

    @pytest.mark.asyncio
    async def test_f2_01_standard_ktoman_quick_expense(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "groceries")
        )).scalars().first()

        prev_balance = acc.balance_cached
        payload = {
            "amount_ktoman": 150.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید سوپرمارکت",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["amount_irr"] == 1500000
        assert data["amount_ktoman"] == 150.0
        assert data["jalali_date"] == "1403/08/25"

        await db_session.refresh(acc)
        assert acc.balance_cached == prev_balance - 1500000

    @pytest.mark.asyncio
    async def test_f2_02_quick_income_with_bank_credit(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "salary")
        )).scalars().first()

        prev_balance = acc.balance_cached
        payload = {
            "amount_ktoman": 2500.0,
            "type": "INCOME",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "پاداش ماهانه",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["amount_irr"] == 25000000

        await db_session.refresh(acc)
        assert acc.balance_cached == prev_balance + 25000000

    @pytest.mark.asyncio
    async def test_f2_03_quick_entry_auto_ledger_generation(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "groceries")
        )).scalars().first()

        payload = {
            "amount_ktoman": 150.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید مواد اولیه",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        entries = data["entries"]
        assert len(entries) == 2
        debits = [e for e in entries if e["entry_type"] == "DEBIT"]
        credits = [e for e in entries if e["entry_type"] == "CREDIT"]
        assert len(debits) == 1
        assert len(credits) == 1
        assert debits[0]["amount_irr"] == credits[0]["amount_irr"] == 1500000

    @pytest.mark.asyncio
    async def test_f2_04_quick_entry_jalali_date_parsing(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "other")
        )).scalars().first()

        payload = {
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید آخر شهریور",
            "date": "1403/06/31"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["jalali_date"] == "1403/06/31"
        assert data["transaction_date"] == "2024-09-21"

    @pytest.mark.asyncio
    async def test_f2_05_quick_entry_category_assignment(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "transport")
        )).scalars().first()

        payload = {
            "amount_ktoman": 35.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "اسنپ به فرودگاه",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["category_id"] == str(cat.id)


# ============================================================================
# Feature F3: Double-Entry Balancing & Atomic Rial Storage (6 Tests)
# ============================================================================

@pytest.mark.tier1
@pytest.mark.ledger
class TestTier1F3DoubleEntryBalancing:
    """Verifies double-entry balancing and atomic Rial storage precision."""

    @pytest.mark.asyncio
    async def test_f3_01_assets_equals_liabilities_plus_equity_invariant(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/ledger/balance-sheet")
        assert res.status_code == 200, res.text
        sheet = res.json()
        assert sheet["is_balanced"] is True
        assert sheet["discrepancy_irr"] == 0
        expected = sheet["liabilities_total_irr"] + sheet["equity_total_irr"] + sheet["net_income_irr"]
        assert sheet["assets_total_irr"] == expected

    @pytest.mark.asyncio
    async def test_f3_02_sum_debits_equals_sum_credits_validation(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        accounts = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().all()
        acc1, acc2 = accounts[0], accounts[1]

        payload = {
            "transaction_date": "2024-11-15",
            "description": "انتقال متوازن بین حساب‌ها",
            "entries": [
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": 7500000},
                {"account_id": str(acc2.id), "entry_type": "CREDIT", "amount_irr": 7500000}
            ]
        }
        res = await authenticated_client.post("/api/v1/transactions/", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        debits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "DEBIT")
        credits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "CREDIT")
        assert debits == credits == 7500000

    @pytest.mark.asyncio
    async def test_f3_03_atomic_rial_storage_in_bigint(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "shopping")
        )).scalars().first()

        # 12,345,678 IRR = 1234.5678 k-Toman
        payload = {
            "amount_ktoman": 1234.5678,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید با رقم دقیق ریالی",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["amount_irr"] == 12345678

        # Direct database inspection
        q = select(LedgerEntry).where(LedgerEntry.transaction_id == uuid.UUID(data["id"]))
        entries = (await db_session.execute(q)).scalars().all()
        assert any(e.amount == 12345678 for e in entries)

    @pytest.mark.asyncio
    async def test_f3_04_multi_split_four_legged_balancing(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        accounts = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().all()
        acc1, acc2 = accounts[0], accounts[1]

        # Create or find Income and Tax Expense categories/accounts
        salary_cat = (await db_session.execute(
            select(Category).where(Category.slug == "salary")
        )).scalars().first()
        fee_cat = (await db_session.execute(
            select(Category).where(Category.slug == "bank_fee")
        )).scalars().first()

        fee_acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.subtype == "bank_fee")
        )).scalars().first()
        if not fee_acc:
            fee_acc = Account(
                user_id=seeded_user.id, name="هزینه کارمزد", account_type="EXPENSE",
                subtype="bank_fee", balance_cached=0
            )
            db_session.add(fee_acc)
            await db_session.flush()

        income_acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.subtype == "salary")
        )).scalars().first()
        if not income_acc:
            income_acc = Account(
                user_id=seeded_user.id, name="درآمد حقوق", account_type="INCOME",
                subtype="salary", balance_cached=0
            )
            db_session.add(income_acc)
            await db_session.flush()

        # 4-legged journal entry:
        # Debits: Card1 (30M) + Card2 (15M) = 45M
        # Credits: Salary (40M) + Fee/Other (5M) = 45M
        payload = {
            "transaction_date": "2024-11-15",
            "description": "سند مرکب چهار طرفه حقوق",
            "entries": [
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": 30000000},
                {"account_id": str(acc2.id), "entry_type": "DEBIT", "amount_irr": 15000000},
                {"account_id": str(income_acc.id), "entry_type": "CREDIT", "amount_irr": 40000000},
                {"account_id": str(fee_acc.id), "entry_type": "CREDIT", "amount_irr": 5000000}
            ]
        }
        res = await authenticated_client.post("/api/v1/transactions/", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert len(data["entries"]) == 4
        debits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "DEBIT")
        credits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "CREDIT")
        assert debits == credits == 45000000

    @pytest.mark.asyncio
    async def test_f3_05_balance_sheet_endpoint_reporting(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/ledger/balance-sheet")
        assert res.status_code == 200, res.text
        data = res.json()
        for key in ["assets_total_irr", "liabilities_total_irr", "equity_total_irr", "liquid_net_worth_irr"]:
            assert key in data
        assert data["liquid_net_worth_irr"] == data["assets_total_irr"] - data["liabilities_total_irr"]

    @pytest.mark.asyncio
    async def test_f3_06_ledger_integrity_verification_endpoint(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.post("/api/v1/ledger/verify")
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["is_valid"] is True
        assert data["imbalanced_transaction_ids"] == []


# ============================================================================
# Feature F4: Jalali Calendar & Budget Burn Runway (6 Tests)
# ============================================================================

@pytest.mark.tier1
@pytest.mark.jalali
class TestTier1F4JalaliCalendarAndRunway:
    """Verifies astronomical Jalali month lengths and budget runway metrics."""

    @pytest.mark.asyncio
    async def test_f4_01_jalali_first_half_31_day_month_length(self, authenticated_client: AsyncClient):
        for month in range(1, 7):
            res = await authenticated_client.get(f"/api/v1/budgets/runway?year=1403&month={month}")
            assert res.status_code == 200, res.text
            assert res.json()["days_in_month"] == 31

    @pytest.mark.asyncio
    async def test_f4_02_jalali_second_half_30_day_month_length(self, authenticated_client: AsyncClient):
        for month in range(7, 12):
            res = await authenticated_client.get(f"/api/v1/budgets/runway?year=1403&month={month}")
            assert res.status_code == 200, res.text
            assert res.json()["days_in_month"] == 30

    @pytest.mark.asyncio
    async def test_f4_03_jalali_1403_leap_year_esfand_30_days(self, authenticated_client: AsyncClient):
        # 1403 is a confirmed leap year -> 30 days
        res_leap = await authenticated_client.get("/api/v1/budgets/runway?year=1403&month=12")
        assert res_leap.status_code == 200, res_leap.text
        assert res_leap.json()["days_in_month"] == 30

        # 1402 is a standard year -> 29 days
        res_std = await authenticated_client.get("/api/v1/budgets/runway?year=1402&month=12")
        assert res_std.status_code == 200, res_std.text
        assert res_std.json()["days_in_month"] == 29

    async def _seed_budget_and_spent(self, db_session: AsyncSession, seeded_user: User):
        # Seed budget: 6,000 k-Toman = 60,000,000 IRR for 1403/08
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()
        budget = Budget(
            user_id=seeded_user.id, category_id=cat.id,
            jalali_year=1403, jalali_month=8, amount=60000000
        )
        db_session.add(budget)

        # Seed spent: 2,500 k-Toman = 25,000,000 IRR on day 10
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        exp_acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.subtype == "groceries"))).scalars().first()
        if not exp_acc:
            exp_acc = Account(user_id=seeded_user.id, name="هزینه خوراک", account_type="EXPENSE", subtype="groceries", balance_cached=0)
            db_session.add(exp_acc)
            await db_session.flush()

        tx = Transaction(
            user_id=seeded_user.id, transaction_date=date(2024, 10, 31),
            jalali_date="1403/08/10", jalali_year=1403, jalali_month=8, jalali_day=10,
            description="خرید روز دهم", category_id=cat.id
        )
        db_session.add(tx)
        await db_session.flush()

        e1 = LedgerEntry(transaction_id=tx.id, account_id=exp_acc.id, entry_type="DEBIT", amount=25000000)
        e2 = LedgerEntry(transaction_id=tx.id, account_id=acc.id, entry_type="CREDIT", amount=25000000)
        db_session.add_all([e1, e2])
        await db_session.commit()

    @pytest.mark.asyncio
    async def test_f4_04_budget_runway_burn_velocity_calculation(
        self, db_session: AsyncSession, seeded_user: User
    ):
        await self._seed_budget_and_spent(db_session, seeded_user)
        runway = await BudgetEngine.get_monthly_runway(
            session=db_session, user_id=seeded_user.id, jalali_year=1403, jalali_month=8, as_of_day=10
        )
        assert runway["total_budget_ktoman"] == 6000.0
        assert runway["spent_ktoman"] == 2500.0
        assert runway["remaining_budget_ktoman"] == 3500.0
        assert runway["burn_velocity_ktoman_per_day"] == 250.0
        assert runway["daily_runway_ktoman"] == 175.0

    @pytest.mark.asyncio
    async def test_f4_05_budget_runway_burn_velocity_index(
        self, db_session: AsyncSession, seeded_user: User
    ):
        await self._seed_budget_and_spent(db_session, seeded_user)
        runway = await BudgetEngine.get_monthly_runway(
            session=db_session, user_id=seeded_user.id, jalali_year=1403, jalali_month=8, as_of_day=10
        )
        # Ideal velocity: 6000 / 30 = 200 k-Toman/day. Actual: 250 k-Toman/day. BVI = 1.25
        assert runway["burn_velocity_index"] == 1.25
        assert runway["status"] == "BURNING_FAST"

    @pytest.mark.asyncio
    async def test_f4_06_budget_runway_days_to_exhaustion_projection(
        self, db_session: AsyncSession, seeded_user: User
    ):
        await self._seed_budget_and_spent(db_session, seeded_user)
        runway = await BudgetEngine.get_monthly_runway(
            session=db_session, user_id=seeded_user.id, jalali_year=1403, jalali_month=8, as_of_day=10
        )
        # Days to exhaustion: floor(6000 / 250) = 24
        assert runway["days_to_exhaustion"] == 24


# ============================================================================
# Feature F5: 5 Visual Analytics Endpoints (6 Tests)
# ============================================================================

@pytest.mark.tier1
@pytest.mark.analytics
class TestTier1F5VisualAnalyticsSuite:
    """Verifies the 5 ECharts visual analytics endpoints."""

    @pytest.mark.asyncio
    async def test_f5_01_sankey_flow_3_tier_dag_structure(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # Post an expense to produce flow data
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید میوه",
            "date": "1403/08/05"
        })

        res = await authenticated_client.get("/api/v1/analytics/sankey?year=1403&month=8")
        assert res.status_code == 200, res.text
        data = res.json()
        assert "nodes" in data and "links" in data
        assert isinstance(data["nodes"], list)
        assert isinstance(data["links"], list)
        assert len(data["nodes"]) > 0

    @pytest.mark.asyncio
    async def test_f5_02_jalali_heatmap_daily_spending_grid(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=8")
        assert res.status_code == 200, res.text
        data = res.json()
        assert "daily_data" in data
        assert len(data["daily_data"]) == 30
        assert data["daily_data"][0]["day"] == 1
        assert data["daily_data"][-1]["day"] == 30

    @pytest.mark.asyncio
    async def test_f5_03_cumulative_burn_daily_curve_vs_ideal(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/cumulative-burn?year=1403&month=8")
        assert res.status_code == 200, res.text
        data = res.json()
        assert len(data["days"]) == 30
        assert len(data["ideal_spend"]) == 30
        assert len(data["actual_spend"]) == 30

    @pytest.mark.asyncio
    async def test_f5_04_top_outliers_anomaly_detection_above_2_point_5x(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # Seed 4 normal transactions of 50 k-Toman
        for i in range(1, 5):
            await authenticated_client.post("/api/v1/transactions/quick-entry", json={
                "amount_ktoman": 50.0,
                "type": "EXPENSE",
                "account_id": str(acc.id),
                "category_id": str(cat.id),
                "description": f"خرید روزمره {i}",
                "date": f"1403/08/0{i}"
            })

        # Post an outlier of 5,000 k-Toman
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 5000.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید غیرمنتظره بزرگ",
            "date": "1403/08/10"
        })

        res = await authenticated_client.get("/api/v1/analytics/outliers?year=1403&month=8")
        assert res.status_code == 200, res.text
        outliers = res.json()
        assert len(outliers) >= 1
        assert outliers[0]["amount_ktoman"] == 5000.0
        assert outliers[0]["anomaly_multiplier"] >= 2.5

    @pytest.mark.asyncio
    async def test_f5_05_category_donut_breakdown_and_total_kpi(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/category-donut?year=1403&month=8")
        assert res.status_code == 200, res.text
        data = res.json()
        assert "total_irr" in data
        assert "total_ktoman" in data
        assert "series" in data
        if len(data["series"]) > 0:
            total_pct = sum(item["percentage"] for item in data["series"])
            assert abs(total_pct - 100.0) <= 1.0

    @pytest.mark.asyncio
    async def test_f5_06_analytics_time_series_jalali_date_coherence(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        h_res = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=8")
        d_res = await authenticated_client.get("/api/v1/analytics/category-donut?year=1403&month=8")
        assert h_res.status_code == 200
        assert d_res.status_code == 200

        heatmap_total_irr = sum(d["amount_irr"] for d in h_res.json()["daily_data"])
        donut_total_irr = d_res.json()["total_irr"]
        assert heatmap_total_irr == donut_total_irr


# ============================================================================
# Feature F6: Multi-Account & Debt Settlement Lifecycle (5 Tests)
# ============================================================================

@pytest.mark.tier1
@pytest.mark.accounts
class TestTier1F6MultiAccountAndDebtLifecycle:
    """Verifies bank cards management, debt creation (Qarz/Talab), and settlement lifecycle."""

    @pytest.mark.asyncio
    async def test_f6_01_bank_card_crud_and_masked_number(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        payload = {
            "name": "کارت ملت من",
            "account_type": "ASSET",
            "subtype": "BANK",
            "bank_name": "MELLAT",
            "card_number_masked": "610433******1234",
            "card_last_4": "1234",
            "initial_balance_ktoman": 5000.0
        }
        res = await authenticated_client.post("/api/v1/accounts/", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["card_last_4"] == "1234"
        assert data["balance_cached"] == 50000000

    @pytest.mark.asyncio
    async def test_f6_02_create_loan_payable_qarz(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        prev_balance = acc.balance_cached

        payload = {
            "contact_name": "رضا محمدی",
            "type": "PAYABLE",
            "amount_ktoman": 10000.0,
            "bank_account_id": str(acc.id)
        }
        res = await authenticated_client.post("/api/v1/debts/", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["remaining_amount_irr"] == 100000000
        assert data["type"] == "PAYABLE"

        await db_session.refresh(acc)
        # Qarz creates liability and debits bank card (+100M IRR)
        assert acc.balance_cached == prev_balance + 100000000

    @pytest.mark.asyncio
    async def test_f6_03_create_loan_receivable_talab(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        prev_balance = acc.balance_cached

        payload = {
            "contact_name": "سعید کریمی",
            "type": "RECEIVABLE",
            "amount_ktoman": 4000.0,
            "bank_account_id": str(acc.id)
        }
        res = await authenticated_client.post("/api/v1/debts/", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["remaining_amount_irr"] == 40000000
        assert data["type"] == "RECEIVABLE"

        await db_session.refresh(acc)
        # Talab credits bank card (-40M IRR)
        assert acc.balance_cached == prev_balance - 40000000

    @pytest.mark.asyncio
    async def test_f6_04_partial_debt_settlement_updating_card_balance(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()

        # Create debt of 4,000 k-Toman
        d_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "مریم احمدی",
            "type": "RECEIVABLE",
            "amount_ktoman": 4000.0,
            "bank_account_id": str(acc.id)
        })
        debt_id = d_res.json()["id"]

        await db_session.refresh(acc)
        bal_before = acc.balance_cached

        # Settle partial 1,500 k-Toman
        s_res = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 1500.0,
            "bank_account_id": str(acc.id)
        })
        assert s_res.status_code in (200, 201), s_res.text

        # Verify updated debt state
        d_list = (await authenticated_client.get("/api/v1/debts/")).json()
        debt_item = next(d for d in d_list if d["id"] == debt_id)
        assert debt_item["remaining_amount_irr"] == 25000000
        assert debt_item["remaining_amount_ktoman"] == 2500.0
        assert debt_item["status"] == "ACTIVE"

        await db_session.refresh(acc)
        assert acc.balance_cached == bal_before + 15000000

    @pytest.mark.asyncio
    async def test_f6_05_full_debt_settlement_closing_loan_status(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()

        # Create debt of 3,000 k-Toman
        d_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "علی رضایی",
            "type": "RECEIVABLE",
            "amount_ktoman": 3000.0,
            "bank_account_id": str(acc.id)
        })
        debt_id = d_res.json()["id"]

        # Settle full 3,000 k-Toman
        s_res = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 3000.0,
            "bank_account_id": str(acc.id)
        })
        assert s_res.status_code in (200, 201), s_res.text

        d_list = (await authenticated_client.get("/api/v1/debts/")).json()
        debt_item = next(d for d in d_list if d["id"] == debt_id)
        assert debt_item["remaining_amount_irr"] == 0
        assert debt_item["status"] == "SETTLED"
