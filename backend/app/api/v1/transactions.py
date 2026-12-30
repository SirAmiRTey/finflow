import logging
import uuid
from typing import List, Optional, Tuple
from datetime import date
from fastapi import APIRouter, Depends, Header, HTTPException, Response, status, Query
from sqlalchemy import distinct, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.category import Category
from backend.app.models.account import Account
from backend.app.models.debt import DebtSettlement
from backend.app.schemas.analytics import TimeRange
from backend.app.schemas.transaction import (
    TransactionCreate, TransactionUpdate, QuickEntryCreate, TransactionRead, LedgerEntryRead
)
from backend.app.api.v1.deps import get_current_user
from backend.app.services.analytics_service import resolve_range_context
from backend.app.services.category_utils import get_accessible_category, get_or_create_fallback_category
from backend.app.services.currency import ktoman_to_rials, rials_to_ktoman, format_ktoman
from backend.app.services.idempotency import (
    IDEMPOTENCY_HEADER,
    begin_idempotency,
    complete_idempotency,
    compute_request_hash,
    is_duplicate_reference_error,
)
from backend.app.services.jalali import parse_jalali_date, gregorian_to_jalali, get_jalali_month_range, tehran_today
from backend.app.services.ledger_engine import LedgerEngine, FinancialLedgerImbalanceError

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/transactions", tags=["transactions"])

_NON_EDITABLE_SUBTYPES = {"loan_receivable", "loan_payable"}


def _is_structural_account(acc: Optional[Account]) -> bool:
    if not acc:
        return False
    return acc.account_type.upper() == "EQUITY" or (acc.subtype or "").lower() in _NON_EDITABLE_SUBTYPES


def _parse_optional_tx_date(date_str: str) -> date:
    """Parses Jalali or ISO Gregorian date strings, raising HTTP 422 on invalid input."""
    try:
        _, _, _, tx_date = parse_jalali_date(date_str)
        return tx_date
    except Exception:
        try:
            return date.fromisoformat(date_str.strip())
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"فرمت تاریخ نامعتبر است: {date_str}"
            )


def _infer_editable_shape(
    entries: List[LedgerEntry],
) -> Tuple[Optional[str], Optional[uuid.UUID], Optional[uuid.UUID], int]:
    """Infers (type, account_id, to_account_id, amount_irr) from standard 2-leg ledger entries."""
    total_debit = sum(e.amount for e in entries if e.entry_type == "DEBIT")
    debits = [e for e in entries if e.entry_type == "DEBIT"]
    credits = [e for e in entries if e.entry_type == "CREDIT"]

    if len(debits) != 1 or len(credits) != 1:
        return None, None, None, total_debit

    d_entry, c_entry = debits[0], credits[0]
    d_type = d_entry.account.account_type.upper() if d_entry.account else ""
    c_type = c_entry.account.account_type.upper() if c_entry.account else ""

    if d_type == "EXPENSE":
        return "EXPENSE", c_entry.account_id, None, total_debit
    if c_type == "INCOME":
        return "INCOME", d_entry.account_id, None, total_debit
    if d_type == "ASSET" and c_type == "ASSET":
        return "TRANSFER", c_entry.account_id, d_entry.account_id, total_debit

    return None, None, None, total_debit


def serialize_transaction(tx: Transaction) -> TransactionRead:
    entries_read = []
    total_amount = 0
    for e in tx.ledger_entries:
        entries_read.append(
            LedgerEntryRead(
                id=e.id,
                account_id=e.account_id,
                account_name=e.account.name if e.account else None,
                account_type=e.account.account_type if e.account else None,
                account_subtype=e.account.subtype if e.account else None,
                entry_type=e.entry_type,
                amount_irr=e.amount,
                amount_ktoman=rials_to_ktoman(e.amount),
                notes=e.notes
            )
        )
        if e.entry_type == "DEBIT":
            total_amount += e.amount

    return TransactionRead(
        id=tx.id,
        user_id=tx.user_id,
        transaction_date=tx.transaction_date,
        transaction_time=tx.transaction_time,
        jalali_date=tx.jalali_date,
        jalali_year=tx.jalali_year,
        jalali_month=tx.jalali_month,
        jalali_day=tx.jalali_day,
        description=tx.description,
        reference_number=tx.reference_number,
        source=tx.source,
        status=tx.status,
        category_id=tx.category_id,
        category_name=tx.category.name if tx.category else None,
        category_icon=tx.category.icon if tx.category else None,
        category_color=tx.category.color if tx.category else None,
        amount_irr=total_amount,
        amount_ktoman=rials_to_ktoman(total_amount),
        amount_formatted=format_ktoman(total_amount),
        entries=entries_read,
        created_at=tx.created_at
    )


