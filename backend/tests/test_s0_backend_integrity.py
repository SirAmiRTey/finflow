import os
import sqlite3
import subprocess
import sys
import uuid
from datetime import date
from pathlib import Path

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import Settings, settings
from backend.app.models.account import Account
from backend.app.models.budget import Budget
from backend.app.models.category import Category
from backend.app.models.debt import DebtSettlement
from backend.app.models.transaction import Transaction
from backend.app.models.user import User
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman
from backend.app.services.debt_service import DebtService
from backend.app.services.ledger_engine import LedgerEngine


# ---------------------------------------------------------------------------
# 1. BE-16-T1: UUID-sorted account locking & self-transfer rejection
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_ledger_engine_locks_accounts_once_sorted_and_rejects_self_transfer(
    db_session: AsyncSession, test_user: User
):
    accounts = (
        await db_session.execute(
            select(Account)
            .where(Account.user_id == test_user.id, Account.account_type == "ASSET")
            .order_by(Account.id.desc())
        )
    ).scalars().all()
    if len(accounts) < 2:
        extra = Account(
            user_id=test_user.id,
            name="حساب دوم تست",
            account_type="ASSET",
            subtype="BANK",
            bank_name="SAMAN",
            balance_cached=0,
        )
        db_session.add(extra)
        await db_session.commit()
        await db_session.refresh(extra)
        accounts = sorted([accounts[0], extra], key=lambda a: a.id, reverse=True)

    high_acc, low_acc = accounts[0], accounts[1]

    # Self-transfer must raise ValueError immediately
    with pytest.raises(ValueError, match="same"):
        await LedgerEngine.create_transfer(
            session=db_session,
            user_id=test_user.id,
            amount_irr=50_000,
            from_account_id=high_acc.id,
            to_account_id=high_acc.id,
            description="self transfer",
        )

    # Capture SQL statements during post_transaction with intentionally unsorted entries
    executed_sql: list[str] = []
    sync_engine = db_session.get_bind()

    def _capture(conn, cursor, statement, parameters, context, executemany):
        executed_sql.append(statement)

    event.listen(sync_engine, "before_cursor_execute", _capture)
    try:
        await LedgerEngine.post_transaction(
            session=db_session,
            user_id=test_user.id,
            tx_date=date.today(),
            description="sorted lock test",
            entries_data=[
                {"account_id": high_acc.id, "entry_type": "CREDIT", "amount": 100_000},
                {"account_id": low_acc.id, "entry_type": "DEBIT", "amount": 100_000},
            ],
        )
    finally:
        event.remove(sync_engine, "before_cursor_execute", _capture)

    account_selects = [
        sql for sql in executed_sql
        if sql.lstrip().upper().startswith("SELECT") and "FROM ACCOUNTS" in sql.upper()
    ]
    assert len(account_selects) == 1, f"Expected single account lock SELECT, got: {account_selects}"
    assert "ORDER BY ACCOUNTS.ID ASC" in account_selects[0].upper()

    await db_session.commit()
    bs = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert bs["is_balanced"] is True


@pytest.mark.asyncio
async def test_quick_entry_rejects_self_transfer_and_invalid_date(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    bank = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
        )
    ).scalars().first()
    assert bank is not None

    bank_id = str(bank.id)
    res_self = await client.post(
        "/api/v1/transactions/quick-entry",
        json={
            "amount_ktoman": 50.0,
            "type": "TRANSFER",
            "account_id": bank_id,
            "to_account_id": bank_id,
            "description": "انتقال به خود",
        },
    )
    assert res_self.status_code in (400, 422)

    res_bad_date = await client.post(
        "/api/v1/transactions/quick-entry",
        json={
            "amount_ktoman": 50.0,
            "type": "EXPENSE",
            "account_id": bank_id,
            "description": "تاریخ نامعتبر",
            "date": "not-a-valid-date",
        },
    )
    assert res_bad_date.status_code == 422


