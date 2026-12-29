import uuid
from datetime import timedelta
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.dialects import postgresql
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.security import create_access_token, get_password_hash
from backend.app.models.account import Account
from backend.app.models.alert import AlertState
from backend.app.models.budget import Budget
from backend.app.models.category import Category
from backend.app.models.debt import DebtLoan
from backend.app.models.user import User
from backend.app.services.currency import ktoman_to_rials
from backend.app.services.jalali import current_jalali, tehran_today
from backend.app.services.ledger_engine import LedgerEngine
from backend.app.services.seed import seed_user_defaults


async def _get_user_bank(db_session: AsyncSession, user_id: uuid.UUID) -> Account:
    res = await db_session.execute(
        select(Account).where(Account.user_id == user_id, Account.account_type == "ASSET")
    )
    return res.scalars().first()


async def _get_expense_category(
    db_session: AsyncSession, user_id: uuid.UUID, slug: str
) -> Category:
    res = await db_session.execute(
        select(Category).where(
            Category.user_id == user_id,
            Category.type == "EXPENSE",
            Category.slug == slug,
        )
    )
    cat = res.scalars().first()
    if cat:
        return cat
    cat = Category(
        user_id=user_id,
        name=f"دسته {slug}",
        slug=slug,
        type="EXPENSE",
        color="#38BDF8",
        is_system=False,
    )
    db_session.add(cat)
    await db_session.flush()
    return cat


async def _add_expense(
    db_session: AsyncSession,
    user_id: uuid.UUID,
    bank: Account,
    cat: Category,
    amount_irr: int,
    description: str,
    tx_date=None,
    status: str = "POSTED",
):
    tx = await LedgerEngine.create_quick_expense(
        session=db_session,
        user_id=user_id,
        amount_irr=amount_irr,
        bank_account_id=bank.id,
        category=cat,
        description=description,
        tx_date=tx_date or tehran_today(),
    )
    if status != "POSTED":
        tx.status = status
        await db_session.flush()
    return tx


def _make_debt(
    user_id: uuid.UUID,
    account_id: uuid.UUID,
    contact_name: str,
    due_date,
    *,
    debt_type: str = "PAYABLE",
    status: str = "ACTIVE",
    total_amount: int = 1_000_000,
    remaining_amount: int = 1_000_000,
) -> DebtLoan:
    return DebtLoan(
        user_id=user_id,
        contact_name=contact_name,
        type=debt_type,
        total_amount=total_amount,
        remaining_amount=remaining_amount,
        account_id=account_id,
        origin_type="CASH_OUTFLOW",
        due_date=due_date,
        status=status,
    )


@pytest.mark.asyncio
async def test_alerts_require_authentication(unauth_client: AsyncClient):
    r_get = await unauth_client.get("/api/v1/alerts/")
    assert r_get.status_code == 401

    sample_key = f"outlier:{uuid.uuid4()}"
    r_state = await unauth_client.post(
        "/api/v1/alerts/state", json={"alert_key": sample_key, "state": "READ"}
    )
    assert r_state.status_code == 401

    r_mark = await unauth_client.post("/api/v1/alerts/mark-all-read")
    assert r_mark.status_code == 401


