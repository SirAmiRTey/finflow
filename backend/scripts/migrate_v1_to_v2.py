"""
Idempotent v1 (public.*) -> v2 (finflow.*) PostgreSQL data migration CLI.

Reads v1 tables in read-only mode (never modifies or deletes public.*),
synthesizes double-entry ledger records in finflow.*, reconciles account and
loan balance drift, and verifies accounting identity parity.
"""
from __future__ import annotations

import argparse
import asyncio
from dataclasses import dataclass, field
from datetime import date, datetime, time, timezone
from decimal import Decimal, ROUND_HALF_UP
import os
import re
import sys
from typing import Any, Dict, List, Optional, Set, Tuple
import uuid
from zoneinfo import ZoneInfo

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from backend.app.core.config import settings
from backend.app.models import (
    Account,
    Budget,
    Category,
    DebtLoan,
    DebtSettlement,
    LedgerEntry,
    Transaction,
    User,
)
from backend.app.services.jalali import (
    gregorian_to_jalali,
    jalali_to_gregorian,
    parse_jalali_date,
)
from backend.app.services.ledger_engine import LedgerEngine

TEHRAN_TZ = ZoneInfo("Asia/Tehran")
MIGRATION_NS = uuid.UUID("8f4e2a10-6b3c-4d91-9e77-2a1c5b8f0d42")

PG_BIGINT_MIN = -(2**63)
PG_BIGINT_MAX = 2**63 - 1

V1_CATEGORY_SLUG_MAP: Dict[str, str] = {
    "groceries": "groceries",
    "dining out": "dining",
    "housing & bills": "housing",
    "transport": "transport",
    "tech & gear": "tech",
    "health": "health",
    "entertainment": "entertainment",
    "general": "other",
    "salary": "salary",
    "freelance": "freelance",
    "investments": "investment",
    "gifts & other": "gifts",
    "lending & debt": "lending_debt",
    "debt repayment & loan": "debt_repayment",
}

CASH_KEYWORDS = ("cash", "wallet", "نقد", "کیف پول")
DEBT_CATEGORY_KEYWORDS = ("debt", "loan", "lending", "قرض", "بدهی", "تسویه")


class MigrationError(RuntimeError):
    """Raised when migration pre-flight, execution, or verification fails."""


@dataclass
class MigrationReport:
    """Structured summary and diagnostics produced by migration and verification."""

    dry_run: bool = False
    users_migrated: int = 0
    categories_migrated: int = 0
    physical_accounts_migrated: int = 0
    synthetic_accounts_created: int = 0
    transactions_migrated: int = 0
    synthetic_transactions_created: int = 0
    ledger_entries_created: int = 0
    debts_migrated: int = 0
    debt_settlements_migrated: int = 0
    loan_increases_migrated: int = 0
    quarantined_transactions: List[str] = field(default_factory=list)
    quarantined_payments: List[str] = field(default_factory=list)
    drift_adjustments: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    verification_passed: Optional[bool] = None
    verification_details: Dict[str, Any] = field(default_factory=dict)


def det_uuid(key: str) -> uuid.UUID:
    """Return deterministic UUIDv5 derived from MIGRATION_NS and key."""
    return uuid.uuid5(MIGRATION_NS, key)


def ktoman_decimal_to_irr(val: Decimal | int | str | None) -> int:
    """Convert k-Toman Decimal/str to integer IRR using ROUND_HALF_UP; never uses float."""
    if val is None:
        return 0
    if isinstance(val, float):
        raise TypeError("float is forbidden for currency conversion; use Decimal or str.")
    d = Decimal(str(val))
    irr = int((d * Decimal("10000")).to_integral_value(rounding=ROUND_HALF_UP))
    if irr < PG_BIGINT_MIN or irr > PG_BIGINT_MAX:
        raise OverflowError(f"IRR value {irr} exceeds PostgreSQL BIGINT bounds")
    return irr


def normalize_async_url(url: str) -> str:
    """Ensure SQLAlchemy URL uses an async driver (asyncpg or aiosqlite)."""
    if url.startswith("postgres://"):
        return "postgresql+asyncpg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+asyncpg://" + url[len("postgresql://") :]
    if url.startswith("sqlite:///") and not url.startswith("sqlite+aiosqlite:///"):
        return "sqlite+aiosqlite:///" + url[len("sqlite:///") :]
    if url.startswith("sqlite://") and not url.startswith("sqlite+aiosqlite://"):
        return "sqlite+aiosqlite://" + url[len("sqlite://") :]
    return url


def make_engine(url: str, schema_search_path: Optional[str] = None) -> AsyncEngine:
    """Create an AsyncEngine with appropriate connect_args for SQLite or PostgreSQL."""
    norm = normalize_async_url(url)
    connect_args: Dict[str, Any] = {}
    if "sqlite" in norm:
        connect_args = {"check_same_thread": False}
    elif "postgresql" in norm and schema_search_path:
        connect_args = {"server_settings": {"search_path": schema_search_path}}
    return create_async_engine(norm, echo=False, future=True, connect_args=connect_args)


def as_uuid(val: Any) -> Optional[uuid.UUID]:
    """Coerce UUID or string representation into uuid.UUID."""
    if val is None:
        return None
    if isinstance(val, uuid.UUID):
        return val
    return uuid.UUID(str(val))


def as_utc_dt(val: Any) -> datetime:
    """Coerce datetime/ISO string into timezone-aware UTC datetime."""
    if val is None:
        return datetime.now(timezone.utc)
    if isinstance(val, str):
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
    elif isinstance(val, datetime):
        dt = val
    else:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def tehran_date_and_time(val: Any) -> Tuple[date, time]:
    """Extract Asia/Tehran local date and naive time from a v1 timestamp."""
    dt_tehran = as_utc_dt(val).astimezone(TEHRAN_TZ)
    return dt_tehran.date(), dt_tehran.time().replace(tzinfo=None)


def derive_username(email: str, user_id: uuid.UUID, used: Set[str]) -> str:
    """Derive a unique <=50-char username from an email address."""
    local_part = email.split("@", 1)[0]
    cleaned = re.sub(r"[^a-z0-9._-]", "_", local_part.lower()).strip("._-")
    base = (cleaned or "user")[:40]
    if base not in used:
        used.add(base)
        return base
    suffix = f"-{str(user_id)[:8]}"
    candidate = f"{base[: 50 - len(suffix)]}{suffix}"
    if candidate not in used:
        used.add(candidate)
        return candidate
    idx = 1
    while True:
        alt = f"{base[:36]}-{str(user_id)[:8]}-{idx}"[:50]
        if alt not in used:
            used.add(alt)
            return alt
        idx += 1


def derive_category_slug(name: str, cat_id: uuid.UUID) -> str:
    """Derive deterministic slug from v1 category map or ASCII slugify with UUID fallback."""
    mapped = V1_CATEGORY_SLUG_MAP.get(name.strip().lower())
    if mapped:
        return mapped
    ascii_slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    if ascii_slug:
        return ascii_slug[:50]
    return f"cat-{str(cat_id)[:8]}"


def resolve_jalali_and_gregorian(
    j_str: Optional[str],
    fallback_dt: Any,
) -> Tuple[date, str]:
    """Resolve consistent (gregorian_date, 'YYYY/MM/DD') from a Jalali string or timestamp."""
    if j_str and j_str.strip():
        try:
            y, m, d, g_date = parse_jalali_date(j_str)
            return g_date, f"{y:04d}/{m:02d}/{d:02d}"
        except ValueError:
            pass
    local_d, _ = tehran_date_and_time(fallback_dt)
    y, m, d, formatted = gregorian_to_jalali(local_d)
    return jalali_to_gregorian(y, m, d), formatted


