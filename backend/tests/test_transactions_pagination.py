from datetime import timedelta
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.security import get_password_hash
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.transaction import Transaction
from backend.app.models.user import User
from backend.app.services.jalali import tehran_today
from backend.app.services.ledger_engine import LedgerEngine
from backend.app.services.seed import seed_user_defaults


@pytest.mark.asyncio
async def test_transactions_pagination_and_total_count_header(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    bank = (
        await db_session.execute(
            select(Account).where(
                Account.user_id == test_user.id,
                Account.account_type == "ASSET",
            )
        )
    ).scalars().first()
    assert bank is not None

    other_bank = Account(
        user_id=test_user.id,
        name="حساب دوم",
        account_type="ASSET",
        subtype="bank",
        balance_cached=50_000_000,
    )
    db_session.add(other_bank)

    cat_cafe = Category(user_id=test_user.id, name="کافه", slug="cafe-pag", type="EXPENSE", icon="coffee")
    cat_food = Category(user_id=test_user.id, name="غذا", slug="food-pag", type="EXPENSE", icon="utensils")
    db_session.add_all([cat_cafe, cat_food])

    other_user = User(
        username="other_pag_user",
        email="other_pag@finflow.ir",
        hashed_password=get_password_hash("otherpass123"),
        full_name="کاربر دیگر",
        currency_preference="k-toman",
    )
    db_session.add(other_user)
    await db_session.flush()
    await seed_user_defaults(db_session, other_user)
    other_user_bank = (
        await db_session.execute(
            select(Account).where(
                Account.user_id == other_user.id,
                Account.account_type == "ASSET",
            )
        )
    ).scalars().first()
    other_user_cat = (
        await db_session.execute(
            select(Category).where(
                Category.user_id == other_user.id,
                Category.type == "EXPENSE",
            )
        )
    ).scalars().first()

    today = tehran_today()

    # 5 visible POSTED transactions for test_user:
    # - 3 recent (within 7d) matching search "کافه" on `bank` & `cat_cafe`
    # - 1 within 30d (20 days ago) on `other_bank` & `cat_food`
    # - 1 older (90 days ago) on `bank` & `cat_food`, with 2 DEBIT/CREDIT entries touching `bank`
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=500_000,
        bank_account_id=bank.id,
        category=cat_cafe,
        description="کافه اول",
        tx_date=today,
    )
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=600_000,
        bank_account_id=bank.id,
        category=cat_cafe,
        description="کافه دوم",
        tx_date=today - timedelta(days=1),
    )
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=700_000,
        bank_account_id=bank.id,
        category=cat_cafe,
        description="کافه سوم",
        tx_date=today - timedelta(days=2),
    )
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=800_000,
        bank_account_id=other_bank.id,
        category=cat_food,
        description="نهار رستوران",
        tx_date=today - timedelta(days=20),
    )
    # Multi-leg entry referencing `bank` twice to ensure join + DISTINCT does not inflate count
    await LedgerEngine.post_transaction(
        session=db_session,
        user_id=test_user.id,
        tx_date=today - timedelta(days=90),
        description="تراکنش چندسندی قدیمی",
        category_id=cat_food.id,
        entries_data=[
            {"account_id": bank.id, "entry_type": "DEBIT", "amount": 100_000},
            {"account_id": bank.id, "entry_type": "CREDIT", "amount": 100_000},
        ],
    )

    # 1 VOIDED transaction for test_user (must be excluded from count & results)
    voided_tx = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=900_000,
        bank_account_id=bank.id,
        category=cat_cafe,
        description="کافه باطل‌شده",
        tx_date=today,
    )
    voided_tx.status = "VOIDED"

    # 1 transaction belonging to another user (must be excluded)
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=other_user.id,
        amount_irr=400_000,
        bank_account_id=other_user_bank.id,
        category=other_user_cat,
        description="کافه کاربر دیگر",
        tx_date=today,
    )

    await db_session.commit()

    # 1. Backward-compatible list JSON + exact X-Total-Count + offset/limit traversal
    page1 = await client.get("/api/v1/transactions/?limit=2&offset=0")
    assert page1.status_code == 200
    assert page1.headers.get("X-Total-Count") == "5"
    data1 = page1.json()
    assert isinstance(data1, list)
    assert len(data1) == 2

    page2 = await client.get("/api/v1/transactions/?limit=2&offset=2")
    assert page2.status_code == 200
    assert page2.headers.get("X-Total-Count") == "5"
    data2 = page2.json()
    assert len(data2) == 2

    page3 = await client.get("/api/v1/transactions/?limit=2&offset=4")
    assert page3.status_code == 200
    assert page3.headers.get("X-Total-Count") == "5"
    data3 = page3.json()
    assert len(data3) == 1

    page_empty = await client.get("/api/v1/transactions/?limit=2&offset=10")
    assert page_empty.status_code == 200
    assert page_empty.headers.get("X-Total-Count") == "5"
    assert page_empty.json() == []

    all_ids = [item["id"] for item in (data1 + data2 + data3)]
    assert len(all_ids) == 5
    assert len(set(all_ids)) == 5

    # 2. Search filter pagination & X-Total-Count
    search_p1 = await client.get("/api/v1/transactions/?search=کافه&limit=2&offset=0")
    assert search_p1.status_code == 200
    assert search_p1.headers.get("X-Total-Count") == "3"
    assert len(search_p1.json()) == 2

    search_p2 = await client.get("/api/v1/transactions/?search=کافه&limit=2&offset=2")
    assert search_p2.status_code == 200
    assert search_p2.headers.get("X-Total-Count") == "3"
    assert len(search_p2.json()) == 1

    # 3. Range filters update X-Total-Count accurately
    range_7d = await client.get("/api/v1/transactions/?range=7d&limit=1&offset=0")
    assert range_7d.status_code == 200
    assert range_7d.headers.get("X-Total-Count") == "3"
    assert len(range_7d.json()) == 1

    range_30d = await client.get("/api/v1/transactions/?range=30d&limit=10&offset=0")
    assert range_30d.status_code == 200
    assert range_30d.headers.get("X-Total-Count") == "4"
    assert len(range_30d.json()) == 4

    # 4. Category filter updates X-Total-Count accurately
    cat_res = await client.get(f"/api/v1/transactions/?category_id={cat_food.id}&limit=1&offset=0")
    assert cat_res.status_code == 200
    assert cat_res.headers.get("X-Total-Count") == "2"
    assert len(cat_res.json()) == 1

    # 5. Account filter with multi-entry join never inflates X-Total-Count
    acc_res = await client.get(f"/api/v1/transactions/?account_id={bank.id}&limit=2&offset=0")
    assert acc_res.status_code == 200
    assert acc_res.headers.get("X-Total-Count") == "4"
    assert len(acc_res.json()) == 2

    acc_res_p2 = await client.get(f"/api/v1/transactions/?account_id={bank.id}&limit=2&offset=2")
    assert acc_res_p2.status_code == 200
    assert acc_res_p2.headers.get("X-Total-Count") == "4"
    assert len(acc_res_p2.json()) == 2

    # 6. CORS exposes X-Total-Count to browser clients
    cors_res = await client.get(
        "/api/v1/transactions/?limit=1",
        headers={"Origin": "http://localhost:5173"},
    )
    assert cors_res.status_code == 200
    expose_headers = cors_res.headers.get("access-control-expose-headers", "")
    exposed_list = [h.strip().lower() for h in expose_headers.split(",") if h.strip()]
    assert "x-total-count" in exposed_list
