from datetime import datetime, timezone
from decimal import Decimal
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.database import get_db
from backend.app.core.security import create_access_token
from backend.app.main import app
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.user import User
from backend.app.services import jalali as jalali_service
from backend.app.services.analytics_service import AnalyticsService
from backend.app.services.currency import ktoman_to_rials
from backend.app.services.jalali import jalali_to_gregorian
from backend.app.services.ledger_engine import LedgerEngine


class _DecimalSumResultProxy:
    """Wraps a SQLAlchemy Result so integer aggregate values mimic PostgreSQL Decimal."""

    def __init__(self, inner):
        self._inner = inner

    @staticmethod
    def _coerce(val):
        if isinstance(val, int) and not isinstance(val, bool):
            return Decimal(val)
        return val

    def scalar(self):
        return self._coerce(self._inner.scalar())

    def scalar_one(self):
        return self._inner.scalar_one()

    def scalar_one_or_none(self):
        return self._inner.scalar_one_or_none()

    def scalars(self):
        return self._inner.scalars()

    def all(self):
        rows = self._inner.all()
        coerced_rows = []
        for row in rows:
            coerced_rows.append(tuple(self._coerce(col) for col in row))
        return coerced_rows


class _PostgresDecimalSessionProxy:
    """Proxies AsyncSession and converts SUM(...) aggregate outputs to Decimal."""

    def __init__(self, session: AsyncSession):
        self._session = session

    async def execute(self, statement, *args, **kwargs):
        res = await self._session.execute(statement, *args, **kwargs)
        sql_text = str(statement).upper()
        if "SUM(" in sql_text:
            return _DecimalSumResultProxy(res)
        return res

    def __getattr__(self, item):
        return getattr(self._session, item)


