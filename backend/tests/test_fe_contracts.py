import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import settings
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.transaction import Transaction
from backend.app.models.user import User
from backend.app.services.jalali import tehran_today
from backend.app.services.ledger_engine import LedgerEngine


@pytest.mark.asyncio
async def test_auth_config_public_endpoint_reflects_setting(
    unauth_client: AsyncClient, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(settings, "ALLOW_PUBLIC_REGISTRATION", True)
    res_enabled = await unauth_client.get("/api/v1/auth/config")
    assert res_enabled.status_code == 200
    assert res_enabled.json() == {"allow_public_registration": True}

    monkeypatch.setattr(settings, "ALLOW_PUBLIC_REGISTRATION", False)
    res_disabled = await unauth_client.get("/api/v1/auth/config")
    assert res_disabled.status_code == 200
    assert res_disabled.json() == {"allow_public_registration": False}


@pytest.mark.asyncio
async def test_transactions_search_matches_description_and_reference_with_escaping(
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

    category = (
        await db_session.execute(
            select(Category).where(
                Category.user_id == test_user.id,
                Category.type == "EXPENSE",
            )
        )
    ).scalars().first()
    assert category is not None

    today = tehran_today()

    tx_desc = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=150_000,
        bank_account_id=bank.id,
        category=category,
        description="Coffee Shop Receipt",
        tx_date=today,
    )
    tx_ref = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=250_000,
        bank_account_id=bank.id,
        category=category,
        description="Monthly Utility Bill",
        tx_date=today,
    )
    tx_ref_obj = (
        await db_session.execute(select(Transaction).where(Transaction.id == tx_ref.id))
    ).scalar_one()
    tx_ref_obj.reference_number = "REF-998877"

    tx_special = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=350_000,
        bank_account_id=bank.id,
        category=category,
        description="Promo 50%_off \\ deal",
        tx_date=today,
    )
    tx_special_obj = (
        await db_session.execute(select(Transaction).where(Transaction.id == tx_special.id))
    ).scalar_one()
    tx_special_obj.reference_number = "TK_100%\\X"

    tx_plain = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=450_000,
        bank_account_id=bank.id,
        category=category,
        description="Promo 500Xoff deal",
        tx_date=today,
    )
    tx_plain_obj = (
        await db_session.execute(select(Transaction).where(Transaction.id == tx_plain.id))
    ).scalar_one()
    tx_plain_obj.reference_number = "TK1100XX"

    await db_session.commit()

    # Case-insensitive match on description
    res_desc = await client.get("/api/v1/transactions/", params={"search": "coffee"})
    assert res_desc.status_code == 200
    assert res_desc.headers["X-Total-Count"] == "1"
    assert [row["id"] for row in res_desc.json()] == [str(tx_desc.id)]

    # Case-insensitive match on reference_number
    res_ref = await client.get("/api/v1/transactions/", params={"search": "ref-9988"})
    assert res_ref.status_code == 200
    assert res_ref.headers["X-Total-Count"] == "1"
    assert [row["id"] for row in res_ref.json()] == [str(tx_ref.id)]

    # Escaped '%' wildcard must only match literal '%'
    res_pct = await client.get("/api/v1/transactions/", params={"search": "50%"})
    assert res_pct.status_code == 200
    assert res_pct.headers["X-Total-Count"] == "1"
    assert [row["id"] for row in res_pct.json()] == [str(tx_special.id)]

    # Escaped '_' wildcard must only match literal '_'
    res_underscore = await client.get("/api/v1/transactions/", params={"search": "TK_100"})
    assert res_underscore.status_code == 200
    assert res_underscore.headers["X-Total-Count"] == "1"
    assert [row["id"] for row in res_underscore.json()] == [str(tx_special.id)]

    # Escaped '\\' literal backslash must only match literal '\\'
    res_backslash = await client.get("/api/v1/transactions/", params={"search": "100%\\X"})
    assert res_backslash.status_code == 200
    assert res_backslash.headers["X-Total-Count"] == "1"
    assert [row["id"] for row in res_backslash.json()] == [str(tx_special.id)]