@router.post("/quick-entry", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_quick_entry(
    entry_in: QuickEntryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, alias=IDEMPOTENCY_HEADER),
):
    """
    Sub-3s quick entry endpoint:
    Converts amount in k-Toman to exact IRR and writes balanced double-entry.
    """
    user_id = current_user.id
    request_hash = compute_request_hash(entry_in)

    try:
        claim = await begin_idempotency(
            db=db,
            user_id=user_id,
            endpoint="POST /api/v1/transactions/quick-entry",
            raw_key=idempotency_key,
            request_hash=request_hash,
        )
        if claim.replay_response is not None:
            return claim.replay_response

        amount_irr = ktoman_to_rials(entry_in.amount_ktoman)
        if amount_irr <= 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="مبلغ تراکنش باید بزرگتر از صفر باشد."
            )

        # Resolve date strictly (422 on invalid input)
        tx_date = _parse_optional_tx_date(entry_in.date) if entry_in.date else tehran_today()
        entry_type = entry_in.type.upper()

        if entry_type == "TRANSFER":
            if not entry_in.to_account_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="برای انتقال بین حساب‌ها، حساب مقصد الزامی است."
                )
            if entry_in.account_id == entry_in.to_account_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="حساب مبدا و مقصد نمی‌توانند یکسان باشند."
                )
            tx = await LedgerEngine.create_transfer(
                session=db,
                user_id=user_id,
                amount_irr=amount_irr,
                from_account_id=entry_in.account_id,
                to_account_id=entry_in.to_account_id,
                description=entry_in.description,
                tx_date=tx_date
            )
        elif entry_type == "INCOME":
            category = None
            if entry_in.category_id:
                category = await get_accessible_category(db, current_user.id, entry_in.category_id)
                if not category:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")
            if not category:
                category = await get_or_create_fallback_category(
                    db, current_user.id, "salary", "INCOME", "درآمد"
                )

            tx = await LedgerEngine.create_quick_income(
                session=db,
                user_id=current_user.id,
                amount_irr=amount_irr,
                bank_account_id=entry_in.account_id,
                category=category,
                description=entry_in.description,
                tx_date=tx_date,
                raw_sms=entry_in.raw_sms
            )
        else:  # EXPENSE
            category = None
            if entry_in.category_id:
                category = await get_accessible_category(db, current_user.id, entry_in.category_id)
                if not category:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")
            if not category:
                category = await get_or_create_fallback_category(
                    db, current_user.id, "other", "EXPENSE", "متفرقه"
                )

            tx = await LedgerEngine.create_quick_expense(
                session=db,
                user_id=current_user.id,
                amount_irr=amount_irr,
                bank_account_id=entry_in.account_id,
                category=category,
                description=entry_in.description,
                tx_date=tx_date,
                raw_sms=entry_in.raw_sms
            )

        # Reload with relationships before single atomic commit
        q = select(Transaction).options(
            selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
            selectinload(Transaction.category)
        ).where(Transaction.id == tx.id)
        full_tx = (await db.execute(q)).scalar_one()
        response_data = serialize_transaction(full_tx)
        complete_idempotency(
            claim.record,
            status.HTTP_201_CREATED,
            response_data.model_dump(mode="json"),
        )
        await db.commit()
        return response_data

    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError as exc:
        await db.rollback()
        detail = (
            "تراکنش با این شماره پیگیری قبلاً ثبت شده است."
            if is_duplicate_reference_error(exc)
            else "درخواست تکراری یا تعارض در ثبت تراکنش رخ داد."
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)
    except FinancialLedgerImbalanceError:
        await db.rollback()
        logger.warning("Ledger imbalance in quick entry for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="سند حسابداری متوازن نیست."
        )
    except ValueError:
        await db.rollback()
        logger.warning("Invalid quick entry payload for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات حساب یا تراکنش نامعتبر است."
        )
    except Exception:
        await db.rollback()
        logger.exception("Unexpected error in create_quick_entry for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="خطای داخلی در ثبت تراکنش رخ داد."
        )