def is_debt_placeholder_category(cat_name: str) -> bool:
    """Return True if a v1 category name is one of v1's auto-created debt categories."""
    lower = cat_name.lower()
    return any(kw in lower for kw in DEBT_CATEGORY_KEYWORDS)


async def fetch_v1_rows(source_session: AsyncSession, is_pg: bool) -> Dict[str, List[Dict[str, Any]]]:
    """Read all v1 tables from source DB in read-only mode."""
    if is_pg:
        await source_session.execute(text("SET TRANSACTION READ ONLY"))
    prefix = "public." if is_pg else ""

    def _num(col: str) -> str:
        return col if is_pg else f"CAST({col} AS TEXT) AS {col}"

    tables = {
        "users": f"SELECT id, email, hashed_password, full_name, currency_symbol, created_at, updated_at FROM {prefix}users ORDER BY created_at ASC, id ASC",
        "categories": f"SELECT id, user_id, name, type, icon, color_hex, is_system, created_at FROM {prefix}categories ORDER BY created_at ASC, id ASC",
        "accounts": f"SELECT id, user_id, name, {_num('initial_balance')}, {_num('current_balance')}, is_default, created_at, updated_at FROM {prefix}accounts ORDER BY created_at ASC, id ASC",
        "transactions": f"SELECT id, user_id, account_id, category_id, type, {_num('amount')}, description, transaction_date, j_year, j_month, j_day, j_period, created_at FROM {prefix}transactions ORDER BY transaction_date ASC, created_at ASC, id ASC",
        "debts": f"SELECT id, user_id, account_id, transaction_id, person_name, type, {_num('amount')}, {_num('remaining_amount')}, status, description, contact_info, issue_date, j_issue_date, due_date, j_due_date, created_at, updated_at FROM {prefix}debts ORDER BY created_at ASC, id ASC",
        "debt_payments": f"SELECT id, debt_id, account_id, transaction_id, {_num('amount')}, type, payment_date, j_payment_date, notes, created_at FROM {prefix}debt_payments ORDER BY payment_date ASC, created_at ASC, id ASC",
    }
    out: Dict[str, List[Dict[str, Any]]] = {}
    for key, sql in tables.items():
        res = await source_session.execute(text(sql))
        out[key] = [dict(row._mapping) for row in res.fetchall()]
    return out


async def target_has_data(target_session: AsyncSession, is_pg: bool) -> bool:
    """Return True if any FinFlow v2 table in the target schema is non-empty."""
    prefix = "finflow." if is_pg else ""
    for tbl in (
        "users",
        "accounts",
        "categories",
        "transactions",
        "ledger_entries",
        "debts_loans",
        "debt_settlements",
        "budgets",
    ):
        count = await target_session.scalar(text(f"SELECT COUNT(*) FROM {prefix}{tbl}"))
        if count and int(count) > 0:
            return True
    return False


async def truncate_target_schema(target_session: AsyncSession, is_pg: bool) -> None:
    """Explicitly clear ONLY v2 target tables (finflow.* on PostgreSQL; never public.*)."""
    if is_pg:
        await target_session.execute(
            text(
                "TRUNCATE TABLE "
                "finflow.debt_settlements, finflow.debts_loans, finflow.budgets, "
                "finflow.ledger_entries, finflow.transactions, finflow.categories, "
                "finflow.accounts, finflow.users CASCADE"
            )
        )
    else:
        for tbl in (
            "debt_settlements",
            "debts_loans",
            "budgets",
            "ledger_entries",
            "transactions",
            "categories",
            "accounts",
            "users",
        ):
            await target_session.execute(text(f"DELETE FROM {tbl}"))


