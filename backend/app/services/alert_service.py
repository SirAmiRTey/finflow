import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.account import Account
from backend.app.models.alert import AlertState
from backend.app.models.budget import Budget
from backend.app.models.category import Category
from backend.app.models.debt import DebtLoan
from backend.app.models.ledger import LedgerEntry
from backend.app.models.transaction import Transaction
from backend.app.schemas.alert import (
    ALERT_KEY_RE,
    AlertItem,
    AlertPersistedState,
    AlertsResponse,
)
from backend.app.services.analytics_service import AnalyticsService
from backend.app.services.currency import format_ktoman, rials_to_ktoman, to_persian_digits
from backend.app.services.jalali import current_jalali, get_jalali_month_range, tehran_today


_SEVERITY_RANK = {"CRITICAL": 0, "WARNING": 1, "INFO": 2}
_TYPE_RANK = {
    "BUDGET_EXCEEDED": 0,
    "DEBT_OVERDUE": 1,
    "BUDGET_WARNING": 2,
    "DEBT_DUE_SOON": 3,
    "OUTLIER": 4,
}


def _dialect_insert(session: AsyncSession):
    bind = session.get_bind()
    dialect_name = bind.dialect.name if bind is not None else ""
    if dialect_name == "postgresql":
        return pg_insert
    if dialect_name == "sqlite":
        return sqlite_insert
    raise RuntimeError(f"Unsupported database dialect for AlertState upsert: {dialect_name}")


def _sort_key(item: AlertItem) -> Tuple[int, int, float, str]:
    sev = _SEVERITY_RANK.get(item.severity, 99)
    tr = _TYPE_RANK.get(item.type, 99)
    if item.type in ("BUDGET_EXCEEDED", "BUDGET_WARNING"):
        secondary = -float(item.metadata.get("percentage", 0))
    elif item.type == "DEBT_OVERDUE":
        secondary = float(item.metadata.get("days_until_due", 0))  # more negative = more overdue first
    elif item.type == "DEBT_DUE_SOON":
        secondary = float(item.metadata.get("days_until_due", 99))  # fewer days left first
    elif item.type == "OUTLIER":
        secondary = -float(item.amount_irr or 0)
    else:
        secondary = 0.0
    return (sev, tr, secondary, item.alert_key)


