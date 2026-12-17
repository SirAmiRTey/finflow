import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.account import Account
from backend.app.models.budget import Budget
from backend.app.models.category import Category
from backend.app.models.user import User
from backend.app.services.currency import ktoman_to_rials
from backend.app.services.jalali import jalali_to_gregorian
from backend.app.services.ledger_engine import LedgerEngine


@pytest.mark.asyncio
async def test_analytics_overview_category_drill_heatmap_day_and_voided_exclusion(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    accounts = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
        )
    ).scalars().all()
    bank1, bank2 = accounts[0], accounts[1]

    cat_groceries = (
        await db_session.execute(
            select(Category).where(Category.user_id == test_user.id, Category.slug == "groceries")
        )
    ).scalar_one()
    cat_dining = (
        await db_session.execute(
            select(Category).where(Category.user_id == test_user.id, Category.slug == "dining")
        )
    ).scalar_one()
    cat_salary = (
        await db_session.execute(
            select(Category).where(Category.user_id == test_user.id, Category.slug == "salary")
        )
    ).scalar_one()

    # Budget of 1,000 k-Toman on groceries for 1403/08
    db_session.add(
        Budget(
            user_id=test_user.id,
            category_id=cat_groceries.id,
            jalali_year=1403,
            jalali_month=8,
            amount=ktoman_to_rials(1000.0),
        )
    )

    d_aban_10 = jalali_to_gregorian(1403, 8, 10)
    d_aban_12 = jalali_to_gregorian(1403, 8, 12)
    d_azar_01 = jalali_to_gregorian(1403, 9, 1)

    # 1. Posted Income on 1403/08/10: 5,000 k-Toman
    await LedgerEngine.create_quick_income(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(5000.0),
        bank_account_id=bank1.id,
        category=cat_salary,
        description="حقوق آبان",
        tx_date=d_aban_10,
    )

    # 2. Posted Groceries Expense on 1403/08/10: 400 k-Toman
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(400.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="خرید میوه و سبزی",
        tx_date=d_aban_10,
    )

    # 3. Posted Dining Expense on 1403/08/12: 200 k-Toman
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(200.0),
        bank_account_id=bank1.id,
        category=cat_dining,
        description="کافه",
        tx_date=d_aban_12,
    )

    # 4. Internal Transfer on 1403/08/10: 1,000 k-Toman (must NOT count in income/expense)
    await LedgerEngine.create_transfer(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(1000.0),
        from_account_id=bank1.id,
        to_account_id=bank2.id,
        description="انتقال بین بانکی",
        tx_date=d_aban_10,
    )

    # 5. VOIDED Expense on 1403/08/10: 9,999 k-Toman (must be excluded everywhere!)
    voided_tx = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(9999.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="تراکنش باطل‌شده",
        tx_date=d_aban_10,
    )
    voided_tx.status = "VOIDED"

    # 6. Expense in another month (1403/09/01): 300 k-Toman
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(300.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="خرید آذر",
        tx_date=d_azar_01,
    )
    await db_session.commit()

    # --- A. /analytics/overview?year=1403&month=8 ---
    ov_res = await client.get("/api/v1/analytics/overview?year=1403&month=8")
    assert ov_res.status_code == 200, ov_res.text
    ov = ov_res.json()
    assert ov["jalali_year"] == 1403
    assert ov["jalali_month"] == 8
    assert "آبان" in ov["period_label"]
    assert ov["income_ktoman"] == 5000.0
    assert ov["income_irr"] == 50_000_000
    assert ov["expense_ktoman"] == 600.0
    assert ov["expense_irr"] == 6_000_000
    assert ov["net_savings_ktoman"] == 4400.0
    assert ov["net_savings_irr"] == 44_000_000
    # 4 non-voided transactions in 1403/08 (income + groceries + dining + transfer)
    assert ov["transaction_count"] == 4

    # --- B. /analytics/category-donut includes category_id & excludes VOIDED ---
    donut_res = await client.get("/api/v1/analytics/category-donut?year=1403&month=8")
    assert donut_res.status_code == 200
    donut = donut_res.json()
    assert donut["total_ktoman"] == 600.0
    groc_slice = next(s for s in donut["series"] if s["name"] == cat_groceries.name)
    assert groc_slice["category_id"] == str(cat_groceries.id)
    assert groc_slice["value"] == 400.0

    # --- C. /analytics/category-drill ---
    drill_res = await client.get(
        f"/api/v1/analytics/category-drill?category_id={cat_groceries.id}&year=1403&month=8"
    )
    assert drill_res.status_code == 200, drill_res.text
    drill = drill_res.json()
    assert drill["category"]["id"] == str(cat_groceries.id)
    assert drill["total_ktoman"] == 400.0
    assert drill["budget_cap_ktoman"] == 1000.0
    assert drill["budget_percentage"] == 40.0
    assert drill["transaction_count"] == 1
    assert drill["transactions"][0]["description"] == "خرید میوه و سبزی"

    # --- D. /analytics/heatmap-day ---
    day_res = await client.get("/api/v1/analytics/heatmap-day?year=1403&month=8&day=10")
    assert day_res.status_code == 200, day_res.text
    day_data = day_res.json()
    assert day_data["jalali_date"] == "1403/08/10"
    assert day_data["income_ktoman"] == 5000.0
    assert day_data["expense_ktoman"] == 400.0
    assert day_data["net_ktoman"] == 4600.0
    # 3 non-voided transactions on 1403/08/10 (income, groceries, transfer)
    assert day_data["transaction_count"] == 3
    assert all(t["description"] != "تراکنش باطل‌شده" for t in day_data["transactions"])

    # Invalid Jalali day (1404 is non-leap, Esfand 30 invalid) -> 400
    bad_day = await client.get("/api/v1/analytics/heatmap-day?year=1404&month=12&day=30")
    assert bad_day.status_code == 400

    # --- E. VOIDED exclusion across other analytics & budget runway ---
    hm = (await client.get("/api/v1/analytics/jalali-heatmap?year=1403&month=8")).json()
    day10 = next(d for d in hm["daily_data"] if d["day"] == 10)
    assert day10["amount_ktoman"] == 400.0

    runway = (await client.get("/api/v1/budgets/runway?year=1403&month=8")).json()
    assert runway["spent_ktoman"] == 600.0

    outliers = (await client.get("/api/v1/analytics/outliers?year=1403&month=8")).json()
    assert all(o["title"] != "تراکنش باطل‌شده" for o in outliers)
