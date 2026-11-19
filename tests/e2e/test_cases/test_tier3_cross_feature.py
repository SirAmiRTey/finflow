"""
Tier 3: Cross-Feature Combinations E2E Test Suite (13 Tests).
Validates pairwise and multi-feature combinatorial interactions across FinFlow core:
- SMS Parsing -> Quick Entry -> Double-Entry Ledger (F1 + F2 + F3)
- Quick Expense -> Jalali Budget Burn Runway (F2 + F4)
- Quick Expense -> Jalali Spending Heatmap (F2 + F5)
- Quick Expense -> Cumulative Burn Actual Curve (F2 + F5)
- Quick Expense Spikes -> Top Outliers Anomaly Card (F2 + F5)
- Quick Expense -> Category Donut Recomputation (F2 + F5)
- Internal Card Transfer -> Multi-Account & Net Worth Invariant (F2 + F3 + F6)
- Talab (Loan Receivable) Creation -> Ledger & Balance Sheet (F3 + F6)
- Qarz (Loan Payable) Creation -> Ledger & Balance Sheet (F3 + F6)
- Debt Settlement -> Card Balance & Liability Settlement (F3 + F6)
- Bank SMS Parse & Create -> Account Match & Auto-Post Ledger (F1 + F3 + F6)
- Cross-Month Jalali Transactions -> Month Boundary Isolation (F3 + F4 + F5)
- Quick Income -> Card Balance & Sankey Flow DAG (F2 + F5 + F6)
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
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman


@pytest.mark.tier3
class TestTier3CrossFeatureCombinations:
    """Verifies critical cross-feature integration flows."""

    @pytest.mark.asyncio
    async def test_pair_01_sms_parse_into_quick_entry_creates_balanced_ledger(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        raw_sms = "بانک ملت\nبرداشت: ۱,۲۵۰,۰۰۰ ریال\nاز: ۶۱۰۴۳۳******۱۲۳۴\nمانده: ۴۵,۲۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۵-۱۴:۳۲"

        # 1. Parse SMS
        parse_res = await authenticated_client.post("/api/v1/sms/parse", json={"raw_sms": raw_sms})
        assert parse_res.status_code == 200
        parsed = parse_res.json()

        # 2. Feed parsed data into Quick Entry
        entry_payload = {
            "amount_ktoman": parsed["amount_ktoman"],
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "description": "ثبت بر مبنای پیامک ملت",
            "date": parsed["jalali_date"],
            "raw_sms": raw_sms
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=entry_payload)
        assert res.status_code == 201, res.text
        data = res.json()

        # 3. Verify ledger balance
        debits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "DEBIT")
        credits = sum(e["amount_irr"] for e in data["entries"] if e["entry_type"] == "CREDIT")
        assert debits == credits == parsed["amount_irr"] == 1250000

    @pytest.mark.asyncio
    async def test_pair_02_quick_expense_increases_runway_burn_velocity(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # Set budget 5,000 k-Toman
        await authenticated_client.post("/api/v1/budgets/", json={
            "category_id": str(cat.id),
            "jalali_year": 1403,
            "jalali_month": 8,
            "amount_ktoman": 5000.0
        })

        runway_before = (await authenticated_client.get("/api/v1/budgets/runway?year=1403&month=8")).json()

        # Log 2,000 k-Toman quick expense
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 2000.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید عمده",
            "date": "1403/08/10"
        })

        runway_after = (await authenticated_client.get("/api/v1/budgets/runway?year=1403&month=8")).json()
        assert runway_after["spent_ktoman"] == runway_before["spent_ktoman"] + 2000.0
        assert runway_after["remaining_budget_ktoman"] == runway_before["remaining_budget_ktoman"] - 2000.0
        assert runway_after["burn_velocity_ktoman_per_day"] >= runway_before["burn_velocity_ktoman_per_day"]

    @pytest.mark.asyncio
    async def test_pair_03_quick_expense_updates_heatmap_daily_bucket(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "dining"))).scalars().first()

        # Post on day 15
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 450.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "شام روز ۱۵",
            "date": "1403/08/15"
        })

        res = await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=8")
        assert res.status_code == 200
        day15 = next(d for d in res.json()["daily_data"] if d["day"] == 15)
        assert day15["amount_irr"] >= 4500000
        assert day15["count"] >= 1

    @pytest.mark.asyncio
    async def test_pair_04_quick_expense_updates_cumulative_burn_actual_curve(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "transport"))).scalars().first()

        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 300.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "بنزین ماهانه",
            "date": "1403/08/05"
        })

        res = await authenticated_client.get("/api/v1/analytics/cumulative-burn?year=1403&month=8")
        assert res.status_code == 200
        data = res.json()
        assert data["actual_spend"][4] >= 300.0  # Day 5 (index 4)

    @pytest.mark.asyncio
    async def test_pair_05_quick_spike_detected_in_top_outliers_anomaly_card(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # 10 small expenses (50 k-Toman each)
        for i in range(1, 11):
            await authenticated_client.post("/api/v1/transactions/quick-entry", json={
                "amount_ktoman": 50.0,
                "type": "EXPENSE",
                "account_id": str(acc.id),
                "category_id": str(cat.id),
                "description": f"خرید جزئی {i}",
                "date": f"1403/08/{i:02d}"
            })

        # 1 huge spike (2,500 k-Toman)
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 2500.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید تلویزیون",
            "date": "1403/08/15"
        })

        res = await authenticated_client.get("/api/v1/analytics/outliers?year=1403&month=8")
        assert res.status_code == 200
        outliers = res.json()
        assert len(outliers) >= 1
        spike = next(o for o in outliers if o["amount_ktoman"] == 2500.0)
        assert spike["anomaly_multiplier"] >= 2.5

    @pytest.mark.asyncio
    async def test_pair_06_quick_expense_recomputes_category_donut_percentage(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET"))).scalars().first()
        cat_dining = (await db_session.execute(select(Category).where(Category.slug == "dining"))).scalars().first()
        cat_groceries = (await db_session.execute(select(Category).where(Category.slug == "groceries"))).scalars().first()

        # 500 k-Toman dining + 1500 k-Toman groceries = 2000 k-Toman total
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 500.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat_dining.id),
            "description": "رستوران",
            "date": "1403/08/10"
        })
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 1500.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat_groceries.id),
            "description": "سوپرمارکت",
            "date": "1403/08/10"
        })

        res = await authenticated_client.get("/api/v1/analytics/category-donut?year=1403&month=8")
        assert res.status_code == 200
        data = res.json()
        assert data["total_ktoman"] == 2000.0
        dining_slice = next(s for s in data["series"] if s["name"] == cat_dining.name)
        groceries_slice = next(s for s in data["series"] if s["name"] == cat_groceries.name)
        assert dining_slice["percentage"] == 25.0
        assert groceries_slice["percentage"] == 75.0

    @pytest.mark.asyncio
    async def test_pair_07_card_to_card_transfer_updates_both_balances_networth_invariant(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        accounts = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().all()
        card_from, card_to = accounts[0], accounts[1]

        bal_from_initial = card_from.balance_cached
        bal_to_initial = card_to.balance_cached

        sheet_before = (await authenticated_client.get("/api/v1/ledger/balance-sheet")).json()

        # Transfer 3,000 k-Toman (30M IRR)
        payload = {
            "amount_ktoman": 3000.0,
            "type": "TRANSFER",
            "account_id": str(card_from.id),
            "to_account_id": str(card_to.id),
            "description": "انتقال کارت به کارت",
            "date": "1403/08/20"
        }
        res = await authenticated_client.post("/api/v1/transactions/quick-entry", json=payload)
        assert res.status_code == 201, res.text

        await db_session.refresh(card_from)
        await db_session.refresh(card_to)
        assert card_from.balance_cached == bal_from_initial - 30000000
        assert card_to.balance_cached == bal_to_initial + 30000000

        # Balance sheet invariant: liquid net worth unchanged
        sheet_after = (await authenticated_client.get("/api/v1/ledger/balance-sheet")).json()
        assert sheet_after["liquid_net_worth_irr"] == sheet_before["liquid_net_worth_irr"]
        assert sheet_after["is_balanced"] is True

    @pytest.mark.asyncio
    async def test_pair_08_talab_creation_credits_card_and_debits_loan_asset(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        card = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        bal_initial = card.balance_cached

        # Create Talab (Loan Receivable) of 5,000 k-Toman
        payload = {
            "contact_name": "بهرام راد",
            "type": "RECEIVABLE",
            "amount_ktoman": 5000.0,
            "bank_account_id": str(card.id)
        }
        res = await authenticated_client.post("/api/v1/debts/", json=payload)
        assert res.status_code == 201

        await db_session.refresh(card)
        assert card.balance_cached == bal_initial - 50000000

        sheet = (await authenticated_client.get("/api/v1/ledger/balance-sheet")).json()
        assert sheet["is_balanced"] is True

    @pytest.mark.asyncio
    async def test_pair_09_qarz_creation_debits_card_and_credits_loan_liability(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        card = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        bal_initial = card.balance_cached

        # Create Qarz (Loan Payable) of 8,000 k-Toman
        payload = {
            "contact_name": "فرزاد نادری",
            "type": "PAYABLE",
            "amount_ktoman": 8000.0,
            "bank_account_id": str(card.id)
        }
        res = await authenticated_client.post("/api/v1/debts/", json=payload)
        assert res.status_code == 201

        await db_session.refresh(card)
        assert card.balance_cached == bal_initial + 80000000

        sheet = (await authenticated_client.get("/api/v1/ledger/balance-sheet")).json()
        assert sheet["is_balanced"] is True
        assert sheet["liabilities_total_irr"] >= 80000000

    @pytest.mark.asyncio
    async def test_pair_10_debt_settlement_updates_card_and_settlement_ledger_balances(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        card = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()

        # Create Qarz of 6,000 k-Toman
        d_res = await authenticated_client.post("/api/v1/debts/", json={
            "contact_name": "سارا کمالی",
            "type": "PAYABLE",
            "amount_ktoman": 6000.0,
            "bank_account_id": str(card.id)
        })
        debt_id = d_res.json()["id"]

        await db_session.refresh(card)
        bal_before_settle = card.balance_cached

        # Settle 3,000 k-Toman
        s_res = await authenticated_client.post(f"/api/v1/debts/{debt_id}/settle", json={
            "amount_ktoman": 3000.0,
            "bank_account_id": str(card.id)
        })
        assert s_res.status_code in (200, 201)

        await db_session.refresh(card)
        assert card.balance_cached == bal_before_settle - 30000000

        debts = (await authenticated_client.get("/api/v1/debts/")).json()
        target = next(d for d in debts if d["id"] == debt_id)
        assert target["remaining_amount_ktoman"] == 3000.0
        assert target["status"] == "ACTIVE"

    @pytest.mark.asyncio
    async def test_pair_11_multibank_sms_parse_and_create_matches_card_last4_and_posts_ledger(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        # Create dedicated card ending in 4321
        acc_res = await authenticated_client.post("/api/v1/accounts/", json={
            "name": "کارت خرید ۴۳۲۱",
            "account_type": "ASSET",
            "subtype": "BANK",
            "bank_name": "MELLAT",
            "card_number_masked": "610433******4321",
            "card_last_4": "4321",
            "initial_balance_ktoman": 2000.0
        })
        card_id = acc_res.json()["id"]

        sms_payload = {
            "raw_sms": "بانک ملت\nبرداشت: ۵۰۰,۰۰۰ ریال\nاز: ۶۱۰۴۳۳******۴۳۲۱\nمانده: ۱۹,۵۰۰,۰۰۰ ریال\n۱۴۰۳/۰۸/۲۵-۱۶:۰۰"
        }
        create_res = await authenticated_client.post("/api/v1/sms/parse-and-create", json=sms_payload)
        assert create_res.status_code == 201, create_res.text
        data = create_res.json()
        assert data["amount_irr"] == 500000

        # Verify entry posted against card 4321
        entries = data["entries"]
        assert any(e["account_id"] == card_id and e["entry_type"] == "CREDIT" for e in entries)

    @pytest.mark.asyncio
    async def test_pair_12_cross_month_jalali_transactions_isolated_by_month_boundaries(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        acc = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat = (await db_session.execute(
            select(Category).where(Category.slug == "groceries")
        )).scalars().first()

        # Month 6 (Shahrivar 31)
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید پایان شهریور",
            "date": "1403/06/31"
        })

        # Month 7 (Mehr 1)
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 200.0,
            "type": "EXPENSE",
            "account_id": str(acc.id),
            "category_id": str(cat.id),
            "description": "خرید اول مهر",
            "date": "1403/07/01"
        })

        # Verify month 6 heatmap has only month 6 spend
        h6 = (await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=6")).json()
        total_m6 = sum(d["amount_irr"] for d in h6["daily_data"])
        assert total_m6 == 1000000

        # Verify month 7 heatmap has only month 7 spend
        h7 = (await authenticated_client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=7")).json()
        total_m7 = sum(d["amount_irr"] for d in h7["daily_data"])
        assert total_m7 == 2000000

    @pytest.mark.asyncio
    async def test_pair_13_quick_income_updates_card_and_sankey_tier1_node(
        self, authenticated_client: AsyncClient, seeded_user: User, db_session: AsyncSession
    ):
        card = (await db_session.execute(
            select(Account).where(Account.user_id == seeded_user.id, Account.account_type == "ASSET")
        )).scalars().first()
        cat_salary = (await db_session.execute(
            select(Category).where(Category.slug == "salary")
        )).scalars().first()

        # Income 10,000 k-Toman
        await authenticated_client.post("/api/v1/transactions/quick-entry", json={
            "amount_ktoman": 10000.0,
            "type": "INCOME",
            "account_id": str(card.id),
            "category_id": str(cat_salary.id),
            "description": "واریز دستمزد ماهانه",
            "date": "1403/08/01"
        })

        res = await authenticated_client.get("/api/v1/analytics/sankey?year=1403&month=8")
        assert res.status_code == 200
        sankey = res.json()
        assert len(sankey["nodes"]) > 0
        assert len(sankey["links"]) > 0
        income_link = next(l for l in sankey["links"] if l["target"] == card.name)
        assert income_link["value"] >= 10000.0
