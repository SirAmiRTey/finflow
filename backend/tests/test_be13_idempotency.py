from datetime import date, datetime, timedelta, timezone
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.security import create_access_token, get_password_hash
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.debt import DebtLoan
from backend.app.models.idempotency_key import IdempotencyKey
from backend.app.models.transaction import Transaction
from backend.app.models.user import User
from backend.app.services.seed import seed_user_defaults
from backend.app.services.sms_parser import ParsedSMSResult

SMS_WITH_REF = (
    "بانک ملت\n"
    "برداشت: 500,000 ریال\n"
    "کارت: 610433******1234\n"
    "مانده: 10,000,000 ریال\n"
    "پیگیری: 987654321"
)
SMS_NO_REF = (
    "بانک ملت\n"
    "برداشت: 250,000 ریال\n"
    "کارت: 610433******1234\n"
    "مانده: 9,750,000 ریال"
)


async def _setup_accounts_and_category(
    db_session: AsyncSession,
    user: User,
    initial_bank_balance: int = 10_000_000,
) -> tuple[Account, Account, Category]:
    bank = Account(
        user_id=user.id,
        name="Mellat Checking",
        account_type="ASSET",
        subtype="bank",
        bank_name="MELLAT",
        card_last_4="1234",
        balance_cached=initial_bank_balance,
        is_active=True,
    )
    expense_acc = Account(
        user_id=user.id,
        name="Groceries Ledger",
        account_type="EXPENSE",
        subtype="expense_category",
        balance_cached=0,
        is_active=True,
    )
    cat = (
        await db_session.execute(
            select(Category).where(
                Category.type == "EXPENSE",
                (Category.user_id == user.id) | (Category.user_id.is_(None)),
            )
        )
    ).scalars().first()
    if cat is None:
        cat = Category(
            user_id=user.id,
            name="Test Expense",
            slug="test_expense",
            type="EXPENSE",
            is_system=False,
        )
        db_session.add(cat)
    db_session.add_all([bank, expense_acc])
    await db_session.commit()
    await db_session.refresh(bank)
    await db_session.refresh(expense_acc)
    await db_session.refresh(cat)
    return bank, expense_acc, cat


async def _count_user_txs(db_session: AsyncSession, user_id: uuid.UUID) -> int:
    return int(
        (
            await db_session.execute(
                select(func.count(Transaction.id)).where(Transaction.user_id == user_id)
            )
        ).scalar_one()
    )


async def _get_balance(db_session: AsyncSession, account_id: uuid.UUID) -> int:
    return int(
        (
            await db_session.execute(
                select(Account.balance_cached).where(Account.id == account_id)
            )
        ).scalar_one()
    )


