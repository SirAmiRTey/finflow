import uuid
from datetime import timedelta
import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import Settings, DEFAULT_INSECURE_SECRET
from backend.app.core.security import create_access_token, get_password_hash
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.transaction import Transaction
from backend.app.models.user import User
from backend.app.services.currency import ktoman_to_rials
from backend.app.services.debt_service import DebtService
from backend.app.services.ledger_engine import LedgerEngine


# ---------------------------------------------------------------------------
# 1. Config & Validator Hardening
# ---------------------------------------------------------------------------

def test_config_validators_reject_wildcard_cors_and_insecure_prod_secret():
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            SECRET_KEY="x" * 40,
            BACKEND_CORS_ORIGINS=["http://localhost:5173", "*"],
        )

    # In non-production, wildcard '*' is stripped with a warning and never reaches CORSMiddleware
    with pytest.warns(UserWarning):
        dev_cfg = Settings(
            _env_file=None,
            ENVIRONMENT="development",
            BACKEND_CORS_ORIGINS=["http://localhost:5173", "*"],
        )
    assert dev_cfg.BACKEND_CORS_ORIGINS == ["http://localhost:5173"]

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            SECRET_KEY=DEFAULT_INSECURE_SECRET,
            BACKEND_CORS_ORIGINS=["https://finflow.noxt.ir"],
        )

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            SECRET_KEY="too-short",
            BACKEND_CORS_ORIGINS=["https://finflow.noxt.ir"],
        )

    valid_prod = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        SECRET_KEY="x" * 40,
        BACKEND_CORS_ORIGINS=["https://finflow.noxt.ir"],
    )
    assert valid_prod.ENVIRONMENT == "production"
    assert valid_prod.ALLOW_DEMO_AUTH_FALLBACK is False
    assert valid_prod.SEED_DEMO_DATA is False


# ---------------------------------------------------------------------------
# 2. Strict 401 Auth Enforcement & Login/Register Flows
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_unauthenticated_and_invalid_tokens_return_401(
    unauth_client: AsyncClient, db_session: AsyncSession, test_user: User
):
    # Missing token on protected endpoints -> 401 with WWW-Authenticate: Bearer
    for path in ("/api/v1/auth/me", "/api/v1/accounts/", "/api/v1/transactions/"):
        res = await unauth_client.get(path)
        assert res.status_code == 401
        assert res.headers.get("www-authenticate") == "Bearer"

    # Malformed token -> 401
    res_bad = await unauth_client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"}
    )
    assert res_bad.status_code == 401

    # Expired token -> 401
    expired_tok = create_access_token(
        subject=str(test_user.id), expires_delta=timedelta(minutes=-5)
    )
    res_exp = await unauth_client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_tok}"}
    )
    assert res_exp.status_code == 401

    # Inactive user with otherwise valid token -> 401
    test_user.is_active = False
    await db_session.commit()
    valid_tok = create_access_token(subject=str(test_user.id))
    res_inactive = await unauth_client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {valid_tok}"}
    )
    assert res_inactive.status_code == 401