@pytest.mark.asyncio
async def test_budget_thresholds_zero_voided_and_no_duplicate(
    db_session: AsyncSession, client: AsyncClient, test_user: User
):
    cur_y, cur_m, _, _ = current_jalali()
    bank = await _get_user_bank(db_session, test_user.id)

    cat_79 = await _get_expense_category(db_session, test_user.id, "cat-79")
    cat_80 = await _get_expense_category(db_session, test_user.id, "cat-80")
    cat_100 = await _get_expense_category(db_session, test_user.id, "cat-100")
    cat_zero = await _get_expense_category(db_session, test_user.id, "cat-zero")
    cat_void = await _get_expense_category(db_session, test_user.id, "cat-void")
    cat_int = await _get_expense_category(db_session, test_user.id, "cat-int")

    db_session.add_all(
        [
            Budget(user_id=test_user.id, category_id=cat_79.id, jalali_year=cur_y, jalali_month=cur_m, amount=100_000),
            Budget(user_id=test_user.id, category_id=cat_80.id, jalali_year=cur_y, jalali_month=cur_m, amount=100_000),
            Budget(user_id=test_user.id, category_id=cat_100.id, jalali_year=cur_y, jalali_month=cur_m, amount=100_000),
            Budget(user_id=test_user.id, category_id=cat_zero.id, jalali_year=cur_y, jalali_month=cur_m, amount=0),
            Budget(user_id=test_user.id, category_id=cat_void.id, jalali_year=cur_y, jalali_month=cur_m, amount=100_000),
            Budget(user_id=test_user.id, category_id=cat_int.id, jalali_year=cur_y, jalali_month=cur_m, amount=100_001),
        ]
    )
    await db_session.flush()

    await _add_expense(db_session, test_user.id, bank, cat_79, 79_000, "exp-79")
    await _add_expense(db_session, test_user.id, bank, cat_80, 80_000, "exp-80")
    await _add_expense(db_session, test_user.id, bank, cat_100, 100_000, "exp-100")
    await _add_expense(db_session, test_user.id, bank, cat_zero, 50_000, "exp-zero")
    await _add_expense(db_session, test_user.id, bank, cat_void, 120_000, "exp-void", status="VOIDED")
    # 80_000 / 100_001 => 8_000_000 < 8_000_080 (strict integer math: below 80%)
    await _add_expense(db_session, test_user.id, bank, cat_int, 80_000, "exp-int-below-80")
    await db_session.commit()

    resp = await client.get("/api/v1/alerts/")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_count"] == len(data["alerts"])
    assert data["unread_count"] == data["total_count"]

    budget_alerts = [a for a in data["alerts"] if a["type"].startswith("BUDGET_")]
    by_entity = {}
    for a in budget_alerts:
        by_entity.setdefault(a["entity_id"], []).append(a)

    # 79%, zero, voided, and integer 80000/100001 must emit NO budget alerts
    assert str(cat_79.id) not in by_entity
    assert str(cat_zero.id) not in by_entity
    assert str(cat_void.id) not in by_entity
    assert str(cat_int.id) not in by_entity

    # 80% emits BUDGET_WARNING only
    assert len(by_entity[str(cat_80.id)]) == 1
    w = by_entity[str(cat_80.id)][0]
    assert w["type"] == "BUDGET_WARNING"
    assert w["severity"] == "WARNING"
    assert w["target_tab"] == "budgets"
    assert w["alert_key"] == f"budget:{cat_80.id}:{cur_y:04d}-{cur_m:02d}:warning"

    # 100% emits BUDGET_EXCEEDED only (never both warning and exceeded)
    assert len(by_entity[str(cat_100.id)]) == 1
    c = by_entity[str(cat_100.id)][0]
    assert c["type"] == "BUDGET_EXCEEDED"
    assert c["severity"] == "CRITICAL"
    assert c["target_tab"] == "budgets"
    assert c["alert_key"] == f"budget:{cat_100.id}:{cur_y:04d}-{cur_m:02d}:exceeded"