@router.post("/", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_transaction(
    tx_in: TransactionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, alias=IDEMPOTENCY_HEADER),
):
    user_id = current_user.id
    request_hash = compute_request_hash(tx_in)

    try:
        claim = await begin_idempotency(
            db=db,
            user_id=user_id,
            endpoint="POST /api/v1/transactions/",
            raw_key=idempotency_key,
            request_hash=request_hash,
        )
        if claim.replay_response is not None:
            return claim.replay_response

        if tx_in.category_id:
            cat = await get_accessible_category(db, current_user.id, tx_in.category_id)
            if not cat:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")

        entries_data = [
            {
                "account_id": e.account_id,
                "entry_type": e.entry_type,
                "amount": e.amount_irr,
                "notes": e.notes
            }
            for e in tx_in.entries
        ]

        ref_num = tx_in.reference_number.strip() or None if tx_in.reference_number is not None else None
        tx = await LedgerEngine.post_transaction(
            session=db,
            user_id=user_id,
            tx_date=tx_in.transaction_date,
            tx_time=tx_in.transaction_time,
            description=tx_in.description,
            entries_data=entries_data,
            category_id=tx_in.category_id,
            reference_number=ref_num
        )

        q = select(Transaction).options(
            selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
            selectinload(Transaction.category)
        ).where(Transaction.id == tx.id)
        full_tx = (await db.execute(q)).scalar_one()
        response_data = serialize_transaction(full_tx)
        complete_idempotency(
            claim.record,
            status.HTTP_201_CREATED,
            response_data.model_dump(mode="json"),
        )
        await db.commit()
        return response_data

    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError as exc:
        await db.rollback()
        detail = (
            "تراکنش با این شماره پیگیری قبلاً ثبت شده است."
            if is_duplicate_reference_error(exc)
            else "درخواست تکراری یا تعارض در ثبت سند رخ داد."
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)
    except FinancialLedgerImbalanceError:
        await db.rollback()
        logger.warning("Ledger imbalance in create_transaction for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="سند حسابداری متوازن نیست."
        )
    except ValueError:
        await db.rollback()
        logger.warning("Invalid transaction payload for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات حساب یا تراکنش نامعتبر است."
        )
    except Exception:
        await db.rollback()
        logger.exception("Unexpected error in create_transaction for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="خطای داخلی در ثبت سند رخ داد."
        )


@router.get("/", response_model=List[TransactionRead])
async def list_transactions(
    response: Response,
    range: Optional[TimeRange] = Query(None, description="Time range filter"),
    year: Optional[int] = Query(None, description="Jalali Year"),
    month: Optional[int] = Query(None, description="Jalali Month"),
    account_id: Optional[uuid.UUID] = None,
    category_id: Optional[uuid.UUID] = None,
    search: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    conditions = [
        Transaction.user_id == current_user.id,
        Transaction.status != "VOIDED",
    ]

    if range is not None:
        if range == "month" and month is not None and (month < 1 or month > 12):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="ماه شمسی باید بین ۱ تا ۱۲ باشد.")
        start_d, end_d, _, _, _ = resolve_range_context(range, year, month)
        if start_d is not None:
            conditions.append(Transaction.transaction_date >= start_d)
        if end_d is not None:
            conditions.append(Transaction.transaction_date <= end_d)
    elif year and month:
        if month < 1 or month > 12:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="ماه شمسی باید بین ۱ تا ۱۲ باشد.")
        start_d, end_d = get_jalali_month_range(year, month)
        conditions.append(Transaction.transaction_date >= start_d)
        conditions.append(Transaction.transaction_date <= end_d)
    elif year:
        conditions.append(Transaction.jalali_year == year)

    if category_id:
        conditions.append(Transaction.category_id == category_id)

    if search:
        escaped_search = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped_search}%"
        conditions.append(
            Transaction.description.ilike(pattern, escape="\\")
            | Transaction.reference_number.ilike(pattern, escape="\\")
        )

    count_query = select(func.count(distinct(Transaction.id))).where(*conditions)
    query = (
        select(Transaction)
        .options(
            selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
            selectinload(Transaction.category),
        )
        .where(*conditions)
    )

    if account_id:
        count_query = count_query.join(Transaction.ledger_entries).where(LedgerEntry.account_id == account_id)
        query = query.join(Transaction.ledger_entries).where(LedgerEntry.account_id == account_id).distinct()

    total_count = int((await db.execute(count_query)).scalar_one() or 0)
    response.headers["X-Total-Count"] = str(total_count)

    query = (
        query.order_by(
            Transaction.transaction_date.desc(),
            Transaction.created_at.desc(),
            Transaction.id.desc(),
        )
        .offset(offset)
        .limit(limit)
    )
    res = await db.execute(query)
    txs = res.scalars().all()
    return [serialize_transaction(tx) for tx in txs]