@pytest.mark.asyncio
async def test_idempotency_replay_all_six_endpoints(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    bank, expense_acc, cat = await _setup_accounts_and_category(db_session, test_user, 20_000_000)

    # 1. POST /api/v1/transactions/quick-entry (50 kToman = 500,000 IRR)
    qe_payload = {
        "amount_ktoman": 50,
        "type": "EXPENSE",
        "account_id": str(bank.id),
        "category_id": str(cat.id),
        "description": "Quick coffee",
        "date": "2026-01-10",
    }
    r1 = await client.post(
        "/api/v1/transactions/quick-entry",
        json=qe_payload,
        headers={"Idempotency-Key": "qe-key-1"},
    )
    r2 = await client.post(
        "/api/v1/transactions/quick-entry",
        json=qe_payload,
        headers={"Idempotency-Key": "qe-key-1"},
    )
    assert r1.status_code == 201, r1.text
    assert r2.status_code == 201, r2.text
    assert r1.headers.get("X-Idempotent-Replayed") is None
    assert r2.headers.get("X-Idempotent-Replayed") == "true"
    assert r1.json() == r2.json()
    assert await _count_user_txs(db_session, test_user.id) == 1
    assert await _get_balance(db_session, bank.id) == 19_500_000

    # 2. POST /api/v1/transactions/ (manual balanced entry, 300,000 IRR)
    tx_payload = {
        "transaction_date": "2026-01-10",
        "description": "Manual entry",
        "category_id": str(cat.id),
        "entries": [
            {"account_id": str(expense_acc.id), "entry_type": "DEBIT", "amount_irr": 300_000},
            {"account_id": str(bank.id), "entry_type": "CREDIT", "amount_irr": 300_000},
        ],
    }
    m1 = await client.post(
        "/api/v1/transactions/",
        json=tx_payload,
        headers={"Idempotency-Key": "manual-key-1"},
    )
    m2 = await client.post(
        "/api/v1/transactions/",
        json=tx_payload,
        headers={"Idempotency-Key": "manual-key-1"},
    )
    assert m1.status_code == 201, m1.text
    assert m2.status_code == 201, m2.text
    assert m2.headers.get("X-Idempotent-Replayed") == "true"
    assert m1.json() == m2.json()
    assert await _count_user_txs(db_session, test_user.id) == 2
    assert await _get_balance(db_session, bank.id) == 19_200_000

    # 3. POST /api/v1/debts/ (RECEIVABLE CASH_OUTFLOW, 100 kToman = 1,000,000 IRR)
    debt_payload = {
        "contact_name": "Ali",
        "type": "RECEIVABLE",
        "origin_type": "CASH_OUTFLOW",
        "amount_ktoman": 100,
        "bank_account_id": str(bank.id),
        "notes": "Loan to Ali",
    }
    d1 = await client.post(
        "/api/v1/debts/",
        json=debt_payload,
        headers={"Idempotency-Key": "debt-create-1"},
    )
    d2 = await client.post(
        "/api/v1/debts/",
        json=debt_payload,
        headers={"Idempotency-Key": "debt-create-1"},
    )
    assert d1.status_code == 201, d1.text
    assert d2.status_code == 201, d2.text
    assert d2.headers.get("X-Idempotent-Replayed") == "true"
    assert d1.json() == d2.json()
    debt_id = d1.json()["id"]
    assert await _count_user_txs(db_session, test_user.id) == 3
    assert await _get_balance(db_session, bank.id) == 18_200_000

    # 4. POST /api/v1/debts/{id}/topup (20 kToman = 200,000 IRR, status 200)
    topup_payload = {
        "additional_amount_ktoman": 20,
        "bank_account_id": str(bank.id),
        "notes": "Topup",
    }
    t1 = await client.post(
        f"/api/v1/debts/{debt_id}/topup",
        json=topup_payload,
        headers={"Idempotency-Key": "debt-topup-1"},
    )
    t2 = await client.post(
        f"/api/v1/debts/{debt_id}/topup",
        json=topup_payload,
        headers={"Idempotency-Key": "debt-topup-1"},
    )
    assert t1.status_code == 200, t1.text
    assert t2.status_code == 200, t2.text
    assert t2.headers.get("X-Idempotent-Replayed") == "true"
    assert t1.json() == t2.json()
    assert await _count_user_txs(db_session, test_user.id) == 4
    assert await _get_balance(db_session, bank.id) == 18_000_000

    # 5. POST /api/v1/debts/{id}/settle (40 kToman = 400,000 IRR back to bank)
    settle_payload = {
        "amount_ktoman": 40,
        "bank_account_id": str(bank.id),
        "settlement_date": "2026-01-11",
        "notes": "Partial repayment",
    }
    s1 = await client.post(
        f"/api/v1/debts/{debt_id}/settle",
        json=settle_payload,
        headers={"Idempotency-Key": "debt-settle-1"},
    )
    s2 = await client.post(
        f"/api/v1/debts/{debt_id}/settle",
        json=settle_payload,
        headers={"Idempotency-Key": "debt-settle-1"},
    )
    assert s1.status_code == 201, s1.text
    assert s2.status_code == 201, s2.text
    assert s2.headers.get("X-Idempotent-Replayed") == "true"
    assert s1.json() == s2.json()
    assert await _count_user_txs(db_session, test_user.id) == 5
    assert await _get_balance(db_session, bank.id) == 18_400_000

    # 6. POST /api/v1/sms/parse-and-create (500,000 IRR debit)
    sms_payload = {"raw_sms": SMS_WITH_REF, "account_id": str(bank.id)}
    sm1 = await client.post(
        "/api/v1/sms/parse-and-create",
        json=sms_payload,
        headers={"Idempotency-Key": "sms-key-1"},
    )
    sm2 = await client.post(
        "/api/v1/sms/parse-and-create",
        json=sms_payload,
        headers={"Idempotency-Key": "sms-key-1"},
    )
    assert sm1.status_code == 201, sm1.text
    assert sm2.status_code == 201, sm2.text
    assert sm2.headers.get("X-Idempotent-Replayed") == "true"
    assert sm1.json() == sm2.json()
    assert await _count_user_txs(db_session, test_user.id) == 6
    assert await _get_balance(db_session, bank.id) == 17_900_000


@pytest.mark.asyncio
async def test_idempotency_mismatch_path_param_bad_key_and_inflight(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    user_id = test_user.id
    bank, _, cat = await _setup_accounts_and_category(db_session, test_user)
    bank_id, cat_id = bank.id, cat.id

    # Bad keys -> 400
    base_payload = {
        "amount_ktoman": 10,
        "type": "EXPENSE",
        "account_id": str(bank_id),
        "category_id": str(cat_id),
        "description": "Bad key check",
    }
    for bad_key in ("", "   ", "k" * 129):
        res = await client.post(
            "/api/v1/transactions/quick-entry",
            json=base_payload,
            headers={"Idempotency-Key": bad_key},
        )
        assert res.status_code == 400, f"expected 400 for key len={len(bad_key)}"
    assert await _count_user_txs(db_session, user_id) == 0

    # First call succeeds
    ok = await client.post(
        "/api/v1/transactions/quick-entry",
        json=base_payload,
        headers={"Idempotency-Key": "mismatch-key"},
    )
    assert ok.status_code == 201

    # Different body with same key -> 409
    mismatch = await client.post(
        "/api/v1/transactions/quick-entry",
        json={**base_payload, "amount_ktoman": 25},
        headers={"Idempotency-Key": "mismatch-key"},
    )
    assert mismatch.status_code == 409
    assert await _count_user_txs(db_session, user_id) == 1

    # Path param mismatch on /debts/{id}/topup and /settle -> 409
    d_a = (
        await client.post(
            "/api/v1/debts/",
            json={
                "contact_name": "A",
                "type": "RECEIVABLE",
                "origin_type": "CASH_OUTFLOW",
                "amount_ktoman": 50,
                "bank_account_id": str(bank_id),
            },
        )
    ).json()["id"]
    d_b = (
        await client.post(
            "/api/v1/debts/",
            json={
                "contact_name": "B",
                "type": "RECEIVABLE",
                "origin_type": "CASH_OUTFLOW",
                "amount_ktoman": 50,
                "bank_account_id": str(bank_id),
            },
        )
    ).json()["id"]

    topup_body = {"additional_amount_ktoman": 10, "bank_account_id": str(bank_id)}
    assert (
        await client.post(
            f"/api/v1/debts/{d_a}/topup",
            json=topup_body,
            headers={"Idempotency-Key": "shared-debt-key"},
        )
    ).status_code == 200
    assert (
        await client.post(
            f"/api/v1/debts/{d_b}/topup",
            json=topup_body,
            headers={"Idempotency-Key": "shared-debt-key"},
        )
    ).status_code == 409

    settle_body = {"amount_ktoman": 10, "bank_account_id": str(bank_id)}
    assert (
        await client.post(
            f"/api/v1/debts/{d_a}/settle",
            json=settle_body,
            headers={"Idempotency-Key": "shared-settle-key"},
        )
    ).status_code == 201
    assert (
        await client.post(
            f"/api/v1/debts/{d_b}/settle",
            json=settle_body,
            headers={"Idempotency-Key": "shared-settle-key"},
        )
    ).status_code == 409

    # In-flight conflict (status_code=None, non-expired) -> 409
    now = datetime.now(timezone.utc)
    db_session.add(
        IdempotencyKey(
            user_id=user_id,
            endpoint="POST /api/v1/transactions/quick-entry",
            key="inflight-key",
            request_hash="any-hash",
            status_code=None,
            response_body=None,
            created_at=now,
            expires_at=now + timedelta(hours=1),
        )
    )
    await db_session.commit()
    inflight_res = await client.post(
        "/api/v1/transactions/quick-entry",
        json=base_payload,
        headers={"Idempotency-Key": "inflight-key"},
    )
    assert inflight_res.status_code == 409


@pytest.mark.asyncio
async def test_idempotency_expired_reuse_early_rollback_and_omitted_header(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    bank, _, cat = await _setup_accounts_and_category(db_session, test_user)
    bank_id, cat_id = bank.id, cat.id
    payload = {
        "amount_ktoman": 10,
        "type": "EXPENSE",
        "account_id": str(bank_id),
        "category_id": str(cat_id),
        "description": "Reusable",
    }

    # Early HTTPException (400 invalid SMS) rolls back claim cleanly so same key can succeed later
    bad_sms = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": "not a valid bank sms", "account_id": str(bank_id)},
        headers={"Idempotency-Key": "rollback-key"},
    )
    assert bad_sms.status_code == 400
    assert (
        await db_session.execute(
            select(IdempotencyKey).where(IdempotencyKey.key == "rollback-key")
        )
    ).scalar_one_or_none() is None
    good_sms = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": SMS_NO_REF, "account_id": str(bank_id)},
        headers={"Idempotency-Key": "rollback-key"},
    )
    assert good_sms.status_code == 201, good_sms.text

    # Expired key reuse creates a new transaction instead of replaying
    r1 = await client.post(
        "/api/v1/transactions/quick-entry",
        json=payload,
        headers={"Idempotency-Key": "expire-key"},
    )
    assert r1.status_code == 201
    row = (
        await db_session.execute(
            select(IdempotencyKey).where(IdempotencyKey.key == "expire-key")
        )
    ).scalar_one()
    row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
    await db_session.commit()

    r2 = await client.post(
        "/api/v1/transactions/quick-entry",
        json=payload,
        headers={"Idempotency-Key": "expire-key"},
    )
    assert r2.status_code == 201
    assert r2.headers.get("X-Idempotent-Replayed") is None
    assert r2.json()["id"] != r1.json()["id"]

    # Omitted Idempotency-Key stays backwards-compatible (creates separate transactions)
    o1 = await client.post("/api/v1/transactions/quick-entry", json=payload)
    o2 = await client.post("/api/v1/transactions/quick-entry", json=payload)
    assert o1.status_code == 201
    assert o2.status_code == 201
    assert o1.json()["id"] != o2.json()["id"]


@pytest.mark.asyncio
async def test_idempotency_cross_user_isolation(
    client: AsyncClient,
    unauth_client: AsyncClient,
    db_session: AsyncSession,
    test_user: User,
):
    bank1, _, cat1 = await _setup_accounts_and_category(db_session, test_user)

    user2 = User(
        username="otheruser",
        email="other@finflow.ir",
        hashed_password=get_password_hash("otherpass123"),
        full_name="کاربر دوم",
        currency_preference="k-toman",
    )
    db_session.add(user2)
    await db_session.flush()
    await seed_user_defaults(db_session, user2)
    await db_session.commit()
    await db_session.refresh(user2)
    bank2, _, cat2 = await _setup_accounts_and_category(db_session, user2)
    tok2 = create_access_token(subject=str(user2.id))

    r1 = await client.post(
        "/api/v1/transactions/quick-entry",
        json={
            "amount_ktoman": 15,
            "type": "EXPENSE",
            "account_id": str(bank1.id),
            "category_id": str(cat1.id),
            "description": "User 1 tx",
        },
        headers={"Idempotency-Key": "same-key-across-users"},
    )
    r2 = await unauth_client.post(
        "/api/v1/transactions/quick-entry",
        json={
            "amount_ktoman": 15,
            "type": "EXPENSE",
            "account_id": str(bank2.id),
            "category_id": str(cat2.id),
            "description": "User 2 tx",
        },
        headers={
            "Authorization": f"Bearer {tok2}",
            "Idempotency-Key": "same-key-across-users",
        },
    )
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r2.headers.get("X-Idempotent-Replayed") is None
    assert r1.json()["id"] != r2.json()["id"]


@pytest.mark.asyncio
async def test_duplicate_sms_and_manual_reference_number_constraints(
    client: AsyncClient, db_session: AsyncSession, test_user: User, monkeypatch
):
    user_id = test_user.id
    bank, expense_acc, cat = await _setup_accounts_and_category(db_session, test_user, 10_000_000)
    bank_id, expense_acc_id, cat_id = bank.id, expense_acc.id, cat.id

    # First SMS with reference_number -> 201
    first = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": SMS_WITH_REF, "account_id": str(bank_id)},
        headers={"Idempotency-Key": "sms-first"},
    )
    assert first.status_code == 201, first.text
    assert first.json()["reference_number"] == "987654321"
    assert await _get_balance(db_session, bank_id) == 9_500_000

    # Duplicate SMS with NO idempotency key -> 409, no 2nd tx or balance change
    dup_no_key = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": SMS_WITH_REF, "account_id": str(bank_id)},
    )
    assert dup_no_key.status_code == 409, dup_no_key.text
    assert await _count_user_txs(db_session, user_id) == 1
    assert await _get_balance(db_session, bank_id) == 9_500_000

    # Duplicate SMS with DIFFERENT idempotency key -> 409 and claim rolled back
    dup_diff_key = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": SMS_WITH_REF, "account_id": str(bank_id)},
        headers={"Idempotency-Key": "sms-different-key"},
    )
    assert dup_diff_key.status_code == 409, dup_diff_key.text
    assert (
        await db_session.execute(
            select(IdempotencyKey).where(IdempotencyKey.key == "sms-different-key")
        )
    ).scalar_one_or_none() is None
    assert await _count_user_txs(db_session, user_id) == 1

    # Multiple SMS without reference_number (None) are allowed
    nr1 = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": SMS_NO_REF, "account_id": str(bank_id)},
    )
    nr2 = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": SMS_NO_REF, "account_id": str(bank_id)},
    )
    assert nr1.status_code == 201 and nr2.status_code == 201
    assert nr1.json()["reference_number"] is None
    assert nr2.json()["reference_number"] is None

    # Whitespace-only SMS reference_number normalized to None -> multiple allowed
    import backend.app.api.v1.sms as sms_mod

    monkeypatch.setattr(
        sms_mod,
        "parse_bank_sms",
        lambda _raw: ParsedSMSResult(
            bank="MELLAT",
            transaction_type="DEBIT",
            amount_irr=100_000,
            amount_ktoman=10.0,
            jalali_date="1404/10/20",
            jalali_year=1404,
            jalali_month=10,
            jalali_day=20,
            gregorian_date=date(2026, 1, 10),
            reference_number="   ",
            detected_category_slug="other",
            description="Blank ref SMS",
            is_valid=True,
        ),
    )
    br1 = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": "dummy sms 1", "account_id": str(bank_id)},
    )
    br2 = await client.post(
        "/api/v1/sms/parse-and-create",
        json={"raw_sms": "dummy sms 2", "account_id": str(bank_id)},
    )
    assert br1.status_code == 201 and br2.status_code == 201
    assert br1.json()["reference_number"] is None
    assert br2.json()["reference_number"] is None

    # Manual entries: duplicate ref -> 409; multiple None / blank refs -> 201 stored as None
    def _manual_body(ref):
        return {
            "transaction_date": "2026-01-10",
            "description": "Manual ref check",
            "category_id": str(cat_id),
            "reference_number": ref,
            "entries": [
                {"account_id": str(expense_acc_id), "entry_type": "DEBIT", "amount_irr": 50_000},
                {"account_id": str(bank_id), "entry_type": "CREDIT", "amount_irr": 50_000},
            ],
        }

    assert (await client.post("/api/v1/transactions/", json=_manual_body("REF-001"))).status_code == 201
    assert (await client.post("/api/v1/transactions/", json=_manual_body("REF-001"))).status_code == 409
    mb1 = await client.post("/api/v1/transactions/", json=_manual_body("   "))
    mb2 = await client.post("/api/v1/transactions/", json=_manual_body(""))
    mb3 = await client.post("/api/v1/transactions/", json=_manual_body(None))
    assert mb1.status_code == 201 and mb1.json()["reference_number"] is None
    assert mb2.status_code == 201 and mb2.json()["reference_number"] is None
    assert mb3.status_code == 201 and mb3.json()["reference_number"] is None