@pytest.mark.asyncio
async def test_debt_reminders_and_key_shift(
    db_session: AsyncSession, client: AsyncClient, test_user: User
):
    today = tehran_today()
    bank = await _get_user_bank(db_session, test_user.id)

    d_settled = _make_debt(test_user.id, bank.id, "Settled", today - timedelta(days=5), status="SETTLED", remaining_amount=0)
    d_zero_rem = _make_debt(test_user.id, bank.id, "ZeroRem", today - timedelta(days=2), status="ACTIVE", remaining_amount=0)
    d_null_due = _make_debt(test_user.id, bank.id, "NoDue", None)
    d_4d = _make_debt(test_user.id, bank.id, "FourDays", today + timedelta(days=4))
    d_3d = _make_debt(test_user.id, bank.id, "ThreeDays", today + timedelta(days=3))
    d_0d = _make_debt(test_user.id, bank.id, "Today", today, debt_type="RECEIVABLE")
    d_overdue = _make_debt(test_user.id, bank.id, "Overdue", today - timedelta(days=1))

    db_session.add_all([d_settled, d_zero_rem, d_null_due, d_4d, d_3d, d_0d, d_overdue])
    await db_session.commit()

    resp = await client.get("/api/v1/alerts/")
    assert resp.status_code == 200
    debt_alerts = {a["entity_id"]: a for a in resp.json()["alerts"] if a["type"].startswith("DEBT_")}

    assert str(d_settled.id) not in debt_alerts
    assert str(d_zero_rem.id) not in debt_alerts
    assert str(d_null_due.id) not in debt_alerts
    assert str(d_4d.id) not in debt_alerts

    a_3d = debt_alerts[str(d_3d.id)]
    assert a_3d["type"] == "DEBT_DUE_SOON"
    assert a_3d["severity"] == "WARNING"
    assert a_3d["alert_key"] == f"debt:{d_3d.id}:{(today + timedelta(days=3)).isoformat()}:due_soon"

    a_0d = debt_alerts[str(d_0d.id)]
    assert a_0d["type"] == "DEBT_DUE_SOON"
    assert a_0d["severity"] == "WARNING"
    assert a_0d["alert_key"] == f"debt:{d_0d.id}:{today.isoformat()}:due_soon"

    a_overdue = debt_alerts[str(d_overdue.id)]
    assert a_overdue["type"] == "DEBT_OVERDUE"
    assert a_overdue["severity"] == "CRITICAL"
    assert a_overdue["alert_key"] == f"debt:{d_overdue.id}:{(today - timedelta(days=1)).isoformat()}:overdue"

    # Key shift: dismiss d_3d under due_soon, then move due_date to yesterday (overdue)
    dismiss_resp = await client.post(
        "/api/v1/alerts/state", json={"alert_key": a_3d["alert_key"], "state": "DISMISSED"}
    )
    assert dismiss_resp.status_code == 200

    d_3d.due_date = today - timedelta(days=2)
    await db_session.commit()

    resp_after = await client.get("/api/v1/alerts/")
    assert resp_after.status_code == 200
    debt_alerts_after = {
        a["entity_id"]: a for a in resp_after.json()["alerts"] if a["type"].startswith("DEBT_")
    }
    assert str(d_3d.id) in debt_alerts_after
    shifted = debt_alerts_after[str(d_3d.id)]
    assert shifted["type"] == "DEBT_OVERDUE"
    assert shifted["state"] == "UNREAD"
    assert shifted["alert_key"] == f"debt:{d_3d.id}:{(today - timedelta(days=2)).isoformat()}:overdue"


@pytest.mark.asyncio
async def test_outlier_alerts_included_and_voided_excluded(
    db_session: AsyncSession, client: AsyncClient, test_user: User
):
    bank = await _get_user_bank(db_session, test_user.id)
    cat = await _get_expense_category(db_session, test_user.id, "groceries")

    for i in range(4):
        await _add_expense(db_session, test_user.id, bank, cat, ktoman_to_rials(100), f"small-{i}")
    spike = await _add_expense(db_session, test_user.id, bank, cat, ktoman_to_rials(1000), "laptop-repair")
    await _add_expense(
        db_session, test_user.id, bank, cat, ktoman_to_rials(5000), "voided-spike", status="VOIDED"
    )
    await db_session.commit()

    resp = await client.get("/api/v1/alerts/")
    assert resp.status_code == 200
    outlier_alerts = [a for a in resp.json()["alerts"] if a["type"] == "OUTLIER"]
    keys = [a["alert_key"] for a in outlier_alerts]
    assert f"outlier:{spike.id}" in keys
    spike_alert = next(a for a in outlier_alerts if a["alert_key"] == f"outlier:{spike.id}")
    assert spike_alert["severity"] == "WARNING"
    assert spike_alert["target_tab"] == "analytics"
    assert spike_alert["entity_id"] == str(spike.id)
    assert len(outlier_alerts) == 1