# ---------------------------------------------------------------------------
# 2. BE-16-T2: Guarded & locked DELETE /transactions/{tx_id}
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_delete_transaction_rejects_voided_settlement_structural_and_reverses_normal(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    bank = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
        )
    ).scalars().first()
    cat = (
        await db_session.execute(
            select(Category).where(Category.user_id == test_user.id, Category.slug == "other")
        )
    ).scalar_one()

    # 1. VOIDED tx -> 400
    tx_void = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(40.0),
        bank_account_id=bank.id,
        category=cat,
        description="تراکنش باطل",
    )
    tx_void.status = "VOIDED"
    await db_session.commit()
    assert (await client.delete(f"/api/v1/transactions/{tx_void.id}")).status_code == 400

    # 2. Debt creation & settlement tx -> 400 (and DebtSettlement remains intact)
    debt = await DebtService.create_debt(
        session=db_session,
        user_id=test_user.id,
        contact_name="رضا",
        debt_type="RECEIVABLE",
        total_amount_irr=ktoman_to_rials(300.0),
        bank_account_id=bank.id,
    )
    settlement = await DebtService.settle_debt(
        session=db_session,
        user_id=test_user.id,
        debt_id=debt.id,
        settlement_amount_irr=ktoman_to_rials(100.0),
        bank_account_id=bank.id,
    )
    await db_session.commit()

    res_settle = await client.delete(f"/api/v1/transactions/{settlement.transaction_id}")
    assert res_settle.status_code == 400
    still_there = (
        await db_session.execute(
            select(DebtSettlement).where(DebtSettlement.id == settlement.id)
        )
    ).scalar_one_or_none()
    assert still_there is not None

    loan_tx = (
        await db_session.execute(
            select(Transaction).where(
                Transaction.user_id == test_user.id,
                Transaction.id != tx_void.id,
                Transaction.id != settlement.transaction_id,
            )
        )
    ).scalars().first()
    assert (await client.delete(f"/api/v1/transactions/{loan_tx.id}")).status_code == 400

    # 3. EQUITY structural tx -> 400
    eq_acc = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "EQUITY")
        )
    ).scalars().first()
    eq_tx = await LedgerEngine.post_transaction(
        session=db_session,
        user_id=test_user.id,
        tx_date=date.today(),
        description="تعدیل سرمایه",
        entries_data=[
            {"account_id": bank.id, "entry_type": "DEBIT", "amount": 100_000},
            {"account_id": eq_acc.id, "entry_type": "CREDIT", "amount": 100_000},
        ],
    )
    await db_session.commit()
    assert (await client.delete(f"/api/v1/transactions/{eq_tx.id}")).status_code == 400

    # 4. Normal expense -> 200 restores balance, second DELETE -> 404
    await db_session.refresh(bank)
    bal_before = bank.balance_cached
    normal_tx = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(75.0),
        bank_account_id=bank.id,
        category=cat,
        description="خرید عادی",
    )
    await db_session.commit()

    del_res = await client.delete(f"/api/v1/transactions/{normal_tx.id}")
    assert del_res.status_code == 200
    await db_session.refresh(bank)
    assert bank.balance_cached == bal_before
    assert (await LedgerEngine.compute_balance_sheet(db_session, test_user.id))["is_balanced"] is True

    del_again = await client.delete(f"/api/v1/transactions/{normal_tx.id}")
    assert del_again.status_code == 404