class MigrationExecutor:
    """Encapsulates stateful v1 -> v2 double-entry transformation inside one session."""

    def __init__(self, session: AsyncSession, v1: Dict[str, List[Dict[str, Any]]], report: MigrationReport):
        self.session = session
        self.v1 = v1
        self.report = report

        self.users_by_id: Dict[uuid.UUID, User] = {}
        self.categories_by_id: Dict[uuid.UUID, Category] = {}
        self.cloned_categories: Dict[Tuple[uuid.UUID, uuid.UUID], Category] = {}
        self.v1_cat_raw_by_id: Dict[uuid.UUID, Dict[str, Any]] = {}
        self.accounts_by_id: Dict[uuid.UUID, Account] = {}
        self.opening_equity_by_user: Dict[uuid.UUID, Account] = {}
        self.adj_equity_by_user: Dict[uuid.UUID, Account] = {}
        self.cat_account_map: Dict[Tuple[uuid.UUID, str, str], Account] = {}
        self.v1_tx_by_id: Dict[uuid.UUID, Dict[str, Any]] = {}
        self.inserted_tx_ids: Set[uuid.UUID] = set()

    def _register_account(self, account: Account, synthetic: bool) -> Account:
        self.session.add(account)
        self.accounts_by_id[account.id] = account
        if synthetic:
            self.report.synthetic_accounts_created += 1
        else:
            self.report.physical_accounts_migrated += 1
        return account

    def _get_opening_equity(self, user_id: uuid.UUID) -> Account:
        if user_id not in self.opening_equity_by_user:
            acc = Account(
                id=det_uuid(f"acct:equity:opening:{user_id}"),
                user_id=user_id,
                name="موجودی اولیه (سرمایه)",
                account_type="EQUITY",
                subtype="opening_balance",
                balance_cached=0,
                currency="IRR",
                is_active=True,
                color="#A855F7",
                icon="pie-chart",
            )
            self._register_account(acc, synthetic=True)
            self.opening_equity_by_user[user_id] = acc
        return self.opening_equity_by_user[user_id]

    def _get_adj_equity(self, user_id: uuid.UUID) -> Account:
        if user_id not in self.adj_equity_by_user:
            acc = Account(
                id=det_uuid(f"acct:equity:adjustment:{user_id}"),
                user_id=user_id,
                name="تعدیل انتقال نسخه ۱ (سرمایه)",
                account_type="EQUITY",
                subtype="migration_adjustment",
                balance_cached=0,
                currency="IRR",
                is_active=True,
                color="#64748B",
                icon="scale",
            )
            self._register_account(acc, synthetic=True)
            self.adj_equity_by_user[user_id] = acc
        return self.adj_equity_by_user[user_id]

    def _resolve_user_category(self, user_id: uuid.UUID, cat_id: uuid.UUID) -> Category:
        """Return category if accessible to user_id, cloning cross-user private categories."""
        cat = self.categories_by_id[cat_id]
        if cat.user_id == user_id or (cat.is_system and cat.user_id is None):
            return cat

        cache_key = (user_id, cat_id)
        if cache_key in self.cloned_categories:
            return self.cloned_categories[cache_key]

        cloned_id = det_uuid(f"cat:user_copy:{user_id}:{cat_id}")
        cloned = Category(
            id=cloned_id,
            user_id=user_id,
            parent_id=None,
            name=cat.name,
            slug=cat.slug,
            type=cat.type,
            icon=cat.icon,
            color=cat.color,
            is_system=False,
            created_at=cat.created_at,
        )
        self.session.add(cloned)
        self.categories_by_id[cloned_id] = cloned
        self.cloned_categories[cache_key] = cloned
        self.report.categories_migrated += 1
        self.report.warnings.append(
            f"Category {cat_id} ({cat.name}) belonged to user {cat.user_id} but was referenced by "
            f"user {user_id}; cloned to user-scoped category {cloned_id}."
        )
        return cloned

    def _get_or_create_category_account(self, user_id: uuid.UUID, category: Category) -> Account:
        acc_type = "EXPENSE" if category.type == "EXPENSE" else "INCOME"
        acc_name = f"حساب دسته‌بندی {category.name}"[:100]
        key = (user_id, acc_type, acc_name)
        if key in self.cat_account_map:
            return self.cat_account_map[key]

        acc = Account(
            id=det_uuid(f"acct:cat:{user_id}:{acc_type}:{acc_name}"),
            user_id=user_id,
            name=acc_name,
            account_type=acc_type,
            subtype=f"{acc_type.lower()}_category",
            balance_cached=0,
            currency="IRR",
            is_active=True,
            color=category.color,
            icon=category.icon,
        )
        self._register_account(acc, synthetic=True)
        self.cat_account_map[key] = acc
        return acc

    def _post_tx(
        self,
        *,
        tx_id: uuid.UUID,
        user_id: uuid.UUID,
        tx_date: date,
        tx_time: Optional[time],
        jalali_date: str,
        j_year: int,
        j_month: int,
        j_day: int,
        description: Optional[str],
        category_id: Optional[uuid.UUID],
        entries: List[Tuple[Account, str, int, Optional[str]]],
        created_at: datetime,
        synthetic: bool,
    ) -> Transaction:
        if tx_id in self.inserted_tx_ids:
            raise MigrationError(f"Duplicate transaction ID encountered: {tx_id}")
        if len(entries) < 2:
            raise MigrationError(f"Transaction {tx_id} has fewer than 2 ledger entries.")

        debit_sum = sum(amt for _, et, amt, _ in entries if et == "DEBIT")
        credit_sum = sum(amt for _, et, amt, _ in entries if et == "CREDIT")
        if debit_sum != credit_sum or debit_sum <= 0:
            raise MigrationError(
                f"Imbalanced transaction {tx_id}: DEBIT={debit_sum}, CREDIT={credit_sum}"
            )

        tx = Transaction(
            id=tx_id,
            user_id=user_id,
            transaction_date=tx_date,
            transaction_time=tx_time,
            jalali_date=jalali_date,
            jalali_year=j_year,
            jalali_month=j_month,
            jalali_day=j_day,
            description=description,
            source="MANUAL",
            status="POSTED",
            category_id=category_id,
            created_at=created_at,
            updated_at=created_at,
        )
        self.session.add(tx)
        self.inserted_tx_ids.add(tx_id)
        if synthetic:
            self.report.synthetic_transactions_created += 1
        else:
            self.report.transactions_migrated += 1

        for idx, (account, entry_type, amount, notes) in enumerate(entries):
            if amount <= 0:
                raise MigrationError(f"Non-positive ledger entry amount {amount} in tx {tx_id}")
            le = LedgerEntry(
                id=det_uuid(f"le:{tx_id}:{idx}"),
                transaction_id=tx_id,
                account_id=account.id,
                entry_type=entry_type,
                amount=amount,
                notes=notes[:255] if notes else None,
                created_at=created_at,
            )
            self.session.add(le)
            self.report.ledger_entries_created += 1

            delta = LedgerEngine.calculate_account_balance_delta(
                account.account_type, entry_type, amount
            )
            account.balance_cached += delta

        return tx

    async def run(self) -> None:
        self._migrate_users()
        await self.session.flush()

        self._migrate_categories()
        await self.session.flush()

        self._migrate_physical_accounts_and_opening_balances()
        await self.session.flush()

        self._index_v1_transactions()
        debt_tx_ids, payment_tx_ids = self._migrate_debts_and_payments()
        self._migrate_standalone_transactions(debt_tx_ids, payment_tx_ids)
        self._reconcile_drift()
        await self.session.flush()

    def _migrate_users(self) -> None:
        used_usernames: Set[str] = set()
        for row in self.v1["users"]:
            uid = as_uuid(row["id"])
            assert uid is not None
            email = str(row["email"]).strip().lower()
            username = derive_username(email, uid, used_usernames)
            full_name = (row["full_name"] or "").strip()[:100] or None
            created_at = as_utc_dt(row.get("created_at"))
            updated_at = as_utc_dt(row.get("updated_at") or created_at)

            user = User(
                id=uid,
                username=username,
                email=email,
                hashed_password=row["hashed_password"],
                full_name=full_name,
                currency_preference="k-toman",
                is_active=True,
                created_at=created_at,
                updated_at=updated_at,
            )
            self.session.add(user)
            self.users_by_id[uid] = user
            self.report.users_migrated += 1

    def _migrate_categories(self) -> None:
        for row in self.v1["categories"]:
            cid = as_uuid(row["id"])
            assert cid is not None
            uid = as_uuid(row.get("user_id"))
            name = str(row["name"]).strip()[:100]
            cat_type = str(row["type"]).strip().upper()
            if cat_type not in ("EXPENSE", "INCOME"):
                cat_type = "EXPENSE"
            is_system = bool(row.get("is_system")) and (uid is None)

            cat = Category(
                id=cid,
                user_id=uid,
                parent_id=None,
                name=name,
                slug=derive_category_slug(name, cid),
                type=cat_type,
                icon=(row.get("icon") or None),
                color=(row.get("color_hex") or None),
                is_system=is_system,
                created_at=as_utc_dt(row.get("created_at")),
            )
            self.session.add(cat)
            self.categories_by_id[cid] = cat
            self.v1_cat_raw_by_id[cid] = row
            self.report.categories_migrated += 1

    def _migrate_physical_accounts_and_opening_balances(self) -> None:
        for row in self.v1["accounts"]:
            aid = as_uuid(row["id"])
            uid = as_uuid(row["user_id"])
            assert aid is not None and uid is not None
            name = str(row["name"]).strip()[:100]
            lower_name = name.lower()
            subtype = "CASH" if any(kw in lower_name for kw in CASH_KEYWORDS) else "BANK"
            created_at = as_utc_dt(row.get("created_at"))
            updated_at = as_utc_dt(row.get("updated_at") or created_at)

            acc = Account(
                id=aid,
                user_id=uid,
                name=name,
                account_type="ASSET",
                subtype=subtype,
                balance_cached=0,
                currency="IRR",
                is_active=True,
                color="#22C55E" if subtype == "CASH" else "#0F172A",
                icon="wallet" if subtype == "CASH" else "credit-card",
                created_at=created_at,
                updated_at=updated_at,
            )
            self._register_account(acc, synthetic=False)

            init_irr = ktoman_decimal_to_irr(row["initial_balance"])
            if init_irr != 0:
                eq_open = self._get_opening_equity(uid)
                local_d, local_t = tehran_date_and_time(created_at)
                j_y, j_m, j_d, j_str = gregorian_to_jalali(local_d)
                g_date = jalali_to_gregorian(j_y, j_m, j_d)
                amt = abs(init_irr)
                if init_irr > 0:
                    entries = [
                        (acc, "DEBIT", amt, f"موجودی اولیه {name}"),
                        (eq_open, "CREDIT", amt, f"تراز افتتاحیه {name}"),
                    ]
                else:
                    entries = [
                        (eq_open, "DEBIT", amt, f"موجودی اولیه منفی {name}"),
                        (acc, "CREDIT", amt, f"بدهی اولیه {name}"),
                    ]
                self._post_tx(
                    tx_id=det_uuid(f"tx:opening:{aid}"),
                    user_id=uid,
                    tx_date=g_date,
                    tx_time=local_t,
                    jalali_date=j_str,
                    j_year=j_y,
                    j_month=j_m,
                    j_day=j_d,
                    description=f"موجودی اولیه {name}",
                    category_id=None,
                    entries=entries,
                    created_at=created_at,
                    synthetic=True,
                )

    def _index_v1_transactions(self) -> None:
        for row in self.v1["transactions"]:
            tx_id = as_uuid(row["id"])
            assert tx_id is not None
            self.v1_tx_by_id[tx_id] = row

    def _tx_jalali_fields(self, row: Dict[str, Any]) -> Tuple[date, time, str, int, int, int]:
        j_y = int(row["j_year"])
        j_m = int(row["j_month"])
        j_d = int(row["j_day"])
        g_date = jalali_to_gregorian(j_y, j_m, j_d)
        _, local_t = tehran_date_and_time(row["transaction_date"])
        j_str = f"{j_y:04d}/{j_m:02d}/{j_d:02d}"
        return g_date, local_t, j_str, j_y, j_m, j_d

    def _detect_service_income(
        self,
        v1_debt: Dict[str, Any],
        debt_payments: List[Dict[str, Any]],
    ) -> Tuple[bool, Optional[uuid.UUID]]:
        """Identify SERVICE_INCOME receivable debts from v1 transaction_id=NULL + income repayments."""
        if str(v1_debt["type"]).lower() != "lent":
            return False, None
        if as_uuid(v1_debt.get("transaction_id")) is not None:
            return False, None

        for p in debt_payments:
            if (p.get("type") or "repayment").lower() != "repayment":
                continue
            ptx_id = as_uuid(p.get("transaction_id"))
            if ptx_id is None or ptx_id not in self.v1_tx_by_id:
                continue
            ptx = self.v1_tx_by_id[ptx_id]
            if str(ptx["type"]).lower() != "income":
                continue
            cat_id = as_uuid(ptx.get("category_id"))
            cat = self.categories_by_id.get(cat_id) if cat_id else None
            desc = (ptx.get("description") or "").strip()
            if desc.startswith("Payment for service from "):
                return True, cat_id
            if cat and cat.type == "INCOME" and not is_debt_placeholder_category(cat.name):
                return True, cat_id

        return False, None

    def _migrate_debts_and_payments(self) -> Tuple[Set[uuid.UUID], Set[uuid.UUID]]:
        """Migrate debts and debt_payments, returning sets of linked v1 transaction IDs."""
        debt_tx_ids: Set[uuid.UUID] = set()
        payment_tx_ids: Set[uuid.UUID] = set()

        payments_by_debt: Dict[uuid.UUID, List[Dict[str, Any]]] = {}
        for p in self.v1["debt_payments"]:
            did = as_uuid(p["debt_id"])
            assert did is not None
            payments_by_debt.setdefault(did, []).append(p)

        today_tehran = datetime.now(TEHRAN_TZ).date()

        for d_row in self.v1["debts"]:
            did = as_uuid(d_row["id"])
            uid = as_uuid(d_row["user_id"])
            assert did is not None and uid is not None

            v1_type = str(d_row["type"]).strip().lower()
            v2_type = "RECEIVABLE" if v1_type == "lent" else "PAYABLE"
            contact_name = str(d_row["person_name"]).strip()[:100]
            contact_phone = (d_row.get("contact_info") or "").strip()[:30] or None

            raw_total_irr = ktoman_decimal_to_irr(d_row["amount"])
            raw_rem_irr = ktoman_decimal_to_irr(d_row["remaining_amount"])
            if raw_total_irr <= 0:
                self.report.warnings.append(
                    f"Debt {did} ({contact_name}) had non-positive total {d_row['amount']}; clamped to 100 IRR."
                )
                total_irr = 100
            else:
                total_irr = raw_total_irr

            if raw_rem_irr < 0:
                self.report.warnings.append(
                    f"Debt {did} ({contact_name}) had negative remaining {d_row['remaining_amount']}; clamped to 0 IRR."
                )
                rem_irr = 0
            else:
                rem_irr = raw_rem_irr

            due_date_val: Optional[date] = None
            j_due_str: Optional[str] = None
            if d_row.get("due_date") is not None or d_row.get("j_due_date"):
                due_date_val, j_due_str = resolve_jalali_and_gregorian(
                    d_row.get("j_due_date"), d_row.get("due_date")
                )

            v1_status = str(d_row.get("status") or "pending").strip().lower()
            if v1_status == "settled" or rem_irr == 0:
                v2_status = "SETTLED"
                rem_irr = 0
            elif due_date_val is not None and due_date_val < today_tehran:
                v2_status = "OVERDUE"
            else:
                v2_status = "ACTIVE"

            debt_payments = payments_by_debt.get(did, [])
            is_service_income, raw_inc_cat_id = self._detect_service_income(d_row, debt_payments)
            inc_cat_id = (
                self._resolve_user_category(uid, raw_inc_cat_id).id
                if raw_inc_cat_id is not None and raw_inc_cat_id in self.categories_by_id
                else None
            )
            origin_type = "SERVICE_INCOME" if is_service_income else "CASH_OUTFLOW"

            # Synthesize dedicated Loan Account (NEVER reuse v1.debts.account_id which was the bank!)
            loan_acc_type = "ASSET" if v2_type == "RECEIVABLE" else "LIABILITY"
            loan_subtype = "loan_receivable" if v2_type == "RECEIVABLE" else "loan_payable"
            prefix = "طلب از" if v2_type == "RECEIVABLE" else "قرض از"
            loan_acc = Account(
                id=det_uuid(f"acct:loan:{did}"),
                user_id=uid,
                name=f"{prefix} {contact_name}"[:100],
                account_type=loan_acc_type,
                subtype=loan_subtype,
                balance_cached=0,
                currency="IRR",
                is_active=True,
                icon="hand-coins",
                color="#F59E0B",
                created_at=as_utc_dt(d_row.get("created_at")),
                updated_at=as_utc_dt(d_row.get("updated_at") or d_row.get("created_at")),
            )
            self._register_account(loan_acc, synthetic=True)

            v2_debt = DebtLoan(
                id=did,
                user_id=uid,
                contact_name=contact_name,
                contact_phone=contact_phone,
                type=v2_type,
                total_amount=total_irr,
                remaining_amount=rem_irr,
                account_id=loan_acc.id,
                origin_type=origin_type,
                income_category_id=inc_cat_id,
                due_date=due_date_val,
                jalali_due_date=j_due_str,
                status=v2_status,
                notes=d_row.get("description"),
                created_at=as_utc_dt(d_row.get("created_at")),
                updated_at=as_utc_dt(d_row.get("updated_at") or d_row.get("created_at")),
            )
            self.session.add(v2_debt)
            self.report.debts_migrated += 1

            # Initial debt creation ledger transaction
            linked_tx_id = as_uuid(d_row.get("transaction_id"))
            if linked_tx_id is not None and linked_tx_id in self.v1_tx_by_id:
                debt_tx_ids.add(linked_tx_id)
                tx_row = self.v1_tx_by_id[linked_tx_id]
                tx_amt_irr = ktoman_decimal_to_irr(tx_row["amount"])
                if tx_amt_irr <= 0:
                    self.report.quarantined_transactions.append(
                        f"tx={linked_tx_id} (debt_create): non-positive amount {tx_row['amount']}"
                    )
                else:
                    bank_acc = self.accounts_by_id[as_uuid(tx_row["account_id"])]
                    g_d, l_t, j_s, j_y, j_m, j_day = self._tx_jalali_fields(tx_row)
                    # Determine cash flow direction from actual v1 tx type (handles flipped debts cleanly)
                    if str(tx_row["type"]).strip().lower() == "expense":
                        entries = [
                            (loan_acc, "DEBIT", tx_amt_irr, f"ایجاد طلب/وام ({contact_name})"),
                            (bank_acc, "CREDIT", tx_amt_irr, f"پرداخت وام به {contact_name}"),
                        ]
                    else:
                        entries = [
                            (bank_acc, "DEBIT", tx_amt_irr, f"دریافت قرض از {contact_name}"),
                            (loan_acc, "CREDIT", tx_amt_irr, f"ایجاد تعهد قرض ({contact_name})"),
                        ]
                    self._post_tx(
                        tx_id=linked_tx_id,
                        user_id=uid,
                        tx_date=g_d,
                        tx_time=l_t,
                        jalali_date=j_s,
                        j_year=j_y,
                        j_month=j_m,
                        j_day=j_day,
                        description=tx_row.get("description") or f"ثبت بدهی/طلب {contact_name}",
                        category_id=None,
                        entries=entries,
                        created_at=as_utc_dt(tx_row.get("created_at")),
                        synthetic=False,
                    )
            elif origin_type == "CASH_OUTFLOW":
                # Off-ledger debt creation (no v1 transaction_id)
                if v2_type == "RECEIVABLE" and not debt_payments:
                    self.report.warnings.append(
                        f"Debt {did} ({contact_name}) has transaction_id=NULL and 0 repayments; "
                        "migrated as CASH_OUTFLOW (review if it was SERVICE_INCOME)."
                    )
                eq_adj = self._get_adj_equity(uid)
                g_d, j_s = resolve_jalali_and_gregorian(
                    d_row.get("j_issue_date"), d_row.get("issue_date") or d_row.get("created_at")
                )
                _, l_t = tehran_date_and_time(d_row.get("issue_date") or d_row.get("created_at"))
                j_y, j_m, j_day, _ = gregorian_to_jalali(g_d)
                if v2_type == "RECEIVABLE":
                    entries = [
                        (loan_acc, "DEBIT", total_irr, f"ثبت اولیه طلب از {contact_name}"),
                        (eq_adj, "CREDIT", total_irr, f"تراز بدهی/طلب منتقل شده ({contact_name})"),
                    ]
                else:
                    entries = [
                        (eq_adj, "DEBIT", total_irr, f"تراز بدهی/طلب منتقل شده ({contact_name})"),
                        (loan_acc, "CREDIT", total_irr, f"ثبت اولیه بدهی به {contact_name}"),
                    ]
                self._post_tx(
                    tx_id=det_uuid(f"tx:debt_create:{did}"),
                    user_id=uid,
                    tx_date=g_d,
                    tx_time=l_t,
                    jalali_date=j_s,
                    j_year=j_y,
                    j_month=j_m,
                    j_day=j_day,
                    description=f"ثبت اولیه بدهی/طلب {contact_name}",
                    category_id=None,
                    entries=entries,
                    created_at=as_utc_dt(d_row.get("created_at")),
                    synthetic=True,
                )

            # Migrate DebtPayments (repayment -> DebtSettlement + ledger; loan_increase -> ledger only)
            for p in debt_payments:
                pid = as_uuid(p["id"])
                assert pid is not None
                p_amt_irr = ktoman_decimal_to_irr(p["amount"])
                if p_amt_irr <= 0:
                    self.report.quarantined_payments.append(
                        f"payment={pid} (debt={did}): non-positive amount {p['amount']}"
                    )
                    continue

                p_type = str(p.get("type") or "repayment").strip().lower()
                ptx_id = as_uuid(p.get("transaction_id"))
                eq_adj = self._get_adj_equity(uid)

                if ptx_id is not None and ptx_id in self.v1_tx_by_id:
                    payment_tx_ids.add(ptx_id)
                    tx_row = self.v1_tx_by_id[ptx_id]
                    tx_amt_irr = ktoman_decimal_to_irr(tx_row["amount"])
                    if tx_amt_irr <= 0:
                        self.report.quarantined_transactions.append(
                            f"tx={ptx_id} (debt_payment): non-positive amount {tx_row['amount']}"
                        )
                        continue
                    bank_acc = self.accounts_by_id[as_uuid(tx_row["account_id"])]
                    g_d, l_t, j_s, j_y, j_m, j_day = self._tx_jalali_fields(tx_row)
                    tx_flow = str(tx_row["type"]).strip().lower()

                    if origin_type == "SERVICE_INCOME" and p_type == "repayment":
                        cat_id = as_uuid(tx_row.get("category_id")) or inc_cat_id
                        cat_obj = (
                            self._resolve_user_category(uid, cat_id)
                            if cat_id is not None and cat_id in self.categories_by_id
                            else None
                        )
                        if cat_obj is None:
                            counter_acc = eq_adj
                            cat_id_to_post = None
                        else:
                            counter_acc = self._get_or_create_category_account(uid, cat_obj)
                            cat_id_to_post = cat_obj.id
                        entries = [
                            (bank_acc, "DEBIT", tx_amt_irr, f"واریز تسویه خدمات {contact_name}"),
                            (counter_acc, "CREDIT", tx_amt_irr, f"درآمد خدمات {contact_name}"),
                        ]
                        desc = tx_row.get("description") or f"تسویه خدمات از {contact_name}"
                    else:
                        cat_id_to_post = None
                        if tx_flow == "income":
                            entries = [
                                (bank_acc, "DEBIT", tx_amt_irr, f"واریز مرتبط با {contact_name}"),
                                (loan_acc, "CREDIT", tx_amt_irr, f"بستانکار حساب وام {contact_name}"),
                            ]
                        else:
                            entries = [
                                (loan_acc, "DEBIT", tx_amt_irr, f"بدهکار حساب وام {contact_name}"),
                                (bank_acc, "CREDIT", tx_amt_irr, f"برداشت مرتبط با {contact_name}"),
                            ]
                        desc = tx_row.get("description") or f"تراکنش بدهی {contact_name}"

                    final_tx_id = ptx_id
                    if ptx_id not in self.inserted_tx_ids:
                        self._post_tx(
                            tx_id=ptx_id,
                            user_id=uid,
                            tx_date=g_d,
                            tx_time=l_t,
                            jalali_date=j_s,
                            j_year=j_y,
                            j_month=j_m,
                            j_day=j_day,
                            description=desc,
                            category_id=cat_id_to_post,
                            entries=entries,
                            created_at=as_utc_dt(tx_row.get("created_at")),
                            synthetic=False,
                        )
                    settle_date = g_d
                    settle_j_date = j_s
                    used_amt_irr = tx_amt_irr
                else:
                    # Off-ledger / balance_only payment (transaction_id IS NULL)
                    g_d, j_s = resolve_jalali_and_gregorian(
                        p.get("j_payment_date"), p.get("payment_date") or p.get("created_at")
                    )
                    _, l_t = tehran_date_and_time(p.get("payment_date") or p.get("created_at"))
                    j_y, j_m, j_day, _ = gregorian_to_jalali(g_d)

                    p_acc_id = as_uuid(p.get("account_id"))
                    counter_acc = (
                        self.accounts_by_id[p_acc_id]
                        if (p_acc_id is not None and p_acc_id in self.accounts_by_id)
                        else eq_adj
                    )
                    synth_tx_id = det_uuid(f"tx:debt_payment:{pid}")

                    if origin_type == "SERVICE_INCOME" and p_type == "repayment":
                        if counter_acc.id == eq_adj.id:
                            # balance_only service income without bank account: no-op equity pair avoided,
                            # debit/credit income category vs equity only if needed, or skip bank impact
                            cat_obj = self.categories_by_id.get(inc_cat_id) if inc_cat_id else None
                            cat_acc = (
                                self._get_or_create_category_account(uid, cat_obj)
                                if cat_obj
                                else eq_adj
                            )
                            if cat_acc.id == eq_adj.id:
                                # Cannot post DEBIT & CREDIT to identical account; skip ledger or use opening equity
                                other_eq = self._get_opening_equity(uid)
                                entries = [
                                    (other_eq, "DEBIT", p_amt_irr, f"تسویه بدون تراکنش {contact_name}"),
                                    (eq_adj, "CREDIT", p_amt_irr, f"تعدیل تسویه {contact_name}"),
                                ]
                            else:
                                entries = [
                                    (eq_adj, "DEBIT", p_amt_irr, f"تسویه خدمات بدون حساب {contact_name}"),
                                    (cat_acc, "CREDIT", p_amt_irr, f"درآمد خدمات {contact_name}"),
                                ]
                        else:
                            entries = [
                                (counter_acc, "DEBIT", p_amt_irr, f"واریز تسویه {contact_name}"),
                                (eq_adj, "CREDIT", p_amt_irr, f"تسویه تراز خدمات {contact_name}"),
                            ]
                    elif p_type == "loan_increase":
                        if origin_type == "SERVICE_INCOME":
                            self.report.loan_increases_migrated += 1
                            continue
                        # In v1, loan_increase with transaction_id=NULL only occurs when
                        # update_account_balance=False (v1 still stores debt.account_id on
                        # debt_payments.account_id). Never touch physical bank_acc here.
                        if v2_type == "RECEIVABLE":
                            entries = [
                                (loan_acc, "DEBIT", p_amt_irr, f"افزایش طلب از {contact_name}"),
                                (eq_adj, "CREDIT", p_amt_irr, f"تراز افزایش طلب بدون کسر حساب ({contact_name})"),
                            ]
                        else:
                            entries = [
                                (eq_adj, "DEBIT", p_amt_irr, f"تراز افزایش بدهی بدون واریز حساب ({contact_name})"),
                                (loan_acc, "CREDIT", p_amt_irr, f"افزایش بدهی به {contact_name}"),
                            ]
                    else:
                        # repayment (balance_only)
                        if v2_type == "RECEIVABLE":
                            entries = [
                                (counter_acc, "DEBIT", p_amt_irr, f"وصول طلب (تراز) از {contact_name}"),
                                (loan_acc, "CREDIT", p_amt_irr, f"کاهش طلب {contact_name}"),
                            ]
                        else:
                            entries = [
                                (loan_acc, "DEBIT", p_amt_irr, f"کاهش بدهی به {contact_name}"),
                                (counter_acc, "CREDIT", p_amt_irr, f"پرداخت بدهی (تراز) به {contact_name}"),
                            ]

                    self._post_tx(
                        tx_id=synth_tx_id,
                        user_id=uid,
                        tx_date=g_d,
                        tx_time=l_t,
                        jalali_date=j_s,
                        j_year=j_y,
                        j_month=j_m,
                        j_day=j_day,
                        description=p.get("notes") or f"تسویه/افزایش بدهی {contact_name}",
                        category_id=None,
                        entries=entries,
                        created_at=as_utc_dt(p.get("created_at")),
                        synthetic=True,
                    )
                    final_tx_id = synth_tx_id
                    settle_date = g_d
                    settle_j_date = j_s
                    used_amt_irr = p_amt_irr

                if p_type == "loan_increase":
                    self.report.loan_increases_migrated += 1
                else:
                    settlement = DebtSettlement(
                        id=pid,
                        debt_id=did,
                        transaction_id=final_tx_id,
                        amount=used_amt_irr,
                        settlement_date=settle_date,
                        jalali_settlement_date=settle_j_date,
                        notes=(p.get("notes") or "")[:255] or None,
                        created_at=as_utc_dt(p.get("created_at")),
                    )
                    self.session.add(settlement)
                    self.report.debt_settlements_migrated += 1

        return debt_tx_ids, payment_tx_ids

    def _migrate_standalone_transactions(
        self, debt_tx_ids: Set[uuid.UUID], payment_tx_ids: Set[uuid.UUID]
    ) -> None:
        skip_ids = debt_tx_ids | payment_tx_ids
        for row in self.v1["transactions"]:
            tx_id = as_uuid(row["id"])
            assert tx_id is not None
            if tx_id in skip_ids:
                continue

            amt_irr = ktoman_decimal_to_irr(row["amount"])
            if amt_irr <= 0:
                self.report.quarantined_transactions.append(
                    f"tx={tx_id}: non-positive amount {row['amount']}"
                )
                continue

            uid = as_uuid(row["user_id"])
            acc_id = as_uuid(row["account_id"])
            cat_id = as_uuid(row["category_id"])
            assert uid is not None and acc_id is not None and cat_id is not None

            bank_acc = self.accounts_by_id[acc_id]
            category = self._resolve_user_category(uid, cat_id)
            cat_acc = self._get_or_create_category_account(uid, category)

            g_d, l_t, j_s, j_y, j_m, j_day = self._tx_jalali_fields(row)
            tx_type = str(row["type"]).strip().lower()
            if tx_type == "expense":
                entries = [
                    (cat_acc, "DEBIT", amt_irr, f"هزینه {category.name}"),
                    (bank_acc, "CREDIT", amt_irr, f"برداشت از {bank_acc.name}"),
                ]
            elif tx_type == "income":
                entries = [
                    (bank_acc, "DEBIT", amt_irr, f"واریز به {bank_acc.name}"),
                    (cat_acc, "CREDIT", amt_irr, f"درآمد {category.name}"),
                ]
            else:
                raise MigrationError(f"Unknown v1 transaction type '{row['type']}' on tx {tx_id}")

            self._post_tx(
                tx_id=tx_id,
                user_id=uid,
                tx_date=g_d,
                tx_time=l_t,
                jalali_date=j_s,
                j_year=j_y,
                j_month=j_m,
                j_day=j_day,
                description=row.get("description"),
                category_id=category.id,
                entries=entries,
                created_at=as_utc_dt(row.get("created_at")),
                synthetic=False,
            )

    def _reconcile_drift(self) -> None:
        """Post EQUITY(migration_adjustment) entries so physical and loan balances match v1."""
        now_utc = datetime.now(timezone.utc)
        today_d, today_t = tehran_date_and_time(now_utc)
        j_y, j_m, j_d, j_str = gregorian_to_jalali(today_d)
        g_date = jalali_to_gregorian(j_y, j_m, j_d)

        # 1. Physical accounts drift
        for row in self.v1["accounts"]:
            aid = as_uuid(row["id"])
            uid = as_uuid(row["user_id"])
            assert aid is not None and uid is not None
            acc = self.accounts_by_id[aid]
            expected_irr = ktoman_decimal_to_irr(row["current_balance"])
            drift = expected_irr - acc.balance_cached
            if drift == 0:
                continue

            eq_adj = self._get_adj_equity(uid)
            amt = abs(drift)
            if drift > 0:
                entries = [
                    (acc, "DEBIT", amt, f"تعدیل تراز حساب {acc.name}"),
                    (eq_adj, "CREDIT", amt, f"تعدیل انتقال {acc.name}"),
                ]
            else:
                entries = [
                    (eq_adj, "DEBIT", amt, f"تعدیل انتقال {acc.name}"),
                    (acc, "CREDIT", amt, f"تعدیل تراز حساب {acc.name}"),
                ]

            self._post_tx(
                tx_id=det_uuid(f"tx:drift:acc:{aid}"),
                user_id=uid,
                tx_date=g_date,
                tx_time=today_t,
                jalali_date=j_str,
                j_year=j_y,
                j_month=j_m,
                j_day=j_d,
                description=f"تعدیل تراز انتقال حساب {acc.name}",
                category_id=None,
                entries=entries,
                created_at=now_utc,
                synthetic=True,
            )
            self.report.drift_adjustments.append(
                f"account={aid} ({acc.name}): drift={drift} IRR"
            )

        # 2. Loan accounts drift (for CASH_OUTFLOW debts only; SERVICE_INCOME loan_acc stays 0)
        for obj in list(self.session.new):
            if not isinstance(obj, DebtLoan) or obj.origin_type != "CASH_OUTFLOW":
                continue
            loan_acc = self.accounts_by_id[obj.account_id]
            loan_drift = obj.remaining_amount - loan_acc.balance_cached
            if loan_drift == 0:
                continue

            eq_adj = self._get_adj_equity(obj.user_id)
            amt = abs(loan_drift)
            if loan_acc.account_type == "ASSET":
                if loan_drift > 0:
                    entries = [
                        (loan_acc, "DEBIT", amt, f"تعدیل مانده طلب {obj.contact_name}"),
                        (eq_adj, "CREDIT", amt, f"تعدیل انتقال طلب {obj.contact_name}"),
                    ]
                else:
                    entries = [
                        (eq_adj, "DEBIT", amt, f"تعدیل انتقال طلب {obj.contact_name}"),
                        (loan_acc, "CREDIT", amt, f"تعدیل مانده طلب {obj.contact_name}"),
                    ]
            else:  # LIABILITY
                if loan_drift > 0:
                    entries = [
                        (eq_adj, "DEBIT", amt, f"تعدیل انتقال بدهی {obj.contact_name}"),
                        (loan_acc, "CREDIT", amt, f"تعدیل مانده بدهی {obj.contact_name}"),
                    ]
                else:
                    entries = [
                        (loan_acc, "DEBIT", amt, f"تعدیل مانده بدهی {obj.contact_name}"),
                        (eq_adj, "CREDIT", amt, f"تعدیل انتقال بدهی {obj.contact_name}"),
                    ]

            self._post_tx(
                tx_id=det_uuid(f"tx:drift:loan:{obj.id}"),
                user_id=obj.user_id,
                tx_date=g_date,
                tx_time=today_t,
                jalali_date=j_str,
                j_year=j_y,
                j_month=j_m,
                j_day=j_d,
                description=f"تعدیل مانده وام/بدهی {obj.contact_name}",
                category_id=None,
                entries=entries,
                created_at=now_utc,
                synthetic=True,
            )
            self.report.drift_adjustments.append(
                f"debt={obj.id} ({obj.contact_name}): loan_drift={loan_drift} IRR"
            )