@pytest.mark.asyncio
async def test_state_persistence_and_mark_all_read_preserves_dismissed(
    db_session: AsyncSession, client: AsyncClient, test_user: User
):
    # Empty mark-all-read returns 200 cleanly
    r_empty = await client.post("/api/v1/alerts/mark-all-read")
    assert r_empty.status_code == 200
    assert r_empty.json() == {"marked_count": 0, "unread_count": 0}

    today = tehran_today()
    bank = await _get_user_bank(db_session, test_user.id)
    d1 = _make_debt(test_user.id, bank.id, "Alpha", today - timedelta(days=2))
    d2 = _make_debt(test_user.id, bank.id, "Beta", today + timedelta(days=1))
    d3 = _make_debt(test_user.id, bank.id, "Gamma", today + timedelta(days=2))
    db_session.add_all([d1, d2, d3])
    await db_session.commit()

    initial = (await client.get("/api/v1/alerts/")).json()
    assert initial["total_count"] == 3
    assert initial["unread_count"] == 3
    # Verify severity ordering: CRITICAL (overdue) comes before WARNING (due_soon)
    assert initial["alerts"][0]["severity"] == "CRITICAL"

    key_d1 = next(a["alert_key"] for a in initial["alerts"] if a["entity_id"] == str(d1.id))
    key_d2 = next(a["alert_key"] for a in initial["alerts"] if a["entity_id"] == str(d2.id))
    key_d3 = next(a["alert_key"] for a in initial["alerts"] if a["entity_id"] == str(d3.id))

    # Mark d1 READ (and repeat upsert idempotently)
    r_read1 = await client.post("/api/v1/alerts/state", json={"alert_key": key_d1, "state": "READ"})
    assert r_read1.status_code == 200
    assert r_read1.json()["state"] == "READ"
    r_read2 = await client.post("/api/v1/alerts/state", json={"alert_key": key_d1, "state": "READ"})
    assert r_read2.status_code == 200

    after_read = (await client.get("/api/v1/alerts/")).json()
    assert after_read["total_count"] == 3
    assert after_read["unread_count"] == 2
    assert next(a["state"] for a in after_read["alerts"] if a["alert_key"] == key_d1) == "READ"

    # Dismiss d2
    r_dis = await client.post("/api/v1/alerts/state", json={"alert_key": key_d2, "state": "DISMISSED"})
    assert r_dis.status_code == 200
    assert r_dis.json()["state"] == "DISMISSED"

    after_dismiss = (await client.get("/api/v1/alerts/")).json()
    assert after_dismiss["total_count"] == 2
    assert after_dismiss["unread_count"] == 1
    assert all(a["alert_key"] != key_d2 for a in after_dismiss["alerts"])

    # Mark all read -> marks only d3, preserves d2 DISMISSED
    r_mark = await client.post("/api/v1/alerts/mark-all-read")
    assert r_mark.status_code == 200
    assert r_mark.json() == {"marked_count": 1, "unread_count": 0}

    after_mark = (await client.get("/api/v1/alerts/")).json()
    assert after_mark["total_count"] == 2
    assert after_mark["unread_count"] == 0
    assert {a["alert_key"]: a["state"] for a in after_mark["alerts"]} == {
        key_d1: "READ",
        key_d3: "READ",
    }

    # Verify DB row for d2 is still DISMISSED
    d2_row = (
        await db_session.execute(
            select(AlertState).where(
                AlertState.user_id == test_user.id,
                AlertState.alert_key == key_d2,
            )
        )
    ).scalar_one()
    assert d2_row.state == "DISMISSED"

    # Calling mark-all-read again is a clean no-op
    r_mark_again = await client.post("/api/v1/alerts/mark-all-read")
    assert r_mark_again.status_code == 200
    assert r_mark_again.json() == {"marked_count": 0, "unread_count": 0}