@router.patch("/{tx_id}", response_model=TransactionRead)
async def update_transaction(
    tx_id: uuid.UUID,
    tx_in: TransactionUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Atomically updates a posted EXPENSE, INCOME, or TRANSFER transaction:
    locks the transaction and all affected old+new accounts in sorted UUID order,
    reverses old ledger deltas, deletes old entries, and posts balanced new entries.
    """
    tx_res = await db.execute(
        select(Transaction)
        .where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
        .with_for_update()
    )
    tx = tx_res.scalar_one_or_none()
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="تراکنش مورد نظر یافت نشد.")

    if tx.status == "VOIDED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="تراکنش باطل‌شده (VOIDED) قابل ویرایش نیست.",
        )

    settlement_id = (
        await db.execute(select(DebtSettlement.id).where(DebtSettlement.transaction_id == tx.id))
    ).scalar_one_or_none()
    if settlement_id is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="تراکنش‌های تسویه بدهی/طلب قابل ویرایش نیستند.",
        )

    old_entries = (
        await db.execute(
            select(LedgerEntry)
            .options(selectinload(LedgerEntry.account))
            .where(LedgerEntry.transaction_id == tx.id)
        )
    ).scalars().all()

    if any(_is_structural_account(e.account) for e in old_entries):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="تراکنش‌های ساختاری (سرمایه اولیه یا وام/بدهی) قابل ویرایش نیستند.",
        )

    cur_type, cur_account_id, cur_to_account_id, cur_amount_irr = _infer_editable_shape(old_entries)
    fields_set = tx_in.model_fields_set

    new_type = tx_in.type.upper() if ("type" in fields_set and tx_in.type) else cur_type
    if new_type not in ("EXPENSE", "INCOME", "TRANSFER"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="این تراکنش با قالب قابل ویرایش استاندارد مطابقت ندارد.",
        )

    if "amount_ktoman" in fields_set and tx_in.amount_ktoman is not None:
        new_amount_irr = ktoman_to_rials(tx_in.amount_ktoman)
    else:
        new_amount_irr = cur_amount_irr
    if new_amount_irr <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="مبلغ تراکنش باید بزرگتر از صفر باشد.",
        )

    new_account_id = tx_in.account_id if ("account_id" in fields_set and tx_in.account_id is not None) else cur_account_id
    if not new_account_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="حساب مبدا الزامی است.")

    new_to_account_id = tx_in.to_account_id if "to_account_id" in fields_set else cur_to_account_id
    new_description = tx_in.description if "description" in fields_set else tx.description

    if "date" in fields_set and tx_in.date is not None:
        tx_date = _parse_optional_tx_date(tx_in.date)
        j_year, j_month, j_day, j_date_str = gregorian_to_jalali(tx_date)
    else:
        tx_date = tx.transaction_date
        j_year, j_month, j_day, j_date_str = tx.jalali_year, tx.jalali_month, tx.jalali_day, tx.jalali_date

    # Resolve target category & entries spec before locking all accounts
    if new_type == "TRANSFER":
        if not new_to_account_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="برای انتقال بین حساب‌ها، حساب مقصد الزامی است.",
            )
        if new_to_account_id == new_account_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="حساب مبدا و مقصد نمی‌توانند یکسان باشند.",
            )
        new_category_id = None
        new_entries_spec = [
            (new_to_account_id, "DEBIT", "انتقال ورودی"),
            (new_account_id, "CREDIT", "انتقال خروجی"),
        ]
        selected_user_accounts = {new_account_id, new_to_account_id}
        new_account_ids = {new_account_id, new_to_account_id}
    else:
        category: Optional[Category] = None
        if "category_id" in fields_set and tx_in.category_id is not None:
            category = await get_accessible_category(db, current_user.id, tx_in.category_id)
            if not category:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")
            if category.type.upper() != new_type:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="نوع دسته‌بندی با نوع تراکنش مطابقت ندارد.",
                )
        elif tx.category_id and not ("category_id" in fields_set and tx_in.category_id is None):
            existing_cat = await get_accessible_category(db, current_user.id, tx.category_id)
            if existing_cat and existing_cat.type.upper() == new_type:
                category = existing_cat

        if not category:
            if new_type == "INCOME":
                category = await get_or_create_fallback_category(db, current_user.id, "salary", "INCOME", "درآمد")
            else:
                category = await get_or_create_fallback_category(db, current_user.id, "other", "EXPENSE", "متفرقه")

        new_category_id = category.id
        category_acc = await LedgerEngine.get_or_create_category_account(db, current_user.id, category)
        if new_type == "EXPENSE":
            new_entries_spec = [
                (category_acc.id, "DEBIT", f"هزینه {category.name}"),
                (new_account_id, "CREDIT", "برداشت از حساب"),
            ]
        else:
            new_entries_spec = [
                (new_account_id, "DEBIT", "واریز به حساب"),
                (category_acc.id, "CREDIT", f"درآمد {category.name}"),
            ]
        selected_user_accounts = {new_account_id}
        new_account_ids = {new_account_id, category_acc.id}

    # Lock all affected old + new accounts in deterministic sorted UUID order
    affected_ids = sorted({e.account_id for e in old_entries} | new_account_ids)
    acc_res = await db.execute(
        select(Account)
        .where(Account.id.in_(affected_ids), Account.user_id == current_user.id)
        .order_by(Account.id.asc())
        .with_for_update()
    )
    accounts_map = {acc.id: acc for acc in acc_res.scalars().all()}

    if not new_account_ids.issubset(accounts_map.keys()):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="حساب مورد نظر یافت نشد.")

    for uid_check in selected_user_accounts:
        if _is_structural_account(accounts_map[uid_check]):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="امکان ثبت تراکنش ویرایشی روی حساب‌های سرمایه یا وام وجود ندارد.",
            )

    # Reverse old balances and delete old entries
    for old_entry in old_entries:
        acc = accounts_map.get(old_entry.account_id)
        if acc:
            rev_type = "CREDIT" if old_entry.entry_type == "DEBIT" else "DEBIT"
            acc.balance_cached += LedgerEngine.calculate_account_balance_delta(
                acc.account_type, rev_type, old_entry.amount
            )
        await db.delete(old_entry)
    await db.flush()

    # Validate & insert balanced new entries
    total_debit = sum(new_amount_irr for _, etype, _ in new_entries_spec if etype == "DEBIT")
    total_credit = sum(new_amount_irr for _, etype, _ in new_entries_spec if etype == "CREDIT")
    if total_debit != total_credit or total_debit <= 0:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="عدم توازن در سند حسابداری.")

    for acc_id, etype, note in new_entries_spec:
        acc = accounts_map[acc_id]
        db.add(
            LedgerEntry(
                transaction_id=tx.id,
                account_id=acc.id,
                entry_type=etype,
                amount=new_amount_irr,
                notes=note,
            )
        )
        acc.balance_cached += LedgerEngine.calculate_account_balance_delta(
            acc.account_type, etype, new_amount_irr
        )

    tx.description = new_description
    tx.category_id = new_category_id
    tx.transaction_date = tx_date
    tx.jalali_date = j_date_str
    tx.jalali_year = j_year
    tx.jalali_month = j_month
    tx.jalali_day = j_day

    await db.commit()

    q = select(Transaction).options(
        selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
        selectinload(Transaction.category),
    ).where(Transaction.id == tx.id)
    full_tx = (await db.execute(q)).scalar_one()
    return serialize_transaction(full_tx)


@router.delete("/{tx_id}")
async def delete_transaction(
    tx_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    tx_res = await db.execute(
        select(Transaction)
        .options(selectinload(Transaction.ledger_entries))
        .where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
        .with_for_update()
    )
    tx = tx_res.scalar_one_or_none()
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="تراکنش مورد نظر یافت نشد.")

    if tx.status == "VOIDED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="تراکنش باطل‌شده (VOIDED) قابل حذف نیست.",
        )

    settlement_id = (
        await db.execute(select(DebtSettlement.id).where(DebtSettlement.transaction_id == tx.id))
    ).scalars().first()
    if settlement_id is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="تراکنش‌های تسویه بدهی/طلب قابل حذف نیستند.",
        )

    entries = (
        await db.execute(
            select(LedgerEntry)
            .options(selectinload(LedgerEntry.account))
            .where(LedgerEntry.transaction_id == tx.id)
        )
    ).scalars().all()

    if any(_is_structural_account(e.account) for e in entries):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="تراکنش‌های ساختاری (سرمایه اولیه یا وام/بدهی) قابل حذف نیستند.",
        )

    # Lock all affected accounts in deterministic ascending UUID order
    account_ids = sorted({e.account_id for e in entries})
    if account_ids:
        acc_res = await db.execute(
            select(Account)
            .where(Account.id.in_(account_ids), Account.user_id == current_user.id)
            .order_by(Account.id.asc())
            .with_for_update()
        )
        accounts_map = {acc.id: acc for acc in acc_res.scalars().all()}

        # Reverse account balances on locked rows
        for entry in entries:
            acc = accounts_map.get(entry.account_id)
            if acc:
                rev_type = "CREDIT" if entry.entry_type == "DEBIT" else "DEBIT"
                acc.balance_cached += LedgerEngine.calculate_account_balance_delta(
                    acc.account_type, rev_type, entry.amount
                )

    await db.delete(tx)
    await db.commit()
    return {"success": True, "message": "تراکنش حذف و تراز حساب‌ها به روزرسانی شد."}