@pytest.mark.asyncio
async def test_budget_runway_api_with_postgres_decimal_zero_and_nonzero_spent(
    db_session: AsyncSession,
    test_user: User,
):
    """
    Regression test for PostgreSQL SUM(BigInteger) -> Decimal TypeError:
    GET /api/v1/budgets/runway must return HTTP 200 both when budget>0 & spent==0
    and when budget>0 & spent>0, even when SUM() returns decimal.Decimal.
    """
    c_res = await db_session.execute(
        select(Category).where(Category.user_id == test_user.id, Category.slug == "groceries")
    )
    cat = c_res.scalars().first()
    assert cat is not None

    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank = b_res.scalars().first()
    assert bank is not None

    proxy_session = _PostgresDecimalSessionProxy(db_session)

    async def override_get_db():
        yield proxy_session

    app.dependency_overrides[get_db] = override_get_db
    token = create_access_token(subject=str(test_user.id))

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
            headers={"Authorization": f"Bearer {token}"},
        ) as ac:
            # 1. Create 1000 k-Toman budget for 1405/09 with zero spend
            post_res = await ac.post(
                "/api/v1/budgets/",
                json={
                    "category_id": str(cat.id),
                    "jalali_year": 1405,
                    "jalali_month": 9,
                    "amount_ktoman": 1000,
                },
            )
            assert post_res.status_code == 201

            runway_zero_res = await ac.get("/api/v1/budgets/runway?year=1405&month=9")
            assert runway_zero_res.status_code == 200
            data_zero = runway_zero_res.json()
            assert data_zero["total_budget_irr"] == 10_000_000
            assert data_zero["total_budget_ktoman"] == 1000.0
            assert data_zero["spent_irr"] == 0
            assert data_zero["burn_velocity_index"] == 0.0
            assert data_zero["status"] == "FRUGAL"

            # 2. Add an expense on 1405/09/10 and re-verify with non-zero Decimal spent
            await LedgerEngine.create_quick_expense(
                session=db_session,
                user_id=test_user.id,
                amount_irr=ktoman_to_rials(250.0),
                bank_account_id=bank.id,
                category=cat,
                description="خرید تستی",
                tx_date=jalali_to_gregorian(1405, 9, 10),
            )
            await db_session.commit()

            runway_nonzero_res = await ac.get("/api/v1/budgets/runway?year=1405&month=9")
            assert runway_nonzero_res.status_code == 200
            data_nonzero = runway_nonzero_res.json()
            assert data_nonzero["total_budget_irr"] == 10_000_000
            assert data_nonzero["spent_irr"] == 2_500_000
            assert data_nonzero["spent_ktoman"] == 250.0
            assert data_nonzero["remaining_budget_irr"] == 7_500_000
            assert isinstance(data_nonzero["burn_velocity_index"], float)

            # 3. Also verify ledger verify, balance sheet, and analytics under Decimal SUM()
            verify_res = await ac.post("/api/v1/ledger/verify")
            assert verify_res.status_code == 200
            assert verify_res.json()["is_valid"] is True

            bs_res = await ac.get("/api/v1/ledger/balance-sheet")
            assert bs_res.status_code == 200
            assert bs_res.json()["is_balanced"] is True
    finally:
        app.dependency_overrides.clear()

    # Direct service checks with Decimal proxy (including Sankey income+expense & monthly overview)
    sal_res = await db_session.execute(
        select(Category).where(Category.user_id == test_user.id, Category.slug == "salary")
    )
    sal_cat = sal_res.scalars().first()
    assert sal_cat is not None
    await LedgerEngine.create_quick_income(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(600.0),
        bank_account_id=bank.id,
        category=sal_cat,
        description="واریز حقوق تستی",
        tx_date=jalali_to_gregorian(1405, 9, 5),
    )
    await db_session.commit()

    burn = await AnalyticsService.get_cumulative_burn(proxy_session, test_user.id, 1405, 9)
    assert burn["budget_cap_ktoman"] == 1000.0
    donut = await AnalyticsService.get_category_donut(proxy_session, test_user.id, 1405, 9)
    assert donut["total_irr"] == 2_500_000
    assert isinstance(donut["total_irr"], int)
    heatmap = await AnalyticsService.get_jalali_heatmap(proxy_session, test_user.id, 1405, 9)
    assert heatmap["daily_data"][9]["amount_irr"] == 2_500_000
    assert isinstance(heatmap["daily_data"][9]["amount_irr"], int)
    sankey = await AnalyticsService.get_sankey_flow(proxy_session, test_user.id, 1405, 9)
    assert any(link["value"] == 600.0 for link in sankey["links"])
    assert any(link["value"] == 250.0 for link in sankey["links"])
    overview = await AnalyticsService.get_monthly_overview(proxy_session, test_user.id, 1405, 9)
    assert overview["income_irr"] == 6_000_000
    assert overview["expense_irr"] == 2_500_000
    assert isinstance(overview["income_irr"], int)
    assert isinstance(overview["expense_irr"], int)

    # 4. Edge statuses under Decimal SUM(): NO_BUDGET (with spend>0), EXHAUSTED, past & future months
    from backend.app.services.budget_engine import BudgetEngine

    no_budget_past = await BudgetEngine.get_monthly_runway(proxy_session, test_user.id, 1405, 8)
    assert no_budget_past["status"] == "NO_BUDGET"
    assert no_budget_past["day_of_month"] == 30

    from backend.app.services.jalali import current_jalali

    cur_y, cur_m, _, _ = current_jalali()
    fut_y, fut_m = (cur_y + 1, 1) if cur_m == 12 else (cur_y, cur_m + 1)
    future_runway = await BudgetEngine.get_monthly_runway(proxy_session, test_user.id, fut_y, fut_m)
    assert future_runway["status"] == "NO_BUDGET"
    assert future_runway["day_of_month"] == 1

    # Add spend on 1405/08 with no budget -> NO_BUDGET with spent_irr > 0
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(150.0),
        bank_account_id=bank.id,
        category=cat,
        description="هزینه بدون بودجه",
        tx_date=jalali_to_gregorian(1405, 8, 5),
    )
    await db_session.commit()
    no_budget_spent = await BudgetEngine.get_monthly_runway(proxy_session, test_user.id, 1405, 8)
    assert no_budget_spent["status"] == "NO_BUDGET"
    assert no_budget_spent["spent_irr"] == 1_500_000
    assert no_budget_spent["burn_velocity_index"] == 2.0

    # Exceed 1405/09 budget (1000 k-Toman) -> EXHAUSTED
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(900.0),
        bank_account_id=bank.id,
        category=cat,
        description="عبور از سقف بودجه",
        tx_date=jalali_to_gregorian(1405, 9, 12),
    )
    await db_session.commit()
    exhausted = await BudgetEngine.get_monthly_runway(
        proxy_session, test_user.id, 1405, 9, as_of_day=15
    )
    assert exhausted["status"] == "EXHAUSTED"
    assert exhausted["spent_irr"] == 11_500_000
    assert exhausted["remaining_budget_irr"] == -1_500_000
    assert exhausted["days_to_exhaustion"] is not None