class AlertService:
    @classmethod
    async def _compute_budget_alerts(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        cur_y: int,
        cur_m: int,
    ) -> List[AlertItem]:
        start_date, end_date = get_jalali_month_range(cur_y, cur_m)

        spent_subq = (
            select(
                Transaction.category_id.label("category_id"),
                func.sum(LedgerEntry.amount).label("spent_irr"),
            )
            .join(LedgerEntry, Transaction.id == LedgerEntry.transaction_id)
            .join(Account, LedgerEntry.account_id == Account.id)
            .where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                Transaction.transaction_date >= start_date,
                Transaction.transaction_date <= end_date,
                Transaction.category_id.is_not(None),
                Account.account_type == "EXPENSE",
                LedgerEntry.entry_type == "DEBIT",
            )
            .group_by(Transaction.category_id)
            .subquery()
        )

        budget_q = (
            select(
                Budget.category_id,
                Budget.amount,
                Category.name,
                func.coalesce(spent_subq.c.spent_irr, 0).label("spent_irr"),
            )
            .join(Category, Budget.category_id == Category.id)
            .outerjoin(spent_subq, Budget.category_id == spent_subq.c.category_id)
            .where(
                Budget.user_id == user_id,
                Budget.jalali_year == cur_y,
                Budget.jalali_month == cur_m,
                Budget.amount > 0,
            )
        )

        res = await session.execute(budget_q)
        items: List[AlertItem] = []

        for category_id, budget_amount, category_name, spent_val in res.all():
            budget_irr = int(budget_amount)
            if budget_irr <= 0:
                continue
            spent_irr = int(spent_val or 0)

            # Mutually exclusive integer threshold comparison (no float rounding drift).
            if spent_irr * 100 >= budget_irr * 100:
                level = "exceeded"
                alert_type = "BUDGET_EXCEEDED"
                severity = "CRITICAL"
                title = f"تجاوز از بودجه {category_name}"
            elif spent_irr * 100 >= budget_irr * 80:
                level = "warning"
                alert_type = "BUDGET_WARNING"
                severity = "WARNING"
                title = f"هشدار بودجه {category_name}"
            else:
                continue

            pct = round((spent_irr * 100) / budget_irr, 1)
            pct_display = to_persian_digits(int(pct) if pct.is_integer() else pct)
            alert_key = f"budget:{category_id}:{cur_y:04d}-{cur_m:02d}:{level}"
            message = (
                f"مصرف این ماه ({format_ktoman(spent_irr)}) به {pct_display}٪ "
                f"از بودجه ({format_ktoman(budget_irr)}) رسیده است."
            )

            items.append(
                AlertItem(
                    alert_key=alert_key,
                    type=alert_type,
                    severity=severity,
                    state="UNREAD",
                    target_tab="budgets",
                    entity_id=str(category_id),
                    title=title,
                    message=message,
                    amount_irr=spent_irr,
                    amount_ktoman=rials_to_ktoman(spent_irr),
                    metadata={
                        "category_id": str(category_id),
                        "category_name": category_name,
                        "jalali_year": cur_y,
                        "jalali_month": cur_m,
                        "budget_irr": budget_irr,
                        "budget_ktoman": rials_to_ktoman(budget_irr),
                        "spent_irr": spent_irr,
                        "spent_ktoman": rials_to_ktoman(spent_irr),
                        "percentage": pct,
                    },
                )
            )

        return items

    @classmethod
    async def _compute_debt_alerts(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
    ) -> List[AlertItem]:
        today = tehran_today()
        debt_q = select(DebtLoan).where(
            DebtLoan.user_id == user_id,
            DebtLoan.status != "SETTLED",
            DebtLoan.remaining_amount > 0,
            DebtLoan.due_date.is_not(None),
        )
        res = await session.execute(debt_q)
        items: List[AlertItem] = []

        for debt in res.scalars().all():
            if debt.due_date is None:
                continue
            days_until_due = (debt.due_date - today).days
            is_payable = debt.type == "PAYABLE"
            noun = "بدهی" if is_payable else "طلب"
            preposition = "به" if is_payable else "از"

            if days_until_due < 0:
                level = "overdue"
                alert_type = "DEBT_OVERDUE"
                severity = "CRITICAL"
                overdue_days = to_persian_digits(abs(days_until_due))
                title = f"سررسید گذشته {noun} {preposition} {debt.contact_name}"
                message = (
                    f"{overdue_days} روز از سررسید گذشته؛ مبلغ باقی‌مانده "
                    f"{format_ktoman(debt.remaining_amount)}."
                )
            elif 0 <= days_until_due <= 3:
                level = "due_soon"
                alert_type = "DEBT_DUE_SOON"
                severity = "WARNING"
                if days_until_due == 0:
                    when_text = "امروز"
                else:
                    when_text = f"{to_persian_digits(days_until_due)} روز دیگر"
                title = f"نزدیک به سررسید {noun} {preposition} {debt.contact_name}"
                message = (
                    f"موعد تسویه: {when_text}؛ مبلغ باقی‌مانده "
                    f"{format_ktoman(debt.remaining_amount)}."
                )
            else:
                continue

            alert_key = f"debt:{debt.id}:{debt.due_date.isoformat()}:{level}"
            items.append(
                AlertItem(
                    alert_key=alert_key,
                    type=alert_type,
                    severity=severity,
                    state="UNREAD",
                    target_tab="debts",
                    entity_id=str(debt.id),
                    title=title,
                    message=message,
                    amount_irr=int(debt.remaining_amount),
                    amount_ktoman=rials_to_ktoman(debt.remaining_amount),
                    metadata={
                        "debt_id": str(debt.id),
                        "debt_type": debt.type,
                        "contact_name": debt.contact_name,
                        "due_date": debt.due_date.isoformat(),
                        "jalali_due_date": debt.jalali_due_date,
                        "days_until_due": days_until_due,
                        "remaining_amount_irr": int(debt.remaining_amount),
                    },
                )
            )

        return items

    @classmethod
    async def _compute_outlier_alerts(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        cur_y: int,
        cur_m: int,
    ) -> List[AlertItem]:
        outliers = await AnalyticsService.get_top_outliers(
            session=session,
            user_id=user_id,
            jalali_year=cur_y,
            jalali_month=cur_m,
            time_range="month",
        )
        items: List[AlertItem] = []

        for outlier in outliers:
            tx_id = str(outlier["id"])
            amt_irr = int(outlier["amount_irr"])
            multiplier = outlier["anomaly_multiplier"]
            pct = outlier["percentage_of_total"]
            alert_key = f"outlier:{tx_id}"

            items.append(
                AlertItem(
                    alert_key=alert_key,
                    type="OUTLIER",
                    severity="WARNING",
                    state="UNREAD",
                    target_tab="analytics",
                    entity_id=tx_id,
                    title=f"هزینه غیرعادی: {outlier['title']}",
                    message=(
                        f"مبلغ {format_ktoman(amt_irr)} "
                        f"({to_persian_digits(multiplier)} برابر میانه، "
                        f"{to_persian_digits(pct)}٪ هزینه ماه) در دسته {outlier['category']}."
                    ),
                    amount_irr=amt_irr,
                    amount_ktoman=outlier["amount_ktoman"],
                    metadata={
                        "transaction_id": tx_id,
                        "jalali_date": outlier["jalali_date"],
                        "category": outlier["category"],
                        "category_slug": outlier["category_slug"],
                        "anomaly_multiplier": multiplier,
                        "percentage_of_total": pct,
                    },
                )
            )

        return items

    @classmethod
    async def _compute_candidates(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
    ) -> List[AlertItem]:
        cur_y, cur_m, _, _ = current_jalali()
        budget_alerts = await cls._compute_budget_alerts(session, user_id, cur_y, cur_m)
        debt_alerts = await cls._compute_debt_alerts(session, user_id)
        outlier_alerts = await cls._compute_outlier_alerts(session, user_id, cur_y, cur_m)
        return [*budget_alerts, *debt_alerts, *outlier_alerts]

    @classmethod
    async def _load_states(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        alert_keys: List[str],
    ) -> Dict[str, str]:
        if not alert_keys:
            return {}
        q = select(AlertState.alert_key, AlertState.state).where(
            AlertState.user_id == user_id,
            AlertState.alert_key.in_(alert_keys),
        )
        res = await session.execute(q)
        return {row[0]: row[1] for row in res.all()}

    @classmethod
    async def get_alerts(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
    ) -> AlertsResponse:
        candidates = await cls._compute_candidates(session, user_id)
        state_map = await cls._load_states(
            session, user_id, [item.alert_key for item in candidates]
        )

        active: List[AlertItem] = []
        for item in candidates:
            persisted = state_map.get(item.alert_key)
            if persisted == "DISMISSED":
                continue
            if persisted == "READ":
                item = item.model_copy(update={"state": "READ"})
            active.append(item)

        active.sort(key=_sort_key)
        unread_count = sum(1 for item in active if item.state == "UNREAD")
        return AlertsResponse(
            unread_count=unread_count,
            total_count=len(active),
            alerts=active,
        )

    @classmethod
    async def set_alert_state(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        alert_key: str,
        state: AlertPersistedState,
    ) -> AlertState:
        if len(alert_key) > 120 or not ALERT_KEY_RE.fullmatch(alert_key):
            raise ValueError(f"Invalid alert_key format: {alert_key}")
        if state not in ("READ", "DISMISSED"):
            raise ValueError(f"Invalid alert state: {state}")

        now = datetime.now(timezone.utc)
        insert_fn = _dialect_insert(session)
        stmt = insert_fn(AlertState).values(
            id=uuid.uuid4(),
            user_id=user_id,
            alert_key=alert_key,
            state=state,
            updated_at=now,
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=["user_id", "alert_key"],
            set_={
                "state": stmt.excluded.state,
                "updated_at": stmt.excluded.updated_at,
            },
        )
        await session.execute(stmt)
        await session.flush()

        res = await session.execute(
            select(AlertState).where(
                AlertState.user_id == user_id,
                AlertState.alert_key == alert_key,
            )
        )
        return res.scalar_one()

    @classmethod
    async def mark_all_read(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
    ) -> Dict[str, int]:
        candidates = await cls._compute_candidates(session, user_id)
        if not candidates:
            return {"marked_count": 0, "unread_count": 0}

        keys = [item.alert_key for item in candidates]
        state_map = await cls._load_states(session, user_id, keys)
        to_mark = [k for k in keys if state_map.get(k) not in ("READ", "DISMISSED")]

        if not to_mark:
            return {"marked_count": 0, "unread_count": 0}

        now = datetime.now(timezone.utc)
        values = [
            {
                "id": uuid.uuid4(),
                "user_id": user_id,
                "alert_key": key,
                "state": "READ",
                "updated_at": now,
            }
            for key in to_mark
        ]
        insert_fn = _dialect_insert(session)
        stmt = insert_fn(AlertState).values(values)
        stmt = stmt.on_conflict_do_update(
            index_elements=["user_id", "alert_key"],
            set_={
                "state": "READ",
                "updated_at": stmt.excluded.updated_at,
            },
            where=(AlertState.state != "DISMISSED"),
        )
        result = await session.execute(stmt)
        await session.flush()

        post_map = await cls._load_states(session, user_id, keys)
        remaining_unread = sum(1 for k in keys if post_map.get(k) is None)
        marked_count = int(result.rowcount) if result.rowcount is not None and result.rowcount >= 0 else len(to_mark)
        return {"marked_count": marked_count, "unread_count": remaining_unread}
