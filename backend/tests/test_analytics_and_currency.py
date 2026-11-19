import pytest
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.services.currency import (
    rials_to_ktoman,
    ktoman_to_rials,
    format_ktoman,
    to_persian_digits,
    to_ascii_digits
)
from backend.app.services.analytics_service import AnalyticsService
from backend.app.services.ledger_engine import LedgerEngine


def test_currency_edge_cases():
    # 1. Zero
    assert rials_to_ktoman(0) == 0.0
    assert ktoman_to_rials(0) == 0
    assert "۰" in format_ktoman(0)

    # 2. Fractional k-Toman (e.g. 3.5 k-Toman = 35,000 IRR)
    assert ktoman_to_rials(3.5) == 35_000
    assert rials_to_ktoman(35_000) == 3.5

    # 3. Large integer (1 Billion Tomans = 10 Billion Rials = 1,000,000 k-Toman)
    one_bil_tomans_irr = 10_000_000_000
    assert rials_to_ktoman(one_bil_tomans_irr) == 1_000_000.0
    assert ktoman_to_rials(1_000_000.0) == one_bil_tomans_irr

    # 4. Persian/ASCII digit transliteration
    assert to_persian_digits("1234567890") == "۱۲۳۴۵۶۷۸۹۰"
    assert to_ascii_digits("۱۲۳۴۵۶۷۸۹۰") == "1234567890"


@pytest.mark.asyncio
async def test_analytics_suite_generation(db_session: AsyncSession, test_user: User):
    """Verifies that all 5 analytics generators function without errors on transaction data."""
    # Accounts & categories
    b_pasargad = (await db_session.execute(select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD"))).scalars().first()
    c_groceries = (await db_session.execute(select(Category).where(Category.user_id == test_user.id, Category.slug == "groceries"))).scalars().first()
    c_dining = (await db_session.execute(select(Category).where(Category.user_id == test_user.id, Category.slug == "dining"))).scalars().first()

    today = date.today()
    from backend.app.services.jalali import gregorian_to_jalali
    cur_y, cur_m, _, _ = gregorian_to_jalali(today)

    # Normal expense
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(100.0),
        bank_account_id=b_pasargad.id,
        category=c_groceries,
        description="خرید سوپرمارکت روزانه",
        tx_date=today
    )

    # Large outlier expense (5,000 k-Toman = 50M IRR)
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(5000.0),
        bank_account_id=b_pasargad.id,
        category=c_dining,
        description="مهمانی شام بزرگ خانوادگی",
        tx_date=today
    )
    await db_session.commit()

    # 1. Sankey
    sankey = await AnalyticsService.get_sankey_flow(db_session, test_user.id, cur_y, cur_m)
    assert "nodes" in sankey
    assert "links" in sankey
    assert len(sankey["nodes"]) > 0

    # 2. Jalali Heatmap
    heatmap = await AnalyticsService.get_jalali_heatmap(db_session, test_user.id, cur_y, cur_m)
    assert heatmap["jalali_year"] == cur_y
    assert len(heatmap["daily_data"]) == heatmap["days_in_month"]

    # 3. Cumulative Burn
    burn = await AnalyticsService.get_cumulative_burn(db_session, test_user.id, cur_y, cur_m)
    assert len(burn["days"]) == heatmap["days_in_month"]
    assert len(burn["actual_spend"]) == heatmap["days_in_month"]

    # 4. Outliers watchdog
    outliers = await AnalyticsService.get_top_outliers(db_session, test_user.id, cur_y, cur_m)
    assert len(outliers) >= 1
    assert outliers[0]["amount_ktoman"] == 5000.0
    assert "مهمانی" in outliers[0]["title"]

    # 5. Category Donut
    donut = await AnalyticsService.get_category_donut(db_session, test_user.id, cur_y, cur_m)
    assert donut["total_ktoman"] == 5100.0
    assert len(donut["series"]) == 2

    # 6. Test that internal transfers do NOT corrupt Sankey with fake income or expense
    b_saman = (await db_session.execute(select(Account).where(Account.user_id == test_user.id, Account.bank_name == "SAMAN"))).scalars().first()
    transfer_amount = ktoman_to_rials(2000.0)
    await LedgerEngine.create_transfer(
        session=db_session,
        user_id=test_user.id,
        amount_irr=transfer_amount,
        from_account_id=b_pasargad.id,
        to_account_id=b_saman.id,
        description="انتقال بین کارت پاسارگاد و سامان",
        tx_date=today
    )
    await db_session.commit()

    sankey_after_transfer = await AnalyticsService.get_sankey_flow(db_session, test_user.id, cur_y, cur_m)
    # Target in links should only be expense categories (groceries, dining), never the transfer target account
    target_names = [l["target"] for l in sankey_after_transfer["links"]]
    assert b_saman.name not in target_names, "Internal transfer destination must not appear as an expense category!"
    # Source in income links should not be the transfer description
    income_sources = [l["source"] for l in sankey_after_transfer["links"] if l["target"] in (b_pasargad.name, b_saman.name)]
    assert "انتقال بین کارت پاسارگاد و سامان" not in income_sources, "Internal transfer must not appear as income source!"
