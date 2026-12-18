from datetime import datetime, timedelta, timezone
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.account import Account
from backend.app.models.budget import Budget
from backend.app.models.category import Category
from backend.app.models.user import User
from backend.app.services import jalali as jalali_service
from backend.app.services.currency import ktoman_to_rials
from backend.app.services.jalali import gregorian_to_jalali, jalali_to_gregorian
from backend.app.services.ledger_engine import LedgerEngine


@pytest.mark.asyncio
async def test_multi_range_analytics_and_transactions(
    client: AsyncClient,
    db_session: AsyncSession,
    test_user: User,
    monkeypatch,
):
    """
    Pin Tehran clock to 2026-11-24 02:00 +03:30 (2026-11-23 22:30 UTC) -> Jalali 1405/09/03.
    This guarantees:
    - 7d window (1405/08/27 .. 1405/09/03) crosses the Aban -> Azar Jalali month boundary.
    - 30d window spans back into early Aban 1405.
    - 1y window includes transactions from ~200 days ago (Ordibehesht 1405).
    - all window includes transactions from >2 years ago (1402/05/15).
    """
    class _FixedDateTime:
        @classmethod
        def now(cls, tz=None):
            utc_dt = datetime(2026, 11, 23, 22, 30, 0, tzinfo=timezone.utc)
            return utc_dt.astimezone(tz) if tz else utc_dt

    monkeypatch.setattr(jalali_service, "datetime", _FixedDateTime)
    today = jalali_service.tehran_today()
    cur_y, cur_m, cur_d, cur_jstr = jalali_service.current_jalali()
    assert (cur_y, cur_m, cur_d, cur_jstr) == (1405, 9, 3, "1405/09/03")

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

    # Budget on groceries for 1405/09
    db_session.add(
        Budget(
            user_id=test_user.id,
            category_id=cat_groceries.id,
            jalali_year=1405,
            jalali_month=9,
            amount=ktoman_to_rials(1000.0),
        )
    )

    d_today = today                              # 1405/09/03 (in month, 7d, 30d, 1y, all)
    d_5d_ago = today - timedelta(days=5)         # 1405/08/28 (in 7d, 30d, 1y, all; NOT 1405/09)
    d_20d_ago = today - timedelta(days=20)       # 1405/08/13 (in 30d, 1y, all; NOT 7d)
    d_200d_ago = today - timedelta(days=200)     # 1405/02/17 (in 1y, all; NOT 30d)
    d_old = jalali_to_gregorian(1402, 5, 15)     # 1402/05/15 (only in all)

    # Today (1405/09/03): Income 5000 + Groceries 100 + Transfer 500 + VOIDED 8888
    await LedgerEngine.create_quick_income(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(5000.0),
        bank_account_id=bank1.id,
        category=cat_salary,
        description="حقوق آذر",
        tx_date=d_today,
    )
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(100.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="خرید روزانه",
        tx_date=d_today,
    )
    await LedgerEngine.create_transfer(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(500.0),
        from_account_id=bank1.id,
        to_account_id=bank2.id,
        description="انتقال داخلی",
        tx_date=d_today,
    )
    voided = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(8888.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="هزینه باطل‌شده",
        tx_date=d_today,
    )
    voided.status = "VOIDED"

    # 5 days ago (1405/08/28): Dining 250
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(250.0),
        bank_account_id=bank1.id,
        category=cat_dining,
        description="رستوران ۵ روز پیش",
        tx_date=d_5d_ago,
    )

    # 20 days ago (1405/08/13): Groceries 400
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(400.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="خرید ۲۰ روز پیش",
        tx_date=d_20d_ago,
    )

    # 200 days ago (1405/02/17): Dining 3000 (outlier in 1y/all) + Income 1000
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(3000.0),
        bank_account_id=bank1.id,
        category=cat_dining,
        description="سفر بهاری",
        tx_date=d_200d_ago,
    )
    await LedgerEngine.create_quick_income(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(1000.0),
        bank_account_id=bank1.id,
        category=cat_salary,
        description="پاداش بهار",
        tx_date=d_200d_ago,
    )

    # >2 years ago (1402/05/15): Groceries 1200
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(1200.0),
        bank_account_id=bank1.id,
        category=cat_groceries,
        description="خرید قدیمی ۱۴۰۲",
        tx_date=d_old,
    )

    await db_session.commit()

    # 1. Overview across all 5 ranges
    expected_overview = {
        "month": (5000.0, 100.0, 3, "آذر 1405"),
        "7d": (5000.0, 350.0, 4, "۷ روز گذشته"),
        "30d": (5000.0, 750.0, 5, "۳۰ روز گذشته"),
        "1y": (6000.0, 3750.0, 7, "۱ سال گذشته"),
        "all": (6000.0, 4950.0, 8, "کل دوره"),
    }
    for rng, (exp_inc, exp_spend, exp_cnt, exp_label) in expected_overview.items():
        res = await client.get(f"/api/v1/analytics/overview?range={rng}")
        assert res.status_code == 200, (rng, res.text)
        body = res.json()
        assert body["range"] == rng
        assert body["jalali_year"] == 1405
        assert body["jalali_month"] == 9
        assert body["period_label"] == exp_label
        assert body["income_ktoman"] == exp_inc
        assert body["expense_ktoman"] == exp_spend
        assert body["net_savings_ktoman"] == exp_inc - exp_spend
        assert body["transaction_count"] == exp_cnt

    # 2. Category Donut across ranges
    expected_donut_totals = {
        "month": 100.0,
        "7d": 350.0,
        "30d": 750.0,
        "1y": 3750.0,
        "all": 4950.0,
    }
    for rng, exp_total in expected_donut_totals.items():
        res = await client.get(f"/api/v1/analytics/category-donut?range={rng}")
        assert res.status_code == 200
        assert res.json()["total_ktoman"] == exp_total

    # 3. Sankey across ranges (excludes transfers & VOIDED)
    sankey_7d = (await client.get("/api/v1/analytics/sankey?range=7d")).json()
    link_values_7d = sum(l["value"] for l in sankey_7d["links"])
    # Income (5000) + Expenses in 7d (100 + 250) = 5350
    assert link_values_7d == 5350.0
    assert all("انتقال داخلی" not in l["source"] for l in sankey_7d["links"])

    sankey_all = (await client.get("/api/v1/analytics/sankey?range=all")).json()
    assert sum(l["value"] for l in sankey_all["links"]) == 6000.0 + 4950.0

    # 4. Outliers across ranges (VOIDED never appears)
    outliers_30d = (await client.get("/api/v1/analytics/outliers?range=30d")).json()
    assert all(o["title"] != "هزینه باطل‌شده" for o in outliers_30d)
    assert all(o["title"] != "سفر بهاری" for o in outliers_30d)

    outliers_1y = (await client.get("/api/v1/analytics/outliers?range=1y")).json()
    assert any(o["title"] == "سفر بهاری" for o in outliers_1y)
    assert all(o["title"] != "خرید قدیمی ۱۴۰۲" for o in outliers_1y)

    outliers_all = (await client.get("/api/v1/analytics/outliers?range=all")).json()
    assert any(o["title"] == "خرید قدیمی ۱۴۰۲" for o in outliers_all)

    # 5. Jalali Heatmap shapes & exact multi-month day buckets
    hm_month = (await client.get("/api/v1/analytics/jalali-heatmap?range=month&year=1405&month=9")).json()
    assert hm_month["range"] == "month"
    assert hm_month["bucket_type"] == "day"
    assert hm_month["days_in_month"] == 30
    assert len(hm_month["daily_data"]) == 30
    day3 = hm_month["daily_data"][2]
    assert day3["jalali_year"] == 1405
    assert day3["jalali_month"] == 9
    assert day3["jalali_day"] == 3
    assert day3["jalali_date"] == "1405/09/03"
    assert day3["label"] == "3"
    assert day3["bucket_type"] == "day"
    assert day3["amount_ktoman"] == 100.0

    hm_7d = (await client.get("/api/v1/analytics/jalali-heatmap?range=7d")).json()
    assert hm_7d["range"] == "7d"
    assert hm_7d["bucket_type"] == "day"
    assert hm_7d["period_label"] == "۷ روز گذشته"
    assert len(hm_7d["daily_data"]) == 7
    # First bucket is 1405/08/27, second is 1405/08/28 (with 250 kT), last is 1405/09/03 (with 100 kT)
    jy_5d, jm_5d, jd_5d, jstr_5d = gregorian_to_jalali(d_5d_ago)
    bucket_5d = next(b for b in hm_7d["daily_data"] if b["jalali_date"] == jstr_5d)
    assert bucket_5d["jalali_year"] == jy_5d
    assert bucket_5d["jalali_month"] == jm_5d
    assert bucket_5d["jalali_day"] == jd_5d
    assert bucket_5d["label"] == f"{jm_5d:02d}/{jd_5d:02d}"
    assert bucket_5d["bucket_type"] == "day"
    assert bucket_5d["amount_ktoman"] == 250.0
    assert hm_7d["daily_data"][-1]["jalali_date"] == "1405/09/03"
    assert hm_7d["daily_data"][-1]["amount_ktoman"] == 100.0

    hm_30d = (await client.get("/api/v1/analytics/jalali-heatmap?range=30d")).json()
    assert hm_30d["range"] == "30d"
    assert hm_30d["bucket_type"] == "day"
    assert len(hm_30d["daily_data"]) == 30
    assert sum(b["amount_ktoman"] for b in hm_30d["daily_data"]) == 750.0

    hm_1y = (await client.get("/api/v1/analytics/jalali-heatmap?range=1y")).json()
    assert hm_1y["range"] == "1y"
    assert hm_1y["bucket_type"] == "month"
    assert [(b["jalali_year"], b["jalali_month"]) for b in hm_1y["daily_data"]] == [
        (1405, 2),
        (1405, 8),
        (1405, 9),
    ]
    assert all(b["bucket_type"] == "month" and b["jalali_day"] is None for b in hm_1y["daily_data"])
    assert hm_1y["daily_data"][0]["label"] == "1405/02"
    assert hm_1y["daily_data"][0]["amount_ktoman"] == 3000.0
    assert hm_1y["daily_data"][1]["amount_ktoman"] == 650.0

    hm_all = (await client.get("/api/v1/analytics/jalali-heatmap?range=all")).json()
    assert hm_all["range"] == "all"
    assert hm_all["bucket_type"] == "month"
    assert [(b["jalali_year"], b["jalali_month"]) for b in hm_all["daily_data"]] == [
        (1402, 5),
        (1405, 2),
        (1405, 8),
        (1405, 9),
    ]
    assert hm_all["daily_data"][0]["amount_ktoman"] == 1200.0

    # 6. Cumulative Burn across ranges
    burn_month = (await client.get("/api/v1/analytics/cumulative-burn?range=month&year=1405&month=9")).json()
    assert len(burn_month["days"]) == 30
    assert burn_month["budget_cap_ktoman"] == 1000.0
    assert burn_month["actual_spend"][2] == 100.0
    assert burn_month["actual_spend"][3] is None

    burn_7d = (await client.get("/api/v1/analytics/cumulative-burn?range=7d")).json()
    assert len(burn_7d["days"]) == 7
    assert burn_7d["budget_cap_ktoman"] == 0.0
    assert burn_7d["ideal_spend"] == [0.0] * 7
    assert burn_7d["projected_spend"] == [None] * 7
    assert burn_7d["actual_spend"][-1] == 350.0

    burn_all = (await client.get("/api/v1/analytics/cumulative-burn?range=all")).json()
    assert burn_all["days"] == ["1402/05", "1405/02", "1405/08", "1405/09"]
    assert burn_all["actual_spend"] == [1200.0, 4200.0, 4850.0, 4950.0]
    assert burn_all["budget_cap_ktoman"] == 0.0

    # 7. Category Drill across ranges (budget cap only in month mode)
    drill_month = (
        await client.get(f"/api/v1/analytics/category-drill?category_id={cat_groceries.id}&range=month&year=1405&month=9")
    ).json()
    assert drill_month["range"] == "month"
    assert drill_month["total_ktoman"] == 100.0
    assert drill_month["budget_cap_ktoman"] == 1000.0
    assert drill_month["budget_percentage"] == 10.0

    drill_30d = (
        await client.get(f"/api/v1/analytics/category-drill?category_id={cat_groceries.id}&range=30d")
    ).json()
    assert drill_30d["range"] == "30d"
    assert drill_30d["period_label"] == "۳۰ روز گذشته"
    assert drill_30d["total_ktoman"] == 500.0
    assert drill_30d["transaction_count"] == 2
    assert drill_30d["budget_cap_irr"] is None
    assert drill_30d["budget_cap_ktoman"] is None
    assert drill_30d["budget_percentage"] is None

    drill_all = (
        await client.get(f"/api/v1/analytics/category-drill?category_id={cat_groceries.id}&range=all")
    ).json()
    assert drill_all["total_ktoman"] == 1700.0
    assert drill_all["transaction_count"] == 3

    # 8. Transactions listing backward-compatibility + multi-range
    tx_unfiltered = (await client.get("/api/v1/transactions/")).json()
    assert len(tx_unfiltered) == 8  # all non-voided transactions

    tx_year_only = (await client.get("/api/v1/transactions/?year=1402")).json()
    assert len(tx_year_only) == 1
    assert tx_year_only[0]["description"] == "خرید قدیمی ۱۴۰۲"

    tx_month_explicit = (await client.get("/api/v1/transactions/?year=1405&month=9")).json()
    assert len(tx_month_explicit) == 3

    tx_range_month = (await client.get("/api/v1/transactions/?range=month&year=1405&month=8")).json()
    assert len(tx_range_month) == 2

    tx_range_7d = (await client.get("/api/v1/transactions/?range=7d")).json()
    assert len(tx_range_7d) == 4

    tx_range_30d = (await client.get("/api/v1/transactions/?range=30d")).json()
    assert len(tx_range_30d) == 5

    tx_range_1y = (await client.get("/api/v1/transactions/?range=1y")).json()
    assert len(tx_range_1y) == 7

    tx_range_all = (await client.get("/api/v1/transactions/?range=all")).json()
    assert len(tx_range_all) == 8

    # Validation checks
    bad_range = await client.get("/api/v1/analytics/overview?range=99d")
    assert bad_range.status_code == 422

    bad_month = await client.get("/api/v1/transactions/?range=month&year=1405&month=13")
    assert bad_month.status_code == 400
