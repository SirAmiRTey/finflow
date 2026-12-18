import asyncio
from datetime import date, datetime, time, timezone
from decimal import Decimal
from pathlib import Path
import uuid

from alembic import command
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
import pytest
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.app.core.database import get_db
from backend.app.core.security import create_access_token, get_password_hash
from backend.app.main import app
from backend.app.models import (
    Account,
    Category,
    DebtLoan,
    DebtSettlement,
    LedgerEntry,
    Transaction,
    User,
)
from backend.app.services.jalali import gregorian_to_jalali, jalali_to_gregorian
from backend.scripts.migrate_v1_to_v2 import (
    MigrationError,
    ktoman_decimal_to_irr,
    main as migrate_cli_main,
    run_migration,
)

V1_SCHEMA_SQL = [
    """
    CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        hashed_password TEXT NOT NULL,
        full_name TEXT NOT NULL,
        currency_symbol TEXT NOT NULL DEFAULT 'k-Toman',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE categories (
        id TEXT PRIMARY KEY,
        user_id TEXT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        icon TEXT NOT NULL,
        color_hex TEXT NOT NULL,
        is_system INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE accounts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        initial_balance NUMERIC NOT NULL DEFAULT 0,
        current_balance NUMERIC NOT NULL DEFAULT 0,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE transactions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        category_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount NUMERIC NOT NULL,
        description TEXT NULL,
        transaction_date TEXT NOT NULL,
        j_year INTEGER NOT NULL,
        j_month INTEGER NOT NULL,
        j_day INTEGER NOT NULL,
        j_period TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE debts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        account_id TEXT NULL,
        transaction_id TEXT NULL,
        person_name TEXT NOT NULL,
        type TEXT NOT NULL,
        amount NUMERIC NOT NULL,
        remaining_amount NUMERIC NOT NULL,
        status TEXT NOT NULL,
        description TEXT NULL,
        contact_info TEXT NULL,
        issue_date TEXT NOT NULL,
        j_issue_date TEXT NOT NULL,
        due_date TEXT NULL,
        j_due_date TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE debt_payments (
        id TEXT PRIMARY KEY,
        debt_id TEXT NOT NULL,
        account_id TEXT NULL,
        transaction_id TEXT NULL,
        amount NUMERIC NOT NULL,
        type TEXT NOT NULL DEFAULT 'repayment',
        payment_date TEXT NOT NULL,
        j_payment_date TEXT NOT NULL,
        notes TEXT NULL,
        created_at TEXT NOT NULL
    )
    """,
]


def _uid() -> str:
    return str(uuid.uuid4())


