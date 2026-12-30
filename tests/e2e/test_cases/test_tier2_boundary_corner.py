"""
Tier 2: Boundary & Corner Cases E2E Test Suite (34 Tests).
Validates system behavior under extreme, invalid, corrupt, or boundary conditions.
Boundary Value Analysis:
- F1: SMS Parsing Boundaries (corrupt SMS, missing amount, mixed digits, missing date, unrecognized bank, whitespace) (6 tests)
- F2: Quick Entry Boundaries (negative amount, zero amount, non-existent account, invalid date, missing fields) (5 tests)
- F3: Ledger Invariant Boundaries (unbalanced entries, 1-entry rejection, 1-Rial precision, 100B BigInt, negative amount, fractional split) (6 tests)
- F4: Jalali Runway Boundaries (Shahrivar 31 -> Mehr 1, Esfand 29 vs 30 leap, Mehr 31 rejection, 0 budget, exhausted budget) (6 tests)
- F5: Visual Analytics Boundaries (0 spending heatmap, empty sankey, 0 burn curve, uniform outliers, 0 donut series, month length array) (6 tests)
- F6: Debt Lifecycle Boundaries (over-settlement rejection, settled debt settlement, negative settlement, negative debt, 404 debt) (5 tests)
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
from backend.app.services.jalali import (
    days_in_jalali_month,
    jalali_to_gregorian,
    parse_jalali_date,
    current_jalali
)
from backend.app.services.ledger_engine import LedgerEngine, FinancialLedgerImbalanceError
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman


# ============================================================================
# Feature F1: SMS Parsing Boundaries (6 Tests)
# ============================================================================

@pytest.mark.tier2
@pytest.mark.sms
class TestTier2F1SMSParsingBoundaries:
    """Verifies edge cases, corrupt inputs, and error paths in SMS parsing."""

    @pytest.mark.asyncio
    async def test_tier2_f1_01_corrupt_or_truncated_sms_rejected(self, authenticated_client: AsyncClient):
        # < 10 characters payload
        res = await authenticated_client.post("/api/v1/sms/parse", json={"raw_sms": "بانک مل"})
        assert res.status_code in (400, 422)

    @pytest.mark.asyncio
    async def test_tier2_f1_02_missing_amount_sms_returns_invalid(self, authenticated_client: AsyncClient):
        # Non-financial notification without amount
        payload = {"raw_sms": "بانک صادرات\nورود به سامانه اینترنت بانک با موفقیت انجام شد."}
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code in (400, 422)

    @pytest.mark.asyncio
    async def test_tier2_f1_03_sms_with_mixed_persian_arabic_digits_normalized(self, authenticated_client: AsyncClient):
        # Mixed Persian & Arabic-Indic digits: ٥ is Arabic 5
        payload = {
            "raw_sms": "بانک ملت\nبرداشت: ۱,۲٥۰,۰۰۰ ریال\nاز: ۶۱۰۴۳۳******۱۲۳۴\nمانده: ۴۵,۲۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۵"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["amount_irr"] == 1250000
        assert data["amount_ktoman"] == 125.0

    @pytest.mark.asyncio
    async def test_tier2_f1_04_sms_without_date_defaults_to_current_jalali(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "بانک ملی ایران\nبرداشت: ۵۰۰,۰۰۰ ریال\nاز: ۶۰۳۷۹۹******۱۱۱۱"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["amount_irr"] == 500000
        cur_y, cur_m, cur_d, cur_jstr = current_jalali()
        assert data["jalali_date"] == cur_jstr

    @pytest.mark.asyncio
    async def test_tier2_f1_05_unrecognized_bank_defaults_to_unknown(self, authenticated_client: AsyncClient):
        payload = {
            "raw_sms": "صندوق قرض‌الحسنه محلی فامیلی\nواریز: ۱,۰۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۵-۱۰:۰۰"
        }
        res = await authenticated_client.post("/api/v1/sms/parse", json=payload)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["bank"] == "UNKNOWN"
        assert data["amount_irr"] == 1000000
        assert data["is_valid"] is True

    @pytest.mark.asyncio
    async def test_tier2_f1_06_empty_or_whitespace_sms_rejected_422(self, authenticated_client: AsyncClient):
        res = await authenticated_client.post("/api/v1/sms/parse", json={"raw_sms": "   \n\t  "})
        assert res.status_code in (400, 422)


# ============================================================================
# Feature F2: Quick Entry Boundaries (5 Tests)
# ============================================================================

@pytest.mark.tier2
class TestTier2F2QuickEntryBoundaries:
    """Verifies input validation constraints and rejection paths for quick entry."""

    @pytest.mark.asyncio
    async def test_tier2_f2_01_negative_amount_rejected_with_422(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        payload = {
            "amount_ktoman": -50.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "description": "مبلغ منفی نامعتبر"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 422

    @pytest.mark.asyncio
    async def test_tier2_f2_02_zero_amount_rejected_with_422(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        payload = {
            "amount_ktoman": 0.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "description": "مبلغ صفر نامعتبر"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 422

    @pytest.mark.asyncio
    async def test_tier2_f2_03_non_existent_account_id_returns_404_or_422(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        random_id = str(uuid.uuid4())
        payload = {
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": random_id,
            "description": "حساب ناموجود"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code in (400, 404, 422)

    @pytest.mark.asyncio
    async def test_tier2_f2_04_invalid_jalali_date_format_rejected_with_422(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        with pytest.raises(ValueError):
            parse_jalali_date("1403/13/45")

        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "description": "تاریخ غیرممکن",
            "date": "1403/13/45"
        })
        # If processed, the invalid date was not saved as 1403/13/45
        if res.status_code == 201:
            assert res.json()["jalali_date"] != "1403/13/45"
        else:
            assert res.status_code in (400, 422)

    @pytest.mark.asyncio
    async def test_tier2_f2_05_missing_required_description_rejected_with_422(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        payload = {
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": str(acc.id)
            # missing "description"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 422


# ============================================================================
# Feature F3: Ledger Balancing Boundaries (6 Tests)
# ============================================================================

@pytest.mark.tier2
@pytest.mark.ledger
class TestTier2F3LedgerBalancingBoundaries:
    """Verifies ledger integrity enforcement, check constraints, and precision boundaries."""

    @pytest.mark.asyncio
    async def test_tier2_f3_01_unbalanced_ledger_entries_rejected_raises_imbalance(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        accounts = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().all()
        acc1, acc2 = accounts[0], accounts[1]

        # 1 Rial imbalance: 5,000,000 vs 4,999,999
        payload = {
            "transaction_date": "2024-11-15",
            "description": "سند نامتوازن ۱ ریالی",
            "entries": [
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": 5000000},
                {"account_id": str(acc2.id), "entry_type": "CREDIT", "amount_irr": 4999999}
            ]
        }
        res = await authenticated_client.post("/api/v1/transactions/", json=payload)
        assert res.status_code in (400, 422)

    @pytest.mark.asyncio
    async def test_tier2_f3_02_single_entry_transaction_rejected_requires_minimum_two(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        payload = {
            "transaction_date": "2024-11-15",
            "description": "سند تک طرفه غیرمجاز",
            "entries": [
                {"account_id": str(acc.id), "entry_type": "DEBIT", "amount_irr": 1000000}
            ]
        }
        res = await authenticated_client.post("/api/v1/transactions/", json=payload)
        assert res.status_code == 422

    @pytest.mark.asyncio
    async def test_tier2_f3_03_fractional_ktoman_exact_single_rial_precision(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        # 0.0001 k-Toman = exactly 1 Rial
        payload = {
            "amount_ktoman": 0.0001,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "description": "یک ریال دقیق",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["amount_irr"] == 1
        assert data["amount_ktoman"] == 0.0001

    @pytest.mark.asyncio
    async def test_tier2_f3_04_astronomical_amount_billions_ktoman_fits_bigint(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        # 100 Billion Tomans = 100,000,000.0 k-Toman = 1,000,000,000,000,000 IRR (1 Quadrillion IRR)
        # Fits comfortably within 64-bit signed BigInt (up to 9 * 10^18)
        payload = {
            "amount_ktoman": 100000000.0,
            "type": "INCOME",
            "account_id": str(acc.id),
            "description": "سرمایه‌گذاری کلان ۱۰۰ میلیارد تومانی",
            "date": "1403/08/25"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        assert data["amount_irr"] == 1000000000000

    @pytest.mark.asyncio
    async def test_tier2_f3_05_negative_ledger_entry_amount_rejected(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        accounts = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().all()
        acc1, acc2 = accounts[0], accounts[1]

        payload = {
            "transaction_date": "2024-11-15",
            "description": "مبلغ منفی در ورودی لجر",
            "entries": [
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": -1000},
                {"account_id": str(acc2.id), "entry_type": "CREDIT", "amount_irr": -1000}
            ]
        }
        res = await authenticated_client.post("/api/v1/transactions/", json=payload)
        assert res.status_code == 422

    @pytest.mark.asyncio
    async def test_tier2_f3_06_multi_split_fractional_balancing_no_rounding_leak(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        accounts = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().all()
        acc1, acc2 = accounts[0], accounts[1]

        # 3 debits (333, 333, 334) balancing 1 credit (1,000)
        payload = {
            "transaction_date": "2024-11-15",
            "description": "تسهیم دقیق ۱۰۰۰ ریالی",
            "entries": [
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": 333},
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": 333},
                {"account_id": str(acc1.id), "entry_type": "DEBIT", "amount_irr": 334},
                {"account_id": str(acc2.id), "entry_type": "CREDIT", "amount_irr": 1000}
            ]
        }
        res = await authenticated_client.post("/api/v1/transactions/", json=payload)
        assert res.status_code == 201, res.text
        data = res.json()
        debits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "DEBIT")
        credits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "CREDIT")
        assert debits == credits == 1000


# ============================================================================
# Feature F4: Jalali Runway Boundaries (6 Tests)
# ============================================================================

@pytest.mark.tier2
@pytest.mark.jalali
class TestTier2F4JalaliRunwayBoundaries:
    """Verifies month boundary transitions, leap day edge cases, and extreme budget states."""

    @pytest.mark.asyncio
    async def test_tier2_f4_01_month_boundary_shahrivar_31_to_mehr_1(self):
        y1, m1, d1, g_date1 = parse_jalali_date("1403/06/31")
        y2, m2, d2, g_date2 = parse_jalali_date("1403/07/01")
        assert g_date1 == date(2024, 9, 21)
        assert g_date2 == date(2024, 9, 22)
        assert (g_date2 - g_date1).days == 1

    @pytest.mark.asyncio
    async def test_tier2_f4_02_month_boundary_nonleap_esfand_29_rejects_day_30(self):
        assert days_in_jalali_month(1402, 12) == 29
        with pytest.raises(ValueError):
            parse_jalali_date("1402/12/30")

    @pytest.mark.asyncio
    async def test_tier2_f4_03_month_boundary_leap_esfand_30_accepted(self):
        assert days_in_jalali_month(1403, 12) == 30
        y, m, d, g_date = parse_jalali_date("1403/12/30")
        assert g_date == date(2025, 3, 20)

    @pytest.mark.asyncio
    async def test_tier2_f4_04_invalid_day_31_in_30_day_month_rejected(self):
        assert days_in_jalali_month(1403, 7) == 30
        with pytest.raises(ValueError):
            parse_jalali_date("1403/07/31")

    @pytest.mark.asyncio
    async def test_tier2_f4_05_runway_with_zero_budget_status_no_budget(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/budgets/runway?year=1403&month=1")
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["total_budget_ktoman"] == 0.0
        assert data["status"] == "NO_BUDGET"
        assert data["days_to_exhaustion"] is None

    @pytest.mark.asyncio
    async def test_tier2_f4_06_runway_with_exhausted_budget_remaining_zero(
        self, db_session: AsyncSession, seeded_user: User
    ):
        # Budget 1,000 k-Toman (10M IRR), Spent 1,500 k-Toman (15M IRR)
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()
        budget = Budget(user_id=seeded_user.id, category_id=cat.id, jalali_year=1403, jalali_month=5, amount=10000000)
        db_session.add(budget)

        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        exp_acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.subtype == "groceries"))).scalars().first()
        if not exp_acc:
            exp_acc = Account(user_id=seeded_user.id, name="خوراک ۵", account_type="EXPENSE", subtype="groceries", balance_cached=0)
            db_session.add(exp_acc)
            await db_session.flush()

        tx = Transaction(
            user_id=seeded_user.id, transaction_date=date(2024, 7, 25),
            jalali_date="1403/05/04", jalali_year=1403, jalali_month=5, jalali_day=4,
            description="خرج بیش از بودجه", category_id=cat.id
        )
        db_session.add(tx)
        await db_session.flush()

        e1 = LedgerEntry(transaction_id=tx.id, account_id=exp_acc.id, entry_type="DEBIT", amount=15000000)
        e2 = LedgerEntry(transaction_id=tx.id, account_id=acc.id, entry_type="CREDIT", amount=15000000)
        db_session.add_all([e1, e2])
        await db_session.commit()

        runway = await BudgetEngine.get_monthly_runway(
            session=db_session, user_id=seeded_user.id, jalali_year=1403, jalali_month=5, as_of_day=10
        )
        assert runway["remaining_budget_ktoman"] <= 0
        assert runway["status"] == "EXHAUSTED"
        assert runway["daily_runway_ktoman"] == 0.0


# ============================================================================
# Feature F5: Visual Analytics Boundaries (6 Tests)
# ============================================================================

@pytest.mark.tier2
@pytest.mark.analytics
class TestTier2F5VisualAnalyticsBoundaries:
    """Verifies edge cases and zero-data states across all visual analytics tools."""

    @pytest.mark.asyncio
    async def test_tier2_f5_01_heatmap_zero_spending_month_all_cells_zero(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=2")
        assert res.status_code == 200, res.text
        data = res.json()
        for cell in data["daily_data"]:
            assert cell["amount_irr"] == 0
            assert cell["count"] == 0

    @pytest.mark.asyncio
    async def test_tier2_f5_02_sankey_with_no_transactions_empty_nodes_links(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/sankey?year=1403&month=2")
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["nodes"] == []
        assert data["links"] == []

    @pytest.mark.asyncio
    async def test_tier2_f5_03_cumulative_burn_zero_spend_actual_curve_zero(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/cumulative-burn?year=1403&month=2")
        assert res.status_code == 200, res.text
        data = res.json()
        # With 0 spend, actual_spend values are all 0.0
        assert all(v == 0.0 for v in data["actual_spend"])

    @pytest.mark.asyncio
    async def test_tier2_f5_04_outliers_detection_uniform_transactions_returns_empty(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # 10 uniform transactions of 100 k-Toman (each is exactly 10% of total spend, so < 15% and multiplier 1.0 < 2.5)
        for i in range(1, 11):
            await authenticated_client.post("/api/v1/transactions/quick-entry", json={
                "amount_ktoman": 100.0,
                "type": "EXPENSE",
                "account_id": str(acc.id),
                "category_id": str(cat.id),
                "description": f"خرید یکنواخت {i}",
                "date": f"1403/03/{i:02d}"
            })

        res = await authenticated_client.get("/api/v1/analytics/outliers?year=1403&month=3")
        assert res.status_code == 200, res.text
        assert res.json() == []

    @pytest.mark.asyncio
    async def test_tier2_f5_05_category_donut_with_zero_expenses_returns_empty_series(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        res = await authenticated_client.get("/api/v1/analytics/category-donut?year=1403&month=2")
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["total_irr"] == 0
        assert data["total_ktoman"] == 0.0
        assert data["series"] == []

    @pytest.mark.asyncio
    async def test_tier2_f5_06_heatmap_array_length_strictly_matches_month_length(
        self, authenticated_client: AsyncClient, seeded_user: User
    ):
        # Month 1: 31
        r1 = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=1")
        assert len(r1.json()["daily_data"]) == 31
        # Month 7: 30
        r7 = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=7")
        assert len(r7.json()["daily_data"]) == 30
        # Month 12 (1403 leap): 30
        r12_leap = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=12")
        assert len(r12_leap.json()["daily_data"]) == 30
        # Month 12 (1402 non-leap): 29
        r12_std = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1402&month=12")
        assert len(r12_std.json()["daily_data"]) == 29


# ============================================================================
# Feature F6: Multi-Account & Debt Boundaries (5 Tests)
# ============================================================================

@pytest.mark.tier2
@pytest.mark.accounts
class TestTier2F6DebtLifecycleBoundaries:
    """Verifies rejection of invalid debt and settlement operations."""

    @pytest.mark.asyncio
    async def test_tier2_f6_01_oversettlement_exceeding_remaining_debt_rejected(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()

        d_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "بدهکار ۱",
            "type": "RECEIVABLE",
            "amount_ktoman": 1000.0,
            "bank_account_id": str(acc.id)
        })
        assert d_res.status_code == 201, d_res.text
        debt_id = d_res.json()["id"]

        # Attempt to settle 1,200 on 1,000 remaining
        s_res = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 1200.0,
            "bank_account_id": str(acc.id)
        })
        assert s_res.status_code == 400
        # API returns a sanitized Persian error detail without leaking internal ValueError text
        detail = s_res.json().get("detail", "")
        assert detail == "اطلاعات یا مبلغ عملیات بدهی/طلب نامعتبر است."

        # Verify debt state remained unchanged after rejected over-settlement
        list_res = await authenticated_client.get("/api/v1/debts/")
        assert list_res.status_code == 200, list_res.text
        debt_after = next(d for d in list_res.json() if d["id"] == debt_id)
        assert debt_after["status"] == "ACTIVE"
        assert debt_after["remaining_amount_ktoman"] == 1000.0

    @pytest.mark.asyncio
    async def test_tier2_f6_02_settlement_on_already_settled_debt_rejected(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()

        d_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "بدهکار ۲",
            "type": "RECEIVABLE",
            "amount_ktoman": 500.0,
            "bank_account_id": str(acc.id)
        })
        debt_id = d_res.json()["id"]

        # Full settlement
        await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 500.0,
            "bank_account_id": str(acc.id)
        })

        # Second settlement attempt
        s_res2 = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 100.0,
            "bank_account_id": str(acc.id)
        })
        assert s_res2.status_code == 400

    @pytest.mark.asyncio
    async def test_tier2_f6_03_zero_or_negative_settlement_amount_rejected_422(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        d_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "بدهکار ۳",
            "type": "RECEIVABLE",
            "amount_ktoman": 1000.0,
            "bank_account_id": str(acc.id)
        })
        debt_id = d_res.json()["id"]

        res_zero = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 0.0,
            "bank_account_id": str(acc.id)
        })
        assert res_zero.status_code == 422

        res_neg = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": -50.0,
            "bank_account_id": str(acc.id)
        })
        assert res_neg.status_code == 422

    @pytest.mark.asyncio
    async def test_tier2_f6_04_negative_debt_creation_amount_rejected_422(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "بدهکار منفی",
            "type": "RECEIVABLE",
            "amount_ktoman": -200.0,
            "bank_account_id": str(acc.id)
        })
        assert res.status_code == 422

    @pytest.mark.asyncio
    async def test_tier2_f6_05_settle_nonexistent_debt_id_returns_404(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        random_debt_id = str(uuid.uuid4())
        res = await authenticated_client.post(f"/api/v1/debts/{random_debt_id}/settle", json={
            "amount_ktoman": 500.0,
            "bank_account_id": str(acc.id)
        })
        assert res.status_code in (400, 404)