@pytest.mark.asyncio
async def test_invalid_state_and_alert_key_return_422(client: AsyncClient):
    valid_uuid = str(uuid.uuid4())
    invalid_payloads = [
        {"alert_key": f"outlier:{valid_uuid}", "state": "UNREAD"},
        {"alert_key": f"outlier:{valid_uuid}", "state": "ARCHIVED"},
        {"alert_key": "", "state": "READ"},
        {"alert_key": f"outlier:{'a' * 120}", "state": "READ"},
        {"alert_key": f"unknown:{valid_uuid}", "state": "READ"},
        {"alert_key": "budget:not-a-uuid:1405-01:warning", "state": "READ"},
        {"alert_key": f"budget:{valid_uuid}:1405-13:warning", "state": "READ"},
        {"alert_key": f"debt:{valid_uuid}:2026-12-29:invalid", "state": "READ"},
        {"alert_key": f"outlier:{valid_uuid}\n", "state": "READ"},
    ]
    for payload in invalid_payloads:
        resp = await client.post("/api/v1/alerts/state", json=payload)
        assert resp.status_code == 422, f"Expected 422 for {payload}, got {resp.status_code}: {resp.text}"


@pytest.mark.asyncio
async def test_cross_user_isolation(
    db_session: AsyncSession, client: AsyncClient, test_user: User
):
    other_user = User(
        username="otheruser",
        email="other@finflow.ir",
        hashed_password=get_password_hash("otherpass123"),
        full_name="کاربر دیگر",
        currency_preference="k-toman",
    )
    db_session.add(other_user)
    await db_session.flush()
    await seed_user_defaults(db_session, other_user)

    today = tehran_today()
    bank_a = await _get_user_bank(db_session, test_user.id)
    debt_a = _make_debt(test_user.id, bank_a.id, "UserA Debt", today - timedelta(days=1))
    db_session.add(debt_a)
    await db_session.commit()

    alerts_a = (await client.get("/api/v1/alerts/")).json()
    assert alerts_a["total_count"] == 1
    key_a = alerts_a["alerts"][0]["alert_key"]

    other_token = create_access_token(subject=str(other_user.id))
    other_headers = {"Authorization": f"Bearer {other_token}"}

    # User B sees zero alerts
    alerts_b = (await client.get("/api/v1/alerts/", headers=other_headers)).json()
    assert alerts_b["total_count"] == 0
    assert alerts_b["unread_count"] == 0

    # User B dismissing User A's key does NOT affect User A
    r_b = await client.post(
        "/api/v1/alerts/state",
        json={"alert_key": key_a, "state": "DISMISSED"},
        headers=other_headers,
    )
    assert r_b.status_code == 200

    alerts_a_after = (await client.get("/api/v1/alerts/")).json()
    assert alerts_a_after["total_count"] == 1
    assert alerts_a_after["unread_count"] == 1
    assert alerts_a_after["alerts"][0]["state"] == "UNREAD"


def test_postgresql_upsert_compiles_cleanly():
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    stmt = pg_insert(AlertState).values(
        id=uuid.uuid4(),
        user_id=uuid.uuid4(),
        alert_key=f"outlier:{uuid.uuid4()}",
        state="READ",
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["user_id", "alert_key"],
        set_={"state": "READ", "updated_at": stmt.excluded.updated_at},
        where=(AlertState.state != "DISMISSED"),
    )
    compiled = str(stmt.compile(dialect=postgresql.dialect()))
    assert "ON CONFLICT (user_id, alert_key) DO UPDATE" in compiled
    assert "WHERE alert_states.state != " in compiled