def test_alembic_0005_idempotency_and_sms_unique_roundtrip(tmp_path: Path):
    db_file = tmp_path / "alembic_0005_test.db"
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

    # Upgrade to 0004 and insert blank/whitespace reference_number rows
    _run_alembic("upgrade", "0004_add_refresh_tokens")
    conn = sqlite3.connect(str(db_file))
    try:
        uid = uuid.uuid4().hex
        conn.execute(
            "INSERT INTO users (id, username, email, hashed_password, full_name, currency_preference, is_active, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (uid, "miguser", "mig@finflow.ir", "hash", "Mig", "k-toman", 1, "2026-01-01T00:00:00"),
        )
        for i, ref in enumerate(("   ", "")):
            conn.execute(
                "INSERT INTO transactions "
                "(id, user_id, transaction_date, jalali_date, jalali_year, jalali_month, jalali_day, "
                "reference_number, source, status, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    uuid.uuid4().hex,
                    uid,
                    "2026-01-01",
                    "1404/10/11",
                    1404,
                    10,
                    11,
                    ref,
                    "SMS_PARSER",
                    "POSTED",
                    f"2026-01-01T00:00:0{i}",
                    f"2026-01-01T00:00:0{i}",
                ),
            )
        conn.commit()
    finally:
        conn.close()

    # Upgrade to head (0005)
    _run_alembic("upgrade", "head")
    conn = sqlite3.connect(str(db_file))
    try:
        tables = {
            row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        assert "idempotency_keys" in tables

        idemp_indexes = {
            row[1] for row in conn.execute("PRAGMA index_list('idempotency_keys')").fetchall()
        }
        assert "ix_idempotency_keys_expires_at" in idemp_indexes

        tx_indexes = {
            row[1] for row in conn.execute("PRAGMA index_list('transactions')").fetchall()
        }
        assert "uq_transactions_user_source_ref" in tx_indexes

        idx_sql = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='index' AND name='uq_transactions_user_source_ref'"
        ).fetchone()[0]
        assert "WHERE" in idx_sql.upper()
        assert "reference_number IS NOT NULL" in idx_sql

        refs = [row[0] for row in conn.execute("SELECT reference_number FROM transactions").fetchall()]
        assert refs == [None, None]
    finally:
        conn.close()

    # Downgrade cleanly back to 0004
    _run_alembic("downgrade", "0004_add_refresh_tokens")
    conn = sqlite3.connect(str(db_file))
    try:
        tables = {
            row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        assert "idempotency_keys" not in tables
        tx_indexes = {
            row[1] for row in conn.execute("PRAGMA index_list('transactions')").fetchall()
        }
        assert "uq_transactions_user_source_ref" not in tx_indexes
    finally:
        conn.close()