# ---------------------------------------------------------------------------
# 3. BE-05-07-19-T1: Pagination limits, ilike escaping, SMS, budget, currency
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_pagination_caps_and_escaped_ilike_search(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    assert (await client.get("/api/v1/transactions/?limit=500")).status_code == 422
    assert (await client.get("/api/v1/transactions/?limit=0")).status_code == 422
    assert (await client.get("/api/v1/transactions/?offset=-1")).status_code == 422
    assert (await client.get("/api/v1/debts/?limit=500")).status_code == 422

    bank = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
        )
    ).scalars().first()
    cat = (
        await db_session.execute(
            select(Category).where(Category.user_id == test_user.id, Category.slug == "other")
        )
    ).scalar_one()

    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=10_000,
        bank_account_id=bank.id,
        category=cat,
        description="تخفیف 100%_ویژه",
    )
    await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=10_000,
        bank_account_id=bank.id,
        category=cat,
        description="خرید معمولی بدون علامت",
    )
    await db_session.commit()

    pct_res = await client.get("/api/v1/transactions/", params={"search": "%"})
    assert pct_res.status_code == 200
    assert len(pct_res.json()) == 1
    assert "100%_ویژه" in pct_res.json()[0]["description"]

    underscore_res = await client.get("/api/v1/transactions/", params={"search": "_"})
    assert underscore_res.status_code == 200
    assert len(underscore_res.json()) == 1


@pytest.mark.asyncio
async def test_sms_parse_and_create_with_two_same_bank_accounts(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    acc1 = Account(
        user_id=test_user.id,
        name="ملت اول",
        account_type="ASSET",
        subtype="BANK",
        bank_name="MELLAT",
        balance_cached=1_000_000,
        is_active=True,
    )
    acc2 = Account(
        user_id=test_user.id,
        name="ملت دوم",
        account_type="ASSET",
        subtype="BANK",
        bank_name="MELLAT",
        balance_cached=2_000_000,
        is_active=True,
    )
    db_session.add_all([acc1, acc2])
    await db_session.commit()

    raw_sms = "بانک ملت\nبرداشت 250,000 ریال\nمانده 1,500,000 ریال"
    parse_res = await client.post("/api/v1/sms/parse", json={"raw_sms": raw_sms})
    assert parse_res.status_code == 200, parse_res.text

    create_res = await client.post("/api/v1/sms/parse-and-create", json={"raw_sms": raw_sms})
    assert create_res.status_code == 201, create_res.text

    # Non-existent account rolls back cleanly without leaking raw internal error text
    bad_acc_id = str(uuid.uuid4())
    bad_res = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": raw_sms, "account_id": bad_acc_id},
    )
    assert bad_res.status_code == 400
    assert bad_acc_id not in bad_res.json()["detail"]


@pytest.mark.asyncio
async def test_budget_upsert_atomic_create_and_update(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    cat = (
        await db_session.execute(
            select(Category).where(Category.user_id == test_user.id, Category.type == "EXPENSE")
        )
    ).scalars().first()
    payload = {
        "category_id": str(cat.id),
        "jalali_year": 1405,
        "jalali_month": 10,
        "amount_ktoman": 1000.0,
    }
    res1 = await client.post("/api/v1/budgets/", json=payload)
    assert res1.status_code == 201
    assert res1.json()["amount_irr"] == 10_000_000

    payload["amount_ktoman"] = 2500.0
    res2 = await client.post("/api/v1/budgets/", json=payload)
    assert res2.status_code == 201
    assert res2.json()["amount_irr"] == 25_000_000

    rows = (
        await db_session.execute(
            select(Budget).where(
                Budget.user_id == test_user.id,
                Budget.category_id == cat.id,
                Budget.jalali_year == 1405,
                Budget.jalali_month == 10,
            )
        )
    ).scalars().all()
    assert len(rows) == 1
    assert rows[0].amount == 25_000_000


def test_currency_decimal_round_half_up():
    assert ktoman_to_rials(0.00005) == 1
    assert ktoman_to_rials(0.00015) == 2
    assert ktoman_to_rials(1.005) == 10050
    assert ktoman_to_rials(19.99) == 199900
    assert rials_to_ktoman(10050) == 1.005
    assert rials_to_ktoman(5) == 0.0005


# ---------------------------------------------------------------------------
# 4. SEC-06 / SEC-11: Strict ENVIRONMENT, registration gate, Cache-Control
# ---------------------------------------------------------------------------

def test_config_literal_environment_extra_ignore_and_registration_default():
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            ENVIRONMENT="prod",
            SECRET_KEY="x" * 40,
            BACKEND_CORS_ORIGINS=["https://finflow.noxt.ir"],
        )

    with pytest.raises(ValidationError):
        Settings(_env_file=None, ENVIRONMENT=123)

    prod_cfg = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="x" * 40,
        BACKEND_CORS_ORIGINS=["https://finflow.noxt.ir"],
        UNRELATED_EXTRA_ENV="ignored",
    )
    assert prod_cfg.ALLOW_PUBLIC_REGISTRATION is False
    assert not hasattr(prod_cfg, "UNRELATED_EXTRA_ENV")

    dev_cfg = Settings(_env_file=None, ENVIRONMENT="development")
    assert dev_cfg.ALLOW_PUBLIC_REGISTRATION is True