async def run_verification(
    source_session: AsyncSession,
    target_session: AsyncSession,
    source_is_pg: bool,
) -> Dict[str, Any]:
    """Run post-migration parity, ledger balance, loan parity, and accounting identity checks."""
    v1 = await fetch_v1_rows(source_session, source_is_pg)

    errors: List[str] = []

    # 1. Row-count parity
    v2_users_cnt = int(await target_session.scalar(select(func.count(User.id))) or 0)
    v1_cat_ids = {cid for c in v1["categories"] if (cid := as_uuid(c["id"])) is not None}
    v2_cats = (await target_session.execute(select(Category))).scalars().all()
    v2_cats_cnt = len(v2_cats)
    v2_cat_by_id = {c.id: c for c in v2_cats}
    v2_phys_cnt = int(
        await target_session.scalar(
            select(func.count(Account.id)).where(Account.subtype.in_(["BANK", "CASH"]))
        )
        or 0
    )
    v2_debts_cnt = int(await target_session.scalar(select(func.count(DebtLoan.id))) or 0)
    v2_settle_cnt = int(await target_session.scalar(select(func.count(DebtSettlement.id))) or 0)

    expected_repayments = sum(
        1
        for p in v1["debt_payments"]
        if str(p.get("type") or "repayment").lower() == "repayment"
        and ktoman_decimal_to_irr(p["amount"]) > 0
    )
    expected_positive_v1_tx = sum(
        1 for t in v1["transactions"] if ktoman_decimal_to_irr(t["amount"]) > 0
    )
    v2_tx_cnt = int(await target_session.scalar(select(func.count(Transaction.id))) or 0)

    if v2_users_cnt != len(v1["users"]):
        errors.append(f"User count mismatch: v1={len(v1['users'])} v2={v2_users_cnt}")
    missing_cats = v1_cat_ids - set(v2_cat_by_id.keys())
    if missing_cats:
        errors.append(f"Missing migrated v1 categories: {len(missing_cats)}")
    if v2_cats_cnt < len(v1["categories"]):
        errors.append(f"Category count mismatch: v1={len(v1['categories'])} v2={v2_cats_cnt}")
    if v2_phys_cnt != len(v1["accounts"]):
        errors.append(f"Physical account count mismatch: v1={len(v1['accounts'])} v2={v2_phys_cnt}")
    if v2_debts_cnt != len(v1["debts"]):
        errors.append(f"Debt count mismatch: v1={len(v1['debts'])} v2={v2_debts_cnt}")
    if v2_settle_cnt != expected_repayments:
        errors.append(
            f"DebtSettlement count mismatch: expected={expected_repayments} v2={v2_settle_cnt}"
        )
    if v2_tx_cnt < expected_positive_v1_tx:
        errors.append(
            f"Transaction count less than positive v1 tx count: expected>={expected_positive_v1_tx} v2={v2_tx_cnt}"
        )

    # 2. Positive ledger entries & SUM(DEBIT) == SUM(CREDIT) per transaction
    bad_entries = int(
        await target_session.scalar(
            select(func.count(LedgerEntry.id)).where(LedgerEntry.amount <= 0)
        )
        or 0
    )
    if bad_entries > 0:
        errors.append(f"Found {bad_entries} ledger entries with amount <= 0")

    tx_rows = (
        await target_session.execute(
            select(
                LedgerEntry.transaction_id,
                LedgerEntry.entry_type,
                func.sum(LedgerEntry.amount),
                func.count(LedgerEntry.id),
            ).group_by(LedgerEntry.transaction_id, LedgerEntry.entry_type)
        )
    ).all()
    tx_sums: Dict[uuid.UUID, Dict[str, int]] = {}
    for tx_id, etype, total, cnt in tx_rows:
        bucket = tx_sums.setdefault(tx_id, {"DEBIT": 0, "CREDIT": 0, "count": 0})
        bucket[etype] = int(total or 0)
        bucket["count"] += int(cnt or 0)

    imbalanced_txs = [
        str(tid)
        for tid, b in tx_sums.items()
        if b["DEBIT"] != b["CREDIT"] or b["count"] < 2
    ]
    if imbalanced_txs:
        errors.append(f"Imbalanced or single-entry transactions: {imbalanced_txs[:5]}")

    # 3. Account balance_cached == ledger_sum & physical parity with v1
    accounts = (await target_session.execute(select(Account))).scalars().all()
    acc_by_id = {a.id: a for a in accounts}

    le_by_acc_rows = (
        await target_session.execute(
            select(LedgerEntry.account_id, LedgerEntry.entry_type, func.sum(LedgerEntry.amount))
            .group_by(LedgerEntry.account_id, LedgerEntry.entry_type)
        )
    ).all()
    acc_sums: Dict[uuid.UUID, Dict[str, int]] = {}
    for aid, etype, total in le_by_acc_rows:
        acc_sums.setdefault(aid, {"DEBIT": 0, "CREDIT": 0})[etype] = int(total or 0)

    for acc in accounts:
        sums = acc_sums.get(acc.id, {"DEBIT": 0, "CREDIT": 0})
        if acc.account_type in ("ASSET", "EXPENSE"):
            expected_cached = sums["DEBIT"] - sums["CREDIT"]
        else:
            expected_cached = sums["CREDIT"] - sums["DEBIT"]
        if acc.balance_cached != expected_cached:
            errors.append(
                f"Account {acc.id} ({acc.name}) balance_cached={acc.balance_cached} != ledger={expected_cached}"
            )

    for row in v1["accounts"]:
        aid = as_uuid(row["id"])
        assert aid is not None
        expected_irr = ktoman_decimal_to_irr(row["current_balance"])
        acc = acc_by_id.get(aid)
        if not acc:
            errors.append(f"Missing migrated physical account {aid}")
        elif acc.balance_cached != expected_irr:
            errors.append(
                f"Physical account {aid} parity mismatch: v1={expected_irr} v2={acc.balance_cached}"
            )

    # 4. Loan account parity
    debts = (await target_session.execute(select(DebtLoan))).scalars().all()
    for d in debts:
        loan_acc = acc_by_id.get(d.account_id)
        if not loan_acc:
            errors.append(f"Debt {d.id} missing loan account {d.account_id}")
            continue
        if d.origin_type == "CASH_OUTFLOW" and loan_acc.balance_cached != d.remaining_amount:
            errors.append(
                f"CASH_OUTFLOW debt {d.id} loan balance mismatch: remaining={d.remaining_amount} loan_acc={loan_acc.balance_cached}"
            )
        if d.origin_type == "SERVICE_INCOME" and loan_acc.balance_cached != 0:
            errors.append(
                f"SERVICE_INCOME debt {d.id} expected loan_acc=0, got {loan_acc.balance_cached}"
            )

    # 5. Category user-accessibility parity (no transaction or debt pointing to another user's private category)
    tx_cat_rows = (
        await target_session.execute(
            select(Transaction.id, Transaction.user_id, Transaction.category_id).where(
                Transaction.category_id.is_not(None)
            )
        )
    ).all()
    for tid, tuid, cid in tx_cat_rows:
        cat = v2_cat_by_id.get(cid)
        if not cat or not (cat.user_id == tuid or (cat.is_system and cat.user_id is None)):
            errors.append(f"Transaction {tid} references inaccessible category {cid} for user {tuid}")

    for d in debts:
        if d.income_category_id is not None:
            cat = v2_cat_by_id.get(d.income_category_id)
            if not cat or not (cat.user_id == d.user_id or (cat.is_system and cat.user_id is None)):
                errors.append(
                    f"Debt {d.id} references inaccessible income_category {d.income_category_id} for user {d.user_id}"
                )

    # 6. Accounting identity per user
    users = (await target_session.execute(select(User))).scalars().all()
    for u in users:
        sheet = await LedgerEngine.compute_balance_sheet(target_session, u.id)
        if not sheet["is_balanced"] or sheet["discrepancy_irr"] != 0:
            errors.append(
                f"User {u.id} accounting identity failed: discrepancy={sheet['discrepancy_irr']}"
            )

    details = {
        "users": v2_users_cnt,
        "categories": v2_cats_cnt,
        "physical_accounts": v2_phys_cnt,
        "total_accounts": len(accounts),
        "transactions": v2_tx_cnt,
        "debts": v2_debts_cnt,
        "debt_settlements": v2_settle_cnt,
        "errors": errors,
    }
    if errors:
        raise MigrationError("Post-migration verification failed:\n - " + "\n - ".join(errors))
    return details