@pytest.mark.asyncio
async def test_budget_runway_uses_asia_tehran_date_across_utc_midnight(
    client: AsyncClient,
    db_session: AsyncSession,
    test_user: User,
    monkeypatch,
):
    """
    When container UTC clock is 2026-12-17 23:05 UTC (1405/09/26),
    Asia/Tehran is already 2026-12-18 02:35 +03:30 (1405/09/27).
    Expenses dated 1405/09/27 must be included in runway and cumulative burn for 1405/09.
    """
    class _FixedDateTime:
        @classmethod
        def now(cls, tz=None):
            utc_dt = datetime(2026, 12, 17, 23, 5, 0, tzinfo=timezone.utc)
            return utc_dt.astimezone(tz) if tz else utc_dt

    monkeypatch.setattr(jalali_service, "datetime", _FixedDateTime)

    assert jalali_service.current_jalali() == (1405, 9, 27, "1405/09/27")

    c_res = await db_session.execute(
        select(Category).where(Category.user_id == test_user.id, Category.slug == "groceries")
    )
    cat = c_res.scalars().first()
    b_res = await db_session.execute(
        select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
    )
    bank = b_res.scalars().first()

    post_res = await client.post(
        "/api/v1/budgets/",
        json={
            "category_id": str(cat.id),
            "jalali_year": 1405,
            "jalali_month": 9,
            "amount_ktoman": 1000,
        },
    )
    assert post_res.status_code == 201

    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(100.0),
        bank_account_id=bank.id,
        category=cat,
        description="هزینه روز ۲۷ آذر",
        tx_date=jalali_to_gregorian(1405, 9, 27),
    )
    await db_session.commit()

    runway_res = await client.get("/api/v1/budgets/runway?year=1405&month=9")
    assert runway_res.status_code == 200
    body = runway_res.json()
    assert body["day_of_month"] == 27
    assert body["spent_ktoman"] == 100.0

    burn_res = await client.get("/api/v1/analytics/cumulative-burn?year=1405&month=9")
    assert burn_res.status_code == 200
    burn_body = burn_res.json()
    assert burn_body["actual_spend"][26] == 100.0
    assert burn_body["actual_spend"][27] is None


@pytest.mark.asyncio
async def test_invalid_jalali_month_returns_400_instead_of_500(client: AsyncClient):
    for path in [
        "/api/v1/budgets/runway?year=1405&month=13",
        "/api/v1/budgets/runway?year=1405&month=0",
        "/api/v1/budgets/?year=1405&month=13",
        "/api/v1/analytics/sankey?year=1405&month=13",
        "/api/v1/analytics/sankey?year=1405&month=0",
    ]:
        res = await client.get(path)
        assert res.status_code == 400, f"{path} returned {res.status_code}: {res.text}"