@pytest.mark.asyncio
async def test_public_registration_disabled_returns_403(
    unauth_client: AsyncClient, monkeypatch
):
    monkeypatch.setattr(settings, "ALLOW_PUBLIC_REGISTRATION", False)
    res = await unauth_client.post(
        "/api/v1/auth/register",
        json={"email": "blocked@finflow.ir", "password": "StrongPassword123!"},
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_api_v1_responses_include_cache_control_no_store(
    client: AsyncClient, unauth_client: AsyncClient
):
    ok_res = await client.get("/api/v1/accounts/")
    assert ok_res.status_code == 200
    assert ok_res.headers.get("cache-control") == "no-store"

    err_res = await unauth_client.get("/api/v1/accounts/")
    assert err_res.status_code == 401
    assert err_res.headers.get("cache-control") == "no-store"


# ---------------------------------------------------------------------------
# 5. BE-03 / BE-16-T2: Alembic 0003 upgrade & downgrade verification (SQLite)
# ---------------------------------------------------------------------------

def test_alembic_0003_fk_restrict_and_indexes_roundtrip(tmp_path: Path):
    db_file = tmp_path / "alembic_0003_test.db"
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite+aiosqlite:///{db_file}"
    env["ENVIRONMENT"] = "test"
    alembic_bin = str(Path(sys.executable).with_name("alembic"))
    repo_root = Path(__file__).resolve().parents[2]

    def _run_alembic(*args: str):
        proc = subprocess.run(
            [alembic_bin, "-c", "backend/alembic.ini", *args],
            cwd=str(repo_root),
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert proc.returncode == 0, f"alembic {' '.join(args)} failed:\n{proc.stdout}\n{proc.stderr}"

    _run_alembic("upgrade", "head")

    conn = sqlite3.connect(str(db_file))
    try:
        fks = conn.execute("PRAGMA foreign_key_list('debt_settlements')").fetchall()
        tx_fk = [row for row in fks if row[3] == "transaction_id"]
        assert len(tx_fk) == 1
        assert tx_fk[0][6].upper() == "RESTRICT"

        def _index_names(table: str) -> set[str]:
            return {row[1] for row in conn.execute(f"PRAGMA index_list('{table}')").fetchall()}

        assert "ix_debt_settlements_transaction_id" in _index_names("debt_settlements")
        assert "ix_transactions_category_id" in _index_names("transactions")
        assert "ix_debts_loans_account_id" in _index_names("debts_loans")
    finally:
        conn.close()

    _run_alembic("downgrade", "0002_add_alert_states")

    conn = sqlite3.connect(str(db_file))
    try:
        fks = conn.execute("PRAGMA foreign_key_list('debt_settlements')").fetchall()
        tx_fk = [row for row in fks if row[3] == "transaction_id"]
        assert len(tx_fk) == 1
        assert tx_fk[0][6].upper() == "CASCADE"

        def _index_names(table: str) -> set[str]:
            return {row[1] for row in conn.execute(f"PRAGMA index_list('{table}')").fetchall()}

        assert "ix_debt_settlements_transaction_id" not in _index_names("debt_settlements")
        assert "ix_transactions_category_id" not in _index_names("transactions")
        assert "ix_debts_loans_account_id" not in _index_names("debts_loans")
    finally:
        conn.close()