@pytest.mark.asyncio
async def test_register_and_login_by_email_or_username(
    unauth_client: AsyncClient, db_session: AsyncSession
):
    # Register without username (auto-derived from email)
    reg_res = await unauth_client.post(
        "/api/v1/auth/register",
        json={
            "email": "  NewUser@FinFlow.IR ",
            "password": "StrongPassword123!",
            "full_name": "کاربر جدید",
        },
    )
    assert reg_res.status_code == 201, reg_res.text
    reg_data = reg_res.json()
    assert reg_data["token_type"] == "bearer"
    assert reg_data["access_token"]
    assert reg_data["user"]["email"] == "newuser@finflow.ir"
    assert reg_data["user"]["username"] == "newuser"
    assert reg_data["user"]["is_active"] is True

    # Verify per-user seeded categories have is_system=False
    cats = (
        await db_session.execute(
            select(Category).where(Category.user_id == uuid.UUID(reg_data["user"]["id"]))
        )
    ).scalars().all()
    assert len(cats) > 0
    assert all(c.is_system is False for c in cats)

    # Login via /auth/login/json with email (mixed case & spaces)
    login_email_res = await unauth_client.post(
        "/api/v1/auth/login/json",
        json={"email": " NEWUSER@FINFLOW.IR ", "password": "StrongPassword123!"},
    )
    assert login_email_res.status_code == 200
    assert login_email_res.json()["user"]["email"] == "newuser@finflow.ir"

    # Login via /auth/login/json with username
    login_user_res = await unauth_client.post(
        "/api/v1/auth/login/json",
        json={"username": "newuser", "password": "StrongPassword123!"},
    )
    assert login_user_res.status_code == 200
    assert login_user_res.json()["access_token"]

    # Login via /auth/token with email as username
    token_res = await unauth_client.post(
        "/api/v1/auth/token",
        json={"username": "newuser@finflow.ir", "password": "StrongPassword123!"},
    )
    assert token_res.status_code == 200
    tok = token_res.json()["access_token"]

    me_res = await unauth_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"})
    assert me_res.status_code == 200
    assert me_res.json()["username"] == "newuser"

    # Deactivate user -> login/json & token must reject with 401
    user_row = (
        await db_session.execute(select(User).where(User.email == "newuser@finflow.ir"))
    ).scalar_one()
    user_row.is_active = False
    await db_session.commit()

    deact_res = await unauth_client.post(
        "/api/v1/auth/login/json",
        json={"email": "newuser@finflow.ir", "password": "StrongPassword123!"},
    )
    assert deact_res.status_code == 401