async def run_migration(
    *,
    source_url: str,
    target_url: str,
    dry_run: bool = False,
    verify: bool = False,
    truncate_target: bool = False,
) -> MigrationReport:
    """Execute v1 -> v2 migration inside a single transaction and optionally verify."""
    src_norm = normalize_async_url(source_url)
    tgt_norm = normalize_async_url(target_url)
    source_is_pg = "postgresql" in src_norm
    target_is_pg = "postgresql" in tgt_norm

    source_engine = make_engine(src_norm, schema_search_path="public" if source_is_pg else None)
    target_engine = make_engine(tgt_norm, schema_search_path="finflow,public" if target_is_pg else None)

    src_factory = async_sessionmaker(source_engine, class_=AsyncSession, expire_on_commit=False)
    tgt_factory = async_sessionmaker(target_engine, class_=AsyncSession, expire_on_commit=False)

    report = MigrationReport(dry_run=dry_run)

    try:
        async with src_factory() as src_session:
            v1_data = await fetch_v1_rows(src_session, source_is_pg)

        async with tgt_factory() as tgt_session:
            has_data = await target_has_data(tgt_session, target_is_pg)

            # Support --verify against an already-migrated target when --truncate-target is not passed
            if verify and has_data and not truncate_target and not dry_run:
                async with src_factory() as src_session:
                    details = await run_verification(src_session, tgt_session, source_is_pg)
                report.verification_passed = True
                report.verification_details = details
                return report

            if has_data and not truncate_target:
                raise MigrationError(
                    "Target schema is not empty. Aborting to prevent duplicate or partial data. "
                    "Pass --truncate-target to explicitly clear finflow.* before migrating."
                )

            if has_data and truncate_target:
                await truncate_target_schema(tgt_session, target_is_pg)

            executor = MigrationExecutor(tgt_session, v1_data, report)
            await executor.run()

            if dry_run or verify:
                async with src_factory() as src_session:
                    details = await run_verification(src_session, tgt_session, source_is_pg)
                report.verification_passed = True
                report.verification_details = details

            if dry_run:
                await tgt_session.rollback()
            else:
                await tgt_session.commit()
    finally:
        await source_engine.dispose()
        await target_engine.dispose()

    return report


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Idempotent FinFlow v1 (public.*) -> v2 (finflow.*) data migration"
    )
    parser.add_argument(
        "--source-url",
        default=os.getenv("V1_DATABASE_URL", ""),
        help="Source v1 database URL (reads public.* read-only).",
    )
    parser.add_argument(
        "--target-url",
        default=os.getenv("V2_DATABASE_URL") or settings.DATABASE_URL,
        help="Target v2 database URL (writes finflow.*).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Execute full migration & verification in a transaction, then roll back.",
    )
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Run post-migration parity and accounting identity checks.",
    )
    parser.add_argument(
        "--truncate-target",
        action="store_true",
        help="Truncate target finflow.* tables before migrating (NEVER touches public.*).",
    )
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)
    if not args.source_url:
        parser.error("--source-url (or V1_DATABASE_URL env var) is required.")

    try:
        report = asyncio.run(
            run_migration(
                source_url=args.source_url,
                target_url=args.target_url,
                dry_run=args.dry_run,
                verify=args.verify,
                truncate_target=args.truncate_target,
            )
        )
    except MigrationError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    mode = "DRY-RUN (rolled back)" if report.dry_run else "COMMITTED"
    print(f"FinFlow v1 -> v2 Migration [{mode}]")
    print(
        f"  users={report.users_migrated}, categories={report.categories_migrated}, "
        f"physical_accounts={report.physical_accounts_migrated}, "
        f"synthetic_accounts={report.synthetic_accounts_created}"
    )
    print(
        f"  transactions={report.transactions_migrated}, "
        f"synthetic_transactions={report.synthetic_transactions_created}, "
        f"ledger_entries={report.ledger_entries_created}"
    )
    print(
        f"  debts={report.debts_migrated}, settlements={report.debt_settlements_migrated}, "
        f"loan_increases={report.loan_increases_migrated}"
    )
    if report.quarantined_transactions:
        print(f"  quarantined_transactions={len(report.quarantined_transactions)}")
        for q in report.quarantined_transactions:
            print(f"    - {q}")
    if report.quarantined_payments:
        print(f"  quarantined_payments={len(report.quarantined_payments)}")
        for q in report.quarantined_payments:
            print(f"    - {q}")
    if report.drift_adjustments:
        print(f"  drift_adjustments={len(report.drift_adjustments)}")
        for d in report.drift_adjustments:
            print(f"    - {d}")
    if report.warnings:
        print(f"  warnings={len(report.warnings)}")
        for w in report.warnings:
            print(f"    - {w}")
    if report.verification_passed is not None:
        print(f"  verification_passed={report.verification_passed} ({report.verification_details})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