async def _seed_synthetic_v1_db(v1_url: str) -> dict:
    """Create and populate a synthetic v1 database matching archived/finflow schema."""
    engine = create_async_engine(v1_url, connect_args={"check_same_thread": False})
    now_iso = "2024-05-20T12:00:00+00:00"
    boundary_utc_iso = "2024-05-20T22:00:00+00:00"  # 01:30+03:30 next day in Tehran

    ids = {
        "user1_id": _uid(),
        "user2_id": _uid(),
        "sys_exp_cat": _uid(),
        "sys_inc_cat": _uid(),
        "sys_debt_exp_cat": _uid(),
        "sys_debt_inc_cat": _uid(),
        "persian_cat": _uid(),
        "bank_acc": _uid(),
        "cash_acc": _uid(),
        "neg_acc": _uid(),
        "tx_boundary": _uid(),
        "tx_expense": _uid(),
        "tx_zero": _uid(),
        "tx_negative": _uid(),
        "tx_cash_debt_create": _uid(),
        "tx_cash_debt_repay": _uid(),
        "tx_cash_debt_inc": _uid(),
        "tx_svc_repay": _uid(),
        "tx_flip_create": _uid(),
        "tx_flip_repay": _uid(),
        "debt_cash": _uid(),
        "debt_service": _uid(),
        "debt_flipped": _uid(),
        "debt_balance_only": _uid(),
        "pay_cash_repay": _uid(),
        "pay_cash_inc": _uid(),
        "pay_svc_repay": _uid(),
        "pay_flip_repay": _uid(),
        "pay_bal_only_no_acc": _uid(),
    }

    async with engine.begin() as conn:
        for ddl in V1_SCHEMA_SQL:
            await conn.execute(text(ddl))

        pw_hash = get_password_hash("StrongPass123!")

        # Two users sharing local-part 'ali' to verify username collision handling
        await conn.execute(
            text(
                "INSERT INTO users (id, email, hashed_password, full_name, currency_symbol, created_at, updated_at) "
                "VALUES (:id, :email, :hp, :fn, 'k-Toman', :ca, :ua)"
            ),
            [
                {
                    "id": ids["user1_id"],
                    "email": "  Ali@Example.com ",
                    "hp": pw_hash,
                    "fn": "علی رضایی",
                    "ca": now_iso,
                    "ua": now_iso,
                },
                {
                    "id": ids["user2_id"],
                    "email": "ali@other.org",
                    "hp": pw_hash,
                    "fn": "علی دوم",
                    "ca": now_iso,
                    "ua": now_iso,
                },
            ],
        )

        # Categories (system + non-ASCII user category)
        await conn.execute(
            text(
                "INSERT INTO categories (id, user_id, name, type, icon, color_hex, is_system, created_at) "
                "VALUES (:id, :uid, :name, :type, :icon, :color, :sys, :ca)"
            ),
            [
                {
                    "id": ids["sys_exp_cat"],
                    "uid": None,
                    "name": "Groceries",
                    "type": "expense",
                    "icon": "shopping-cart",
                    "color": "#10B981",
                    "sys": 1,
                    "ca": now_iso,
                },
                {
                    "id": ids["sys_inc_cat"],
                    "uid": None,
                    "name": "Freelance",
                    "type": "income",
                    "icon": "code",
                    "color": "#1F5FFF",
                    "sys": 1,
                    "ca": now_iso,
                },
                {
                    "id": ids["sys_debt_exp_cat"],
                    "uid": None,
                    "name": "Lending & Debt",
                    "type": "expense",
                    "icon": "hand-coins",
                    "color": "#F43F5E",
                    "sys": 1,
                    "ca": now_iso,
                },
                {
                    "id": ids["sys_debt_inc_cat"],
                    "uid": None,
                    "name": "Debt Repayment & Loan",
                    "type": "income",
                    "icon": "hand-coins",
                    "color": "#10B981",
                    "sys": 1,
                    "ca": now_iso,
                },
                {
                    "id": ids["persian_cat"],
                    "uid": ids["user1_id"],
                    "name": "خوراک و خرید",
                    "type": "expense",
                    "icon": "utensils",
                    "color": "#F59E0B",
                    "sys": 0,
                    "ca": now_iso,
                },
            ],
        )

        # Physical accounts:
        # 1) Bank account: initial=10000.00
        #    - tx_boundary expense -123.45
        #    - tx_expense expense -200.00
        #    - tx_cash_debt_create (lent 3000) -3000.00
        #    - tx_cash_debt_repay (repay 1000) +1000.00
        #    - tx_cash_debt_inc (loan_increase 500) -500.00
        #    - tx_svc_repay (income 2500) +2500.00
        #    - tx_flip_create (lent 3500) -3500.00
        #    - tx_flip_repay (repaid 4000) +4000.00
        #    Net = 10000 - 123.45 - 200 - 3000 + 1000 - 500 + 2500 - 3500 + 4000 = 10176.55
        # 2) Cash wallet: initial=500.00, current=450.00 (intentional -50 drift)
        # 3) Negative account: initial=-500.00, current=-800.00 (intentional -300 drift)
        await conn.execute(
            text(
                "INSERT INTO accounts (id, user_id, name, initial_balance, current_balance, is_default, created_at, updated_at) "
                "VALUES (:id, :uid, :name, :init, :curr, :is_def, :ca, :ua)"
            ),
            [
                {
                    "id": ids["bank_acc"],
                    "uid": ids["user1_id"],
                    "name": "بانک پاسارگاد",
                    "init": "10000.00",
                    "curr": "10176.55",
                    "is_def": 1,
                    "ca": now_iso,
                    "ua": now_iso,
                },
                {
                    "id": ids["cash_acc"],
                    "uid": ids["user1_id"],
                    "name": "کیف پول نقد",
                    "init": "500.00",
                    "curr": "450.00",
                    "is_def": 0,
                    "ca": now_iso,
                    "ua": now_iso,
                },
                {
                    "id": ids["neg_acc"],
                    "uid": ids["user1_id"],
                    "name": "حساب منفی",
                    "init": "-500.00",
                    "curr": "-800.00",
                    "is_def": 0,
                    "ca": now_iso,
                    "ua": now_iso,
                },
            ],
        )

        # Transactions (including 22:00 UTC boundary with v1 j_year=1403, j_month=2, j_day=31, plus zero/neg)
        tx_rows = [
            {
                "id": ids["tx_boundary"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["persian_cat"],
                "type": "expense",
                "amount": "123.45",
                "desc": "خرید مرزی ساعت ۲۲ UTC",
                "td": boundary_utc_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": boundary_utc_iso,
            },
            {
                "id": ids["tx_expense"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_exp_cat"],
                "type": "expense",
                "amount": "200.00",
                "desc": "خرید سوپرمارکت",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            {
                "id": ids["tx_zero"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_exp_cat"],
                "type": "expense",
                "amount": "0.00",
                "desc": "تراکنش صفر",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            {
                "id": ids["tx_negative"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_exp_cat"],
                "type": "expense",
                "amount": "-50.00",
                "desc": "تراکنش منفی",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            # Cash outflow debt creation (lent 3000)
            {
                "id": ids["tx_cash_debt_create"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_debt_exp_cat"],
                "type": "expense",
                "amount": "3000.00",
                "desc": "Loan to Reza",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            # Cash outflow debt repayment (1000)
            {
                "id": ids["tx_cash_debt_repay"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_debt_inc_cat"],
                "type": "income",
                "amount": "1000.00",
                "desc": "Repayment from Reza",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            # Cash outflow debt loan_increase (500)
            {
                "id": ids["tx_cash_debt_inc"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_debt_exp_cat"],
                "type": "expense",
                "amount": "500.00",
                "desc": "Additional loan to Reza",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            # SERVICE_INCOME repayment (2500 into Freelance income category)
            {
                "id": ids["tx_svc_repay"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_inc_cat"],
                "type": "income",
                "amount": "2500.00",
                "desc": "Payment for service from Sara",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            # Flipped debt: originally lent 3500, repaid 4000 -> flipped to borrowed 500
            {
                "id": ids["tx_flip_create"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_debt_exp_cat"],
                "type": "expense",
                "amount": "3500.00",
                "desc": "Loan to Mahan",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
            {
                "id": ids["tx_flip_repay"],
                "uid": ids["user1_id"],
                "aid": ids["bank_acc"],
                "cid": ids["sys_debt_inc_cat"],
                "type": "income",
                "amount": "4000.00",
                "desc": "Repayment from Mahan",
                "td": now_iso,
                "jy": 1403,
                "jm": 2,
                "jd": 31,
                "jp": "1403-02",
                "ca": now_iso,
            },
        ]
        await conn.execute(
            text(
                "INSERT INTO transactions (id, user_id, account_id, category_id, type, amount, description, transaction_date, j_year, j_month, j_day, j_period, created_at) "
                "VALUES (:id, :uid, :aid, :cid, :type, :amount, :desc, :td, :jy, :jm, :jd, :jp, :ca)"
            ),
            tx_rows,
        )

        # Debts
        await conn.execute(
            text(
                "INSERT INTO debts (id, user_id, account_id, transaction_id, person_name, type, amount, remaining_amount, status, description, contact_info, issue_date, j_issue_date, due_date, j_due_date, created_at, updated_at) "
                "VALUES (:id, :uid, :aid, :tid, :pn, :type, :amt, :rem, :st, :desc, :ci, :idate, :jid, :ddate, :jdd, :ca, :ua)"
            ),
            [
                # 1) CASH_OUTFLOW receivable: 3000 + 500 increase - 1000 repay = 2500 remaining
                {
                    "id": ids["debt_cash"],
                    "uid": ids["user1_id"],
                    "aid": ids["bank_acc"],
                    "tid": ids["tx_cash_debt_create"],
                    "pn": "رضا",
                    "type": "lent",
                    "amt": "3500.00",
                    "rem": "2500.00",
                    "st": "partially_paid",
                    "desc": "قرض نقدی",
                    "ci": "09120000000",
                    "idate": now_iso,
                    "jid": "1403/02/31",
                    "ddate": None,
                    "jdd": None,
                    "ca": now_iso,
                    "ua": now_iso,
                },
                # 2) SERVICE_INCOME receivable: tx_id=NULL, total=4000, repaid=2500, remaining=1500
                {
                    "id": ids["debt_service"],
                    "uid": ids["user1_id"],
                    "aid": None,
                    "tid": None,
                    "pn": "سارا",
                    "type": "lent",
                    "amt": "4000.00",
                    "rem": "1500.00",
                    "st": "partially_paid",
                    "desc": "پروژه طراحی",
                    "ci": None,
                    "idate": now_iso,
                    "jid": "1403/02/31",
                    "ddate": None,
                    "jdd": None,
                    "ca": now_iso,
                    "ua": now_iso,
                },
                # 3) Over-settled / flipped debt: originally lent 3500, repaid 4000 -> borrowed 500
                {
                    "id": ids["debt_flipped"],
                    "uid": ids["user1_id"],
                    "aid": ids["bank_acc"],
                    "tid": ids["tx_flip_create"],
                    "pn": "ماهان",
                    "type": "borrowed",
                    "amt": "500.00",
                    "rem": "500.00",
                    "st": "pending",
                    "desc": "طلب تبدیل شده به بدهی",
                    "ci": None,
                    "idate": now_iso,
                    "jid": "1403/02/31",
                    "ddate": None,
                    "jdd": None,
                    "ca": now_iso,
                    "ua": now_iso,
                },
                # 4) Off-ledger borrowed debt settled with balance_only (tx_id=NULL, account_id=NULL)
                {
                    "id": ids["debt_balance_only"],
                    "uid": ids["user1_id"],
                    "aid": None,
                    "tid": None,
                    "pn": "امیر",
                    "type": "borrowed",
                    "amt": "700.00",
                    "rem": "0.00",
                    "st": "settled",
                    "desc": "بدهی تراز بدون حساب",
                    "ci": None,
                    "idate": now_iso,
                    "jid": "1403/02/31",
                    "ddate": None,
                    "jdd": None,
                    "ca": now_iso,
                    "ua": now_iso,
                },
            ],
        )

        # Debt payments
        await conn.execute(
            text(
                "INSERT INTO debt_payments (id, debt_id, account_id, transaction_id, amount, type, payment_date, j_payment_date, notes, created_at) "
                "VALUES (:id, :did, :aid, :tid, :amt, :type, :pd, :jpd, :notes, :ca)"
            ),
            [
                {
                    "id": ids["pay_cash_repay"],
                    "did": ids["debt_cash"],
                    "aid": ids["bank_acc"],
                    "tid": ids["tx_cash_debt_repay"],
                    "amt": "1000.00",
                    "type": "repayment",
                    "pd": now_iso,
                    "jpd": "1403/02/31",
                    "notes": "قسط اول",
                    "ca": now_iso,
                },
                {
                    "id": ids["pay_cash_inc"],
                    "did": ids["debt_cash"],
                    "aid": ids["bank_acc"],
                    "tid": ids["tx_cash_debt_inc"],
                    "amt": "500.00",
                    "type": "loan_increase",
                    "pd": now_iso,
                    "jpd": "1403/02/31",
                    "notes": "افزایش وام",
                    "ca": now_iso,
                },
                {
                    "id": ids["pay_svc_repay"],
                    "did": ids["debt_service"],
                    "aid": ids["bank_acc"],
                    "tid": ids["tx_svc_repay"],
                    "amt": "2500.00",
                    "type": "repayment",
                    "pd": now_iso,
                    "jpd": "1403/02/31",
                    "notes": "پرداخت پروژه",
                    "ca": now_iso,
                },
                {
                    "id": ids["pay_flip_repay"],
                    "did": ids["debt_flipped"],
                    "aid": ids["bank_acc"],
                    "tid": ids["tx_flip_repay"],
                    "amt": "4000.00",
                    "type": "repayment",
                    "pd": now_iso,
                    "jpd": "1403/02/31",
                    "notes": "تسویه مازاد",
                    "ca": now_iso,
                },
                {
                    "id": ids["pay_bal_only_no_acc"],
                    "did": ids["debt_balance_only"],
                    "aid": None,
                    "tid": None,
                    "amt": "700.00",
                    "type": "repayment",
                    "pd": now_iso,
                    "jpd": "1403/02/31",
                    "notes": "تسویه بدون تراکنش",
                    "ca": now_iso,
                },
            ],
        )

    await engine.dispose()
    return ids


def _run_alembic_upgrade(target_url: str) -> None:
    alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
    cfg = Config(str(alembic_ini))
    cfg.set_main_option("sqlalchemy.url", target_url)
    command.upgrade(cfg, "head")


def test_ktoman_decimal_to_irr_precision_and_bounds():
    assert ktoman_decimal_to_irr(Decimal("1234.56")) == 12_345_600
    assert ktoman_decimal_to_irr(Decimal("0.01")) == 100
    assert ktoman_decimal_to_irr(Decimal("-500.25")) == -5_002_500
    assert ktoman_decimal_to_irr("0.00005") == 1  # ROUND_HALF_UP
    assert ktoman_decimal_to_irr("0.00004") == 0

    with pytest.raises(TypeError):
        ktoman_decimal_to_irr(12.34)  # type: ignore[arg-type]

    with pytest.raises(OverflowError):
        ktoman_decimal_to_irr(Decimal("922337203685478"))  # > 2^63-1 after * 10000


@pytest.mark.asyncio
async def test_v1_to_v2_migration_end_to_end(tmp_path: Path):
    v1_db = tmp_path / "v1_source.db"
    v2_db = tmp_path / "v2_target.db"
    v1_url = f"sqlite+aiosqlite:///{v1_db}"
    v2_url = f"sqlite+aiosqlite:///{v2_db}"

    ids = await _seed_synthetic_v1_db(v1_url)
    # Run Alembic baseline schema creation in a separate thread (asyncio.run inside env.py)
    await asyncio.to_thread(_run_alembic_upgrade, v2_url)

    # 1. Dry-run must validate everything AND roll back completely
    dry_report = await run_migration(
        source_url=v1_url, target_url=v2_url, dry_run=True, verify=True
    )
    assert dry_report.dry_run is True
    assert dry_report.verification_passed is True
    assert len(dry_report.quarantined_transactions) == 2  # tx_zero & tx_negative

    v2_engine = create_async_engine(v2_url, connect_args={"check_same_thread": False})
    v2_factory = async_sessionmaker(v2_engine, class_=AsyncSession, expire_on_commit=False)
    async with v2_factory() as session:
        assert int(await session.scalar(select(func.count(User.id))) or 0) == 0

    # 2. Real migration with --verify
    report = await run_migration(
        source_url=v1_url, target_url=v2_url, dry_run=False, verify=True
    )
    assert report.dry_run is False
    assert report.verification_passed is True
    assert report.users_migrated == 2
    assert report.categories_migrated == 5
    assert report.physical_accounts_migrated == 3
    assert report.debts_migrated == 4
    assert report.debt_settlements_migrated == 4  # 4 repayments (loan_increase skipped from settlements)
    assert report.loan_increases_migrated == 1

    # 3. Inspect migrated v2 data thoroughly
    async with v2_factory() as session:
        # Usernames deduplicated cleanly
        users = {
            u.id: u for u in (await session.execute(select(User))).scalars().all()
        }
        u1 = users[uuid.UUID(ids["user1_id"])]
        u2 = users[uuid.UUID(ids["user2_id"])]
        assert u1.email == "ali@example.com"
        assert u1.username != u2.username
        assert "ali" in {u1.username, u2.username}
        assert all(u == "ali" or u.startswith("ali-") for u in (u1.username, u2.username))

        # Categories slug + system scoping
        persian_cat = (
            await session.execute(
                select(Category).where(Category.id == uuid.UUID(ids["persian_cat"]))
            )
        ).scalar_one()
        assert persian_cat.slug == f"cat-{ids['persian_cat'][:8]}"
        assert persian_cat.is_system is False
        assert persian_cat.type == "EXPENSE"

        # 22:00 UTC Jalali boundary timestamp: transaction_date matches jalali(1403, 2, 31) & time is 01:30 Tehran
        tx_boundary = (
            await session.execute(
                select(Transaction).where(Transaction.id == uuid.UUID(ids["tx_boundary"]))
            )
        ).scalar_one()
        assert tx_boundary.jalali_year == 1403
        assert tx_boundary.jalali_month == 2
        assert tx_boundary.jalali_day == 31
        assert tx_boundary.jalali_date == "1403/02/31"
        assert tx_boundary.transaction_date == jalali_to_gregorian(1403, 2, 31)
        assert gregorian_to_jalali(tx_boundary.transaction_date)[:3] == (1403, 2, 31)
        assert tx_boundary.transaction_time == time(1, 30, 0)

        # Quarantined <= 0 transactions were NOT inserted
        for bad_tid in (ids["tx_zero"], ids["tx_negative"]):
            assert (
                await session.execute(
                    select(Transaction).where(Transaction.id == uuid.UUID(bad_tid))
                )
            ).scalar_one_or_none() is None

        # Negative physical account & drift reconciliation
        neg_acc = (
            await session.execute(
                select(Account).where(Account.id == uuid.UUID(ids["neg_acc"]))
            )
        ).scalar_one()
        assert neg_acc.balance_cached == -8_000_000  # -800.00 k-Toman = -8,000,000 IRR

        bank_acc = (
            await session.execute(
                select(Account).where(Account.id == uuid.UUID(ids["bank_acc"]))
            )
        ).scalar_one()
        assert bank_acc.balance_cached == 101_765_500  # 10176.55 k-Toman

        cash_acc = (
            await session.execute(
                select(Account).where(Account.id == uuid.UUID(ids["cash_acc"]))
            )
        ).scalar_one()
        assert cash_acc.subtype == "CASH"
        assert cash_acc.balance_cached == 4_500_000  # 450.00 k-Toman

        # Debts: CASH_OUTFLOW, SERVICE_INCOME, flipped, balance_only
        debts = {
            d.id: d for d in (await session.execute(select(DebtLoan))).scalars().all()
        }
        d_cash = debts[uuid.UUID(ids["debt_cash"])]
        assert d_cash.origin_type == "CASH_OUTFLOW"
        assert d_cash.account_id != uuid.UUID(ids["bank_acc"])  # Synthesized loan account!
        d_cash_loan_acc = (
            await session.execute(select(Account).where(Account.id == d_cash.account_id))
        ).scalar_one()
        assert d_cash_loan_acc.account_type == "ASSET"
        assert d_cash_loan_acc.subtype == "loan_receivable"
        assert d_cash_loan_acc.balance_cached == d_cash.remaining_amount == 25_000_000

        # Verify reclassified cash debt creation did NOT post to EXPENSE account
        tx_cash_create_entries = (
            await session.execute(
                select(LedgerEntry, Account)
                .join(Account, LedgerEntry.account_id == Account.id)
                .where(LedgerEntry.transaction_id == uuid.UUID(ids["tx_cash_debt_create"]))
            )
        ).all()
        assert {acc.account_type for _, acc in tx_cash_create_entries} == {"ASSET"}

        # SERVICE_INCOME debt
        d_svc = debts[uuid.UUID(ids["debt_service"])]
        assert d_svc.origin_type == "SERVICE_INCOME"
        assert d_svc.income_category_id == uuid.UUID(ids["sys_inc_cat"])
        d_svc_loan_acc = (
            await session.execute(select(Account).where(Account.id == d_svc.account_id))
        ).scalar_one()
        assert d_svc_loan_acc.balance_cached == 0

        # SERVICE_INCOME repayment credited INCOME category account (2500 k-Toman = 25,000,000 IRR)
        svc_entries = (
            await session.execute(
                select(LedgerEntry, Account)
                .join(Account, LedgerEntry.account_id == Account.id)
                .where(LedgerEntry.transaction_id == uuid.UUID(ids["tx_svc_repay"]))
            )
        ).all()
        assert {acc.account_type for _, acc in svc_entries} == {"ASSET", "INCOME"}

        # Flipped debt (lent 3500 -> repaid 4000 -> borrowed 500)
        d_flip = debts[uuid.UUID(ids["debt_flipped"])]
        assert d_flip.type == "PAYABLE"
        assert d_flip.remaining_amount == 5_000_000
        d_flip_loan_acc = (
            await session.execute(select(Account).where(Account.id == d_flip.account_id))
        ).scalar_one()
        assert d_flip_loan_acc.account_type == "LIABILITY"
        assert d_flip_loan_acc.subtype == "loan_payable"
        assert d_flip_loan_acc.balance_cached == 5_000_000

        # balance_only settled debt
        d_bal = debts[uuid.UUID(ids["debt_balance_only"])]
        assert d_bal.status == "SETTLED"
        assert d_bal.remaining_amount == 0
        d_bal_loan_acc = (
            await session.execute(select(Account).where(Account.id == d_bal.account_id))
        ).scalar_one()
        assert d_bal_loan_acc.balance_cached == 0

        # 4. Test POST /api/v1/ledger/verify & GET /api/v1/ledger/balance-sheet compatibility
        async def override_get_db():
            yield session

        app.dependency_overrides[get_db] = override_get_db
        token = create_access_token(u1.id)
        try:
            async with AsyncClient(
                transport=ASGITransport(app=app),
                base_url="http://test",
                headers={"Authorization": f"Bearer {token}"},
            ) as ac:
                resp_verify = await ac.post("/api/v1/ledger/verify")
                assert resp_verify.status_code == 200
                verify_body = resp_verify.json()
                assert verify_body["is_valid"] is True
                assert verify_body["imbalanced_transaction_ids"] == []
                assert verify_body["total_transactions_verified"] > 0

                resp_bs = await ac.get("/api/v1/ledger/balance-sheet")
                assert resp_bs.status_code == 200
                bs_body = resp_bs.json()
                assert bs_body["is_balanced"] is True
                assert bs_body["discrepancy_irr"] == 0
        finally:
            app.dependency_overrides.clear()

    # 5. Idempotency & guard tests
    # Re-running without --truncate-target or --verify MUST abort
    with pytest.raises(MigrationError, match="not empty"):
        await run_migration(source_url=v1_url, target_url=v2_url)

    # Re-running with --verify on already-migrated DB succeeds without mutating
    verify_again = await run_migration(
        source_url=v1_url, target_url=v2_url, verify=True
    )
    assert verify_again.verification_passed is True

    # Re-running with --truncate-target --verify produces identical deterministic state
    re_migrated = await run_migration(
        source_url=v1_url,
        target_url=v2_url,
        truncate_target=True,
        verify=True,
    )
    assert re_migrated.verification_passed is True
    assert re_migrated.transactions_migrated == report.transactions_migrated

    # CLI entrypoint smoke check (--verify on migrated DB)
    rc = await asyncio.to_thread(
        migrate_cli_main,
        ["--source-url", v1_url, "--target-url", v2_url, "--verify"],
    )
    assert rc == 0

    # Verify source v1 database remained 100% untouched
    v1_engine = create_async_engine(v1_url, connect_args={"check_same_thread": False})
    async with v1_engine.connect() as conn:
        assert int(await conn.scalar(text("SELECT COUNT(*) FROM users")) or 0) == 2
        assert int(await conn.scalar(text("SELECT COUNT(*) FROM transactions")) or 0) == 10
        assert int(await conn.scalar(text("SELECT COUNT(*) FROM debts")) or 0) == 4
        assert int(await conn.scalar(text("SELECT COUNT(*) FROM debt_payments")) or 0) == 5

    await v1_engine.dispose()
    await v2_engine.dispose()


@pytest.mark.asyncio
async def test_v1_to_v2_overdue_balance_only_with_account_and_warnings(tmp_path: Path):
    v1_db = tmp_path / "v1_edge.db"
    v2_db = tmp_path / "v2_edge.db"
    v1_url = f"sqlite+aiosqlite:///{v1_db}"
    v2_url = f"sqlite+aiosqlite:///{v2_db}"

    engine = create_async_engine(v1_url, connect_args={"check_same_thread": False})
    now_iso = "2024-05-20T12:00:00+00:00"
    past_due_iso = "2022-05-20T12:00:00+00:00"
    uid = _uid()
    aid = _uid()
    d_overdue_id = _uid()
    d_unlinked_lent_id = _uid()
    pid = _uid()

    async with engine.begin() as conn:
        for ddl in V1_SCHEMA_SQL:
            await conn.execute(text(ddl))

        await conn.execute(
            text(
                "INSERT INTO users (id, email, hashed_password, full_name, currency_symbol, created_at, updated_at) "
                "VALUES (:id, 'edge@example.com', :hp, 'کاربر مرزی', 'k-Toman', :ca, :ua)"
            ),
            {"id": uid, "hp": get_password_hash("EdgePass123!"), "ca": now_iso, "ua": now_iso},
        )
        # Initial 1000, balance_only repayment +300 into bank -> current_balance 1300
        await conn.execute(
            text(
                "INSERT INTO accounts (id, user_id, name, initial_balance, current_balance, is_default, created_at, updated_at) "
                "VALUES (:id, :uid, 'Mellat Bank', '1000.00', '1300.00', 1, :ca, :ua)"
            ),
            {"id": aid, "uid": uid, "ca": now_iso, "ua": now_iso},
        )
        await conn.execute(
            text(
                "INSERT INTO debts (id, user_id, account_id, transaction_id, person_name, type, amount, remaining_amount, status, description, contact_info, issue_date, j_issue_date, due_date, j_due_date, created_at, updated_at) "
                "VALUES (:id, :uid, :aid, NULL, 'حسین', 'lent', '800.00', '500.00', 'partially_paid', NULL, NULL, :ca, '1403/02/31', :dd, '1401/02/30', :ca, :ua)"
            ),
            {"id": d_overdue_id, "uid": uid, "aid": aid, "ca": now_iso, "ua": now_iso, "dd": past_due_iso},
        )
        # Unlinked lent debt with 0 repayments -> must emit SERVICE_INCOME review warning
        await conn.execute(
            text(
                "INSERT INTO debts (id, user_id, account_id, transaction_id, person_name, type, amount, remaining_amount, status, description, contact_info, issue_date, j_issue_date, due_date, j_due_date, created_at, updated_at) "
                "VALUES (:id, :uid, NULL, NULL, 'پروژه بدون تسویه', 'lent', '200.00', '200.00', 'pending', NULL, NULL, :ca, '1403/02/31', NULL, NULL, :ca, :ua)"
            ),
            {"id": d_unlinked_lent_id, "uid": uid, "ca": now_iso, "ua": now_iso},
        )
        # balance_only repayment WITH account_id set & transaction_id IS NULL
        await conn.execute(
            text(
                "INSERT INTO debt_payments (id, debt_id, account_id, transaction_id, amount, type, payment_date, j_payment_date, notes, created_at) "
                "VALUES (:id, :did, :aid, NULL, '300.00', 'repayment', :ca, '1403/02/31', 'balance_only with bank', :ca)"
            ),
            {"id": pid, "did": d_overdue_id, "aid": aid, "ca": now_iso},
        )
    await engine.dispose()

    await asyncio.to_thread(_run_alembic_upgrade, v2_url)

    # CLI --dry-run exits 0 and rolls back cleanly
    rc_dry = await asyncio.to_thread(
        migrate_cli_main,
        ["--source-url", v1_url, "--target-url", v2_url, "--dry-run"],
    )
    assert rc_dry == 0

    report = await run_migration(source_url=v1_url, target_url=v2_url, verify=True)
    assert report.verification_passed is True
    assert any("review if it was SERVICE_INCOME" in w for w in report.warnings)

    v2_engine = create_async_engine(v2_url, connect_args={"check_same_thread": False})
    v2_factory = async_sessionmaker(v2_engine, class_=AsyncSession, expire_on_commit=False)
    async with v2_factory() as session:
        overdue = (
            await session.execute(select(DebtLoan).where(DebtLoan.id == uuid.UUID(d_overdue_id)))
        ).scalar_one()
        assert overdue.status == "OVERDUE"
        assert overdue.jalali_due_date == "1401/02/30"

        bank = (
            await session.execute(select(Account).where(Account.id == uuid.UUID(aid)))
        ).scalar_one()
        assert bank.balance_cached == 13_000_000  # 1300 k-Toman

        settlement = (
            await session.execute(select(DebtSettlement).where(DebtSettlement.id == uuid.UUID(pid)))
        ).scalar_one()
        assert settlement.amount == 3_000_000
    await v2_engine.dispose()


@pytest.mark.asyncio
async def test_v1_to_v2_unlinked_loan_increase_no_drift_and_cross_user_category_clone(tmp_path: Path):
    """
    Regression test for two real-production edge cases:
    1. v1 loan_increase with transaction_id=NULL and account_id!=NULL (update_account_balance=False)
       must NOT touch physical bank_acc or trigger a spurious today-dated drift_adjustment.
    2. A transaction owned by user2 referencing user1's private (is_system=0) category must be
       cloned into a user2-owned category so user2 sees it in /categories/ & /analytics/category-drill.
    """
    v1_db = tmp_path / "v1_prod_edge.db"
    v2_db = tmp_path / "v2_prod_edge.db"
    v1_url = f"sqlite+aiosqlite:///{v1_db}"
    v2_url = f"sqlite+aiosqlite:///{v2_db}"

    engine = create_async_engine(v1_url, connect_args={"check_same_thread": False})
    now_iso = "2026-10-23T12:00:00+00:00"
    u1_id = _uid()
    u2_id = _uid()
    u1_cat_id = _uid()
    u1_bank_id = _uid()
    u2_bank_id = _uid()
    u2_tx_id = _uid()
    debt_id = _uid()
    debt_create_tx_id = _uid()
    pay_inc_id = _uid()

    async with engine.begin() as conn:
        for ddl in V1_SCHEMA_SQL:
            await conn.execute(text(ddl))

        pw_hash = get_password_hash("ProdEdge123!")
        await conn.execute(
            text(
                "INSERT INTO users (id, email, hashed_password, full_name, currency_symbol, created_at, updated_at) "
                "VALUES (:id, :email, :hp, :fn, 'k-Toman', :ca, :ua)"
            ),
            [
                {"id": u1_id, "email": "u1@example.com", "hp": pw_hash, "fn": "User One", "ca": now_iso, "ua": now_iso},
                {"id": u2_id, "email": "u2@example.com", "hp": pw_hash, "fn": "User Two", "ca": now_iso, "ua": now_iso},
            ],
        )
        # Private category owned by u1 (is_system=0), referenced by u2's transaction
        await conn.execute(
            text(
                "INSERT INTO categories (id, user_id, name, type, icon, color_hex, is_system, created_at) "
                "VALUES (:id, :uid, 'Dining & Cafes', 'expense', 'utensils', '#F97316', 0, :ca)"
            ),
            {"id": u1_cat_id, "uid": u1_id, "ca": now_iso},
        )
        # u1 bank: initial 1000, lent 150 via tx -> current 850 (unlinked loan_increase +700 did NOT touch bank)
        # u2 bank: initial 500, spent 200 -> current 300
        await conn.execute(
            text(
                "INSERT INTO accounts (id, user_id, name, initial_balance, current_balance, is_default, created_at, updated_at) "
                "VALUES (:id, :uid, 'Main Wallet', :init, :curr, 1, :ca, :ua)"
            ),
            [
                {"id": u1_bank_id, "uid": u1_id, "init": "1000.00", "curr": "850.00", "ca": now_iso, "ua": now_iso},
                {"id": u2_bank_id, "uid": u2_id, "init": "500.00", "curr": "300.00", "ca": now_iso, "ua": now_iso},
            ],
        )
        await conn.execute(
            text(
                "INSERT INTO transactions (id, user_id, account_id, category_id, type, amount, description, transaction_date, j_year, j_month, j_day, j_period, created_at) "
                "VALUES (:id, :uid, :aid, :cid, 'expense', :amt, :desc, :td, 1405, 8, 1, '1405-08', :ca)"
            ),
            [
                {
                    "id": debt_create_tx_id,
                    "uid": u1_id,
                    "aid": u1_bank_id,
                    "cid": u1_cat_id,
                    "amt": "150.00",
                    "desc": "Loan to friend",
                    "td": now_iso,
                    "ca": now_iso,
                },
                {
                    "id": u2_tx_id,
                    "uid": u2_id,
                    "aid": u2_bank_id,
                    "cid": u1_cat_id,
                    "amt": "200.00",
                    "desc": "Dinner",
                    "td": now_iso,
                    "ca": now_iso,
                },
            ],
        )
        await conn.execute(
            text(
                "INSERT INTO debts (id, user_id, account_id, transaction_id, person_name, type, amount, remaining_amount, status, description, contact_info, issue_date, j_issue_date, due_date, j_due_date, created_at, updated_at) "
                "VALUES (:id, :uid, :aid, :tid, 'sajed', 'lent', '850.00', '850.00', 'pending', NULL, NULL, :ca, '1405/08/01', NULL, NULL, :ca, :ua)"
            ),
            {"id": debt_id, "uid": u1_id, "aid": u1_bank_id, "tid": debt_create_tx_id, "ca": now_iso, "ua": now_iso},
        )
        # loan_increase with transaction_id=NULL and account_id=u1_bank_id (v1 update_account_balance=False)
        await conn.execute(
            text(
                "INSERT INTO debt_payments (id, debt_id, account_id, transaction_id, amount, type, payment_date, j_payment_date, notes, created_at) "
                "VALUES (:id, :did, :aid, NULL, '700.00', 'loan_increase', :ca, '1405/08/01', 'off-ledger topup', :ca)"
            ),
            {"id": pay_inc_id, "did": debt_id, "aid": u1_bank_id, "ca": now_iso},
        )
    await engine.dispose()

    await asyncio.to_thread(_run_alembic_upgrade, v2_url)
    report = await run_migration(source_url=v1_url, target_url=v2_url, verify=True)

    assert report.verification_passed is True
    assert report.drift_adjustments == []
    assert report.categories_migrated == 2
    assert any("cloned to user-scoped category" in w for w in report.warnings)

    v2_engine = create_async_engine(v2_url, connect_args={"check_same_thread": False})
    v2_factory = async_sessionmaker(v2_engine, class_=AsyncSession, expire_on_commit=False)
    async with v2_factory() as session:
        u1_bank = (await session.execute(select(Account).where(Account.id == uuid.UUID(u1_bank_id)))).scalar_one()
        assert u1_bank.balance_cached == 8_500_000

        u2_tx = (await session.execute(select(Transaction).where(Transaction.id == uuid.UUID(u2_tx_id)))).scalar_one()
        assert u2_tx.category_id != uuid.UUID(u1_cat_id)

        async def override_get_db():
            yield session

        app.dependency_overrides[get_db] = override_get_db
        token_u2 = create_access_token(u2_id)
        try:
            async with AsyncClient(
                transport=ASGITransport(app=app),
                base_url="http://test",
                headers={"Authorization": f"Bearer {token_u2}"},
            ) as ac:
                cats_resp = await ac.get("/api/v1/categories/")
                assert cats_resp.status_code == 200
                cats = cats_resp.json()
                assert len(cats) == 1
                assert cats[0]["id"] == str(u2_tx.category_id)
                assert cats[0]["name"] == "Dining & Cafes"

                drill_resp = await ac.get(
                    "/api/v1/analytics/category-drill",
                    params={"category_id": str(u2_tx.category_id), "range": "all"},
                )
                assert drill_resp.status_code == 200
                assert drill_resp.json()["transaction_count"] == 1
        finally:
            app.dependency_overrides.clear()

    await v2_engine.dispose()