# ---------------------------------------------------------------------------
# 3. LedgerEntryRead & Atomic PATCH /api/v1/transactions/{tx_id}
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_patch_transaction_atomic_reversal_and_ledger_entry_metadata(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    accounts = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "ASSET")
        )
    ).scalars().all()
    bank1, bank2 = accounts[0], accounts[1]
    b1_init, b2_init = bank1.balance_cached, bank2.balance_cached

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

    # Create EXPENSE of 100 k-Toman on bank1
    create_res = await client.post(
        "/api/v1/transactions/quick-entry",
        json={
            "amount_ktoman": 100.0,
            "type": "EXPENSE",
            "account_id": str(bank1.id),
            "category_id": str(cat_groceries.id),
            "description": "خرید اولیه",
            "date": "1403/08/10",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    tx_id = created["id"]

    # LedgerEntryRead exposes account_type and account_subtype
    assert all("account_type" in e and "account_subtype" in e for e in created["entries"])
    assert any(e["account_type"] == "ASSET" and e["account_subtype"] == "BANK" for e in created["entries"])
    assert any(e["account_type"] == "EXPENSE" for e in created["entries"])

    # PATCH 1: Move EXPENSE to bank2, change amount to 250 k-Toman, category to dining, date to 1403/08/15
    patch1 = await client.patch(
        f"/api/v1/transactions/{tx_id}",
        json={
            "type": "EXPENSE",
            "amount_ktoman": 250.0,
            "account_id": str(bank2.id),
            "category_id": str(cat_dining.id),
            "description": "شام ویرایش شده",
            "date": "1403/08/15",
        },
    )
    assert patch1.status_code == 200, patch1.text
    p1_data = patch1.json()
    assert p1_data["amount_irr"] == 2_500_000
    assert p1_data["jalali_date"] == "1403/08/15"
    assert p1_data["jalali_day"] == 15
    assert p1_data["category_id"] == str(cat_dining.id)
    assert p1_data["description"] == "شام ویرایش شده"

    await db_session.refresh(bank1)
    await db_session.refresh(bank2)
    assert bank1.balance_cached == b1_init
    assert bank2.balance_cached == b2_init - 2_500_000

    # PATCH 2: Convert EXPENSE -> TRANSFER (bank1 -> bank2, 300 k-Toman)
    patch2 = await client.patch(
        f"/api/v1/transactions/{tx_id}",
        json={
            "type": "TRANSFER",
            "amount_ktoman": 300.0,
            "account_id": str(bank1.id),
            "to_account_id": str(bank2.id),
            "description": "انتقال به بلو",
        },
    )
    assert patch2.status_code == 200, patch2.text
    p2_data = patch2.json()
    assert p2_data["category_id"] is None
    assert p2_data["amount_irr"] == 3_000_000

    await db_session.refresh(bank1)
    await db_session.refresh(bank2)
    assert bank1.balance_cached == b1_init - 3_000_000
    assert bank2.balance_cached == b2_init + 3_000_000

    # PATCH 3: Convert TRANSFER -> INCOME (400 k-Toman into bank1)
    patch3 = await client.patch(
        f"/api/v1/transactions/{tx_id}",
        json={
            "type": "INCOME",
            "amount_ktoman": 400.0,
            "account_id": str(bank1.id),
            "category_id": str(cat_salary.id),
            "description": "درآمد اصلاح‌شده",
        },
    )
    assert patch3.status_code == 200, patch3.text
    await db_session.refresh(bank1)
    await db_session.refresh(bank2)
    assert bank1.balance_cached == b1_init + 4_000_000
    assert bank2.balance_cached == b2_init

    # Verify list_transactions with account_id returns distinct rows
    list_res = await client.get(f"/api/v1/transactions/?account_id={bank1.id}")
    assert list_res.status_code == 200
    ids = [t["id"] for t in list_res.json()]
    assert len(ids) == len(set(ids))

    # Balance sheet & ledger/verify remain 100% consistent
    verify_res = await client.post("/api/v1/ledger/verify")
    assert verify_res.status_code == 200
    assert verify_res.json()["is_valid"] is True

    sheet = await LedgerEngine.compute_balance_sheet(db_session, test_user.id)
    assert sheet["is_balanced"] is True


@pytest.mark.asyncio
async def test_patch_rejects_voided_debt_settlement_and_structural_transactions(
    client: AsyncClient, db_session: AsyncSession, test_user: User
):
    bank = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.bank_name == "PASARGAD")
        )
    ).scalar_one()

    # 1. VOIDED transaction cannot be patched
    tx_void = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=test_user.id,
        amount_irr=ktoman_to_rials(50.0),
        bank_account_id=bank.id,
        category=(
            await db_session.execute(
                select(Category).where(Category.user_id == test_user.id, Category.slug == "other")
            )
        ).scalar_one(),
        description="تراکنش باطل",
    )
    tx_void.status = "VOIDED"
    await db_session.commit()

    res_void = await client.patch(f"/api/v1/transactions/{tx_void.id}", json={"description": "edit"})
    assert res_void.status_code == 400

    # VOIDED transactions must not appear in list_transactions
    list_res = await client.get("/api/v1/transactions/")
    assert all(t["id"] != str(tx_void.id) for t in list_res.json())

    # 2. Debt creation (touches loan_receivable) and DebtSettlement cannot be patched
    debt = await DebtService.create_debt(
        session=db_session,
        user_id=test_user.id,
        contact_name="سارا",
        debt_type="RECEIVABLE",
        total_amount_irr=ktoman_to_rials(200.0),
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

    # Settlement tx
    res_settle = await client.patch(
        f"/api/v1/transactions/{settlement.transaction_id}",
        json={"description": "tamper"},
    )
    assert res_settle.status_code == 400

    # Loan creation tx (touches loan_receivable)
    loan_tx = (
        await db_session.execute(
            select(Transaction).where(
                Transaction.user_id == test_user.id,
                Transaction.id != tx_void.id,
                Transaction.id != settlement.transaction_id,
            )
        )
    ).scalars().first()
    res_loan = await client.patch(
        f"/api/v1/transactions/{loan_tx.id}",
        json={"description": "tamper loan"},
    )
    assert res_loan.status_code == 400

    # 3. EQUITY transaction cannot be patched
    eq_acc = (
        await db_session.execute(
            select(Account).where(Account.user_id == test_user.id, Account.account_type == "EQUITY")
        )
    ).scalar_one()
    from datetime import date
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
    res_eq = await client.patch(f"/api/v1/transactions/{eq_tx.id}", json={"description": "tamper eq"})
    assert res_eq.status_code == 400


# ---------------------------------------------------------------------------
# 4. Multi-Tenant Category Isolation & IDOR Prevention
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_category_isolation_and_idor_prevention(
    unauth_client: AsyncClient, db_session: AsyncSession
):
    # Register User A and User B
    res_a = await unauth_client.post(
        "/api/v1/auth/register",
        json={"email": "usera@finflow.ir", "password": "PasswordA123!"},
    )
    res_b = await unauth_client.post(
        "/api/v1/auth/register",
        json={"email": "userb@finflow.ir", "password": "PasswordB123!"},
    )
    assert res_a.status_code == 201 and res_b.status_code == 201
    tok_a = res_a.json()["access_token"]
    tok_b = res_b.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {tok_a}"}
    headers_b = {"Authorization": f"Bearer {tok_b}"}

    # User A creates a private category
    priv_cat_res = await unauth_client.post(
        "/api/v1/categories/",
        headers=headers_a,
        json={"name": "A Secret Cat", "slug": "a-secret", "type": "EXPENSE"},
    )
    assert priv_cat_res.status_code == 201
    priv_cat_id = priv_cat_res.json()["id"]

    # Add a genuine global system category (user_id=None, is_system=True)
    global_cat = Category(
        user_id=None,
        name="Global Charity",
        slug="global_charity",
        type="EXPENSE",
        is_system=True,
    )
    db_session.add(global_cat)
    await db_session.commit()

    # User B lists categories: must see own categories + global system category, NEVER User A's categories
    cats_b_res = await unauth_client.get("/api/v1/categories/", headers=headers_b)
    assert cats_b_res.status_code == 200
    cats_b_ids = {c["id"] for c in cats_b_res.json()}
    assert priv_cat_id not in cats_b_ids
    assert str(global_cat.id) in cats_b_ids

    # Get User B's bank account
    accs_b = (await unauth_client.get("/api/v1/accounts/", headers=headers_b)).json()
    bank_b_id = next(a["id"] for a in accs_b if a["account_type"] == "ASSET")

    # User B cannot use User A's category_id in quick-entry, budgets, sms/parse-and-create, or category-drill
    qe_idor = await unauth_client.post(
        "/api/v1/transactions/quick-entry",
        headers=headers_b,
        json={
            "amount_ktoman": 10.0,
            "type": "EXPENSE",
            "account_id": bank_b_id,
            "category_id": priv_cat_id,
            "description": "IDOR attempt",
        },
    )
    assert qe_idor.status_code == 404

    budget_idor = await unauth_client.post(
        "/api/v1/budgets/",
        headers=headers_b,
        json={
            "category_id": priv_cat_id,
            "jalali_year": 1403,
            "jalali_month": 8,
            "amount_ktoman": 500.0,
        },
    )
    assert budget_idor.status_code == 404

    sms_idor = await unauth_client.post(
        "/api/v1/sms/parse-and-create",
        headers=headers_b,
        json={
            "raw_sms": "بانک ملت\nبرداشت: ۵۰۰,۰۰۰ ریال\nمانده: ۱,۰۰۰,۰۰۰ ریال",
            "account_id": bank_b_id,
            "category_id": priv_cat_id,
        },
    )
    assert sms_idor.status_code == 404

    drill_idor = await unauth_client.get(
        f"/api/v1/analytics/category-drill?category_id={priv_cat_id}&year=1403&month=8",
        headers=headers_b,
    )
    assert drill_idor.status_code == 404
