import uuid
from datetime import datetime, timezone, timedelta
from decimal import Decimal
from typing import List, Literal, Optional
from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUserDep, SessionDep
from app.core.jalali import format_jalali_date_str, to_jalali_components
from app.models.account import Account
from app.models.category import Category
from app.models.debt import Debt, DebtPayment
from app.models.transaction import Transaction
from app.schemas.debt import (
    DebtCreate,
    DebtOut,
    DebtPaymentCreate,
    DebtPaymentOut,
    DebtSummaryOut,
    DebtUpdate,
)

router = APIRouter(prefix="/debts", tags=["Debts & Credits"])


async def get_or_create_debt_category(
    db: SessionDep,
    user_id: uuid.UUID,
    cat_type: str,
) -> Category:
    """Finds or creates a standard category for Debt/Lending transactions."""
    cat_name = "Lending & Debt" if cat_type == "expense" else "Debt Repayment & Loan"
    stmt = select(Category).where(
        Category.type == cat_type,
        or_(
            Category.name.ilike("%lending%"),
            Category.name.ilike("%debt%"),
            Category.name.ilike("%loan%"),
        ),
        or_(Category.is_system == True, Category.user_id == user_id),  # noqa: E712
    )
    res = await db.execute(stmt)
    cat = res.scalars().first()
    if not cat:
        color = "#10B981" if cat_type == "income" else "#F43F5E"
        cat = Category(
            user_id=user_id,
            name=cat_name,
            type=cat_type,
            icon="hand-coins",
            color_hex=color,
            is_system=False,
        )
        db.add(cat)
        await db.flush()
    return cat


def compute_debt_fields(debt: Debt, now_utc: datetime) -> DebtOut:
    """Helper to attach dynamic computed fields (is_overdue, days_until_due) to DebtOut."""
    now_date = now_utc.date()
    is_overdue = False
    days_until_due: Optional[int] = None

    if debt.due_date is not None:
        debt_due_date = debt.due_date.date()
        days_until_due = (debt_due_date - now_date).days
        if debt.status != "settled" and debt.remaining_amount > 0 and days_until_due < 0:
            is_overdue = True

    display_status = debt.status
    if is_overdue:
        display_status = "overdue"

    payments_out = [
        DebtPaymentOut(
            id=p.id,
            debt_id=p.debt_id,
            account_id=p.account_id,
            transaction_id=getattr(p, "transaction_id", None),
            type=getattr(p, "type", "repayment") or "repayment",
            amount=p.amount,
            payment_date=p.payment_date,
            j_payment_date=p.j_payment_date,
            notes=p.notes,
            created_at=p.created_at,
        )
        for p in debt.payments
    ]

    return DebtOut(
        id=debt.id,
        user_id=debt.user_id,
        account_id=debt.account_id,
        transaction_id=getattr(debt, "transaction_id", None),
        person_name=debt.person_name,
        type=debt.type,  # type: ignore[arg-type]
        amount=debt.amount,
        remaining_amount=debt.remaining_amount,
        status=display_status,
        description=debt.description,
        contact_info=debt.contact_info,
        due_date=debt.due_date,
        j_due_date=debt.j_due_date,
        issue_date=debt.issue_date,
        j_issue_date=debt.j_issue_date,
        days_until_due=days_until_due,
        is_overdue=is_overdue,
        payments_count=len(debt.payments),
        payments=payments_out,
        created_at=debt.created_at,
        updated_at=debt.updated_at,
    )


async def fetch_debt_with_payments(
    db: SessionDep,
    debt_id: uuid.UUID,
    user_id: uuid.UUID,
) -> Optional[Debt]:
    stmt = (
        select(Debt)
        .where(Debt.id == debt_id, Debt.user_id == user_id)
        .options(selectinload(Debt.payments))
    )
    res = await db.execute(stmt)
    return res.scalar_one_or_none()


@router.get(
    "/summary",
    response_model=DebtSummaryOut,
    summary="Debts & Credits Executive Summary",
    description="Calculates consolidated receivables, payables, net balance, and urgent overdue counts.",
)
async def get_debt_summary(
    current_user: CurrentUserDep,
    db: SessionDep,
) -> DebtSummaryOut:
    now_utc = datetime.now(timezone.utc)
    seven_days_later = now_utc + timedelta(days=7)

    stmt = (
        select(Debt)
        .where(Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
        .order_by(Debt.due_date.asc().nulls_last(), Debt.remaining_amount.desc())
    )
    result = await db.execute(stmt)
    all_debts = result.scalars().all()

    total_lent = Decimal("0.00")
    total_borrowed = Decimal("0.00")
    remaining_lent = Decimal("0.00")
    remaining_borrowed = Decimal("0.00")
    active_lent_count = 0
    active_borrowed_count = 0
    overdue_count = 0
    overdue_amount = Decimal("0.00")
    due_soon_count = 0
    settled_count = 0
    settled_amount = Decimal("0.00")
    urgent_candidates: List[Debt] = []

    for d in all_debts:
        if d.status == "settled" or d.remaining_amount <= 0:
            settled_count += 1
            settled_amount += d.amount
            continue

        # Active debt
        if d.type == "lent":
            total_lent += d.amount
            remaining_lent += d.remaining_amount
            active_lent_count += 1
        elif d.type == "borrowed":
            total_borrowed += d.amount
            remaining_borrowed += d.remaining_amount
            active_borrowed_count += 1

        is_overdue = False
        is_due_soon = False
        if d.due_date:
            if d.due_date < now_utc:
                is_overdue = True
                overdue_count += 1
                overdue_amount += d.remaining_amount
            elif d.due_date <= seven_days_later:
                is_due_soon = True
                due_soon_count += 1

        if is_overdue or is_due_soon or len(urgent_candidates) < 5:
            urgent_candidates.append(d)

    net_balance = remaining_lent - remaining_borrowed

    # Sort urgent candidates: overdues first, then earliest due date
    def urgent_sort_key(debt: Debt):
        is_od = debt.due_date is not None and debt.due_date < now_utc
        due_ts = debt.due_date.timestamp() if debt.due_date else float("inf")
        return (not is_od, due_ts, -float(debt.remaining_amount))

    urgent_candidates.sort(key=urgent_sort_key)
    recent_urgent = [compute_debt_fields(d, now_utc) for d in urgent_candidates[:4]]

    return DebtSummaryOut(
        total_lent=total_lent,
        total_borrowed=total_borrowed,
        remaining_lent=remaining_lent,
        remaining_borrowed=remaining_borrowed,
        net_balance=net_balance,
        active_lent_count=active_lent_count,
        active_borrowed_count=active_borrowed_count,
        overdue_count=overdue_count,
        overdue_amount=overdue_amount,
        due_soon_count=due_soon_count,
        settled_count=settled_count,
        settled_amount=settled_amount,
        currency_symbol="k-Toman",
        recent_urgent_debts=recent_urgent,
    )


@router.get(
    "",
    response_model=List[DebtOut],
    summary="List all debts & credits",
    description="Fetches debts with filters for type ('lent' / 'borrowed'), status, and search query.",
)
async def list_debts(
    current_user: CurrentUserDep,
    db: SessionDep,
    type: Optional[Literal["lent", "borrowed"]] = Query(None, description="Filter by lent or borrowed"),
    status_filter: Optional[str] = Query(None, alias="status", description="Filter by pending, partially_paid, settled, overdue, or active"),
    search: Optional[str] = Query(None, description="Search counterparty name or description"),
    sort_by: Optional[str] = Query("due_date", description="Sort by: due_date, created_at, amount, remaining_amount, person_name"),
    order: Optional[Literal["asc", "desc"]] = Query("asc", description="Sort order"),
) -> List[DebtOut]:
    now_utc = datetime.now(timezone.utc)

    stmt = (
        select(Debt)
        .where(Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
    )

    if type:
        stmt = stmt.where(Debt.type == type)

    if status_filter:
        s = status_filter.strip().lower()
        if s == "active":
            stmt = stmt.where(Debt.status != "settled", Debt.remaining_amount > 0)
        elif s == "overdue":
            stmt = stmt.where(
                Debt.status != "settled",
                Debt.remaining_amount > 0,
                Debt.due_date.is_not(None),
                Debt.due_date < now_utc,
            )
        elif s in {"pending", "partially_paid", "settled"}:
            stmt = stmt.where(Debt.status == s)

    if search:
        search_term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Debt.person_name.ilike(search_term),
                Debt.description.ilike(search_term),
                Debt.contact_info.ilike(search_term),
            )
        )

    # Sorting
    if sort_by == "created_at":
        stmt = stmt.order_by(Debt.created_at.desc() if order == "desc" else Debt.created_at.asc())
    elif sort_by == "amount":
        stmt = stmt.order_by(Debt.amount.desc() if order == "desc" else Debt.amount.asc())
    elif sort_by == "remaining_amount":
        stmt = stmt.order_by(Debt.remaining_amount.desc() if order == "desc" else Debt.remaining_amount.asc())
    elif sort_by == "person_name":
        stmt = stmt.order_by(Debt.person_name.desc() if order == "desc" else Debt.person_name.asc())
    else:  # default 'due_date'
        if order == "desc":
            stmt = stmt.order_by(Debt.due_date.desc().nulls_last(), Debt.created_at.desc())
        else:
            stmt = stmt.order_by(Debt.due_date.asc().nulls_last(), Debt.created_at.desc())

    result = await db.execute(stmt)
    debts = result.scalars().all()

    return [compute_debt_fields(d, now_utc) for d in debts]


@router.post(
    "",
    response_model=DebtOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new debt or credit entry",
    description="Registers money lent to someone (they owe me) or borrowed from someone (I owe them).",
)
async def create_debt(
    payload: DebtCreate,
    current_user: CurrentUserDep,
    db: SessionDep,
) -> DebtOut:
    now_utc = datetime.now(timezone.utc)
    issue_dt = payload.issue_date or now_utc

    tx_id = None
    # Verify account ownership and reconcile balance if requested
    if payload.account_id:
        acc_stmt = (
            select(Account)
            .where(Account.id == payload.account_id, Account.user_id == current_user.id)
            .with_for_update()
        )
        acc_res = await db.execute(acc_stmt)
        account = acc_res.scalar_one_or_none()
        if not account:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected account not found or does not belong to you.",
            )

        if payload.update_account_balance:
            if payload.type == "lent":
                # Money lent to person -> Expense (money leaves my account)
                account.current_balance -= payload.amount
                if payload.category_id:
                    cat_id = payload.category_id
                else:
                    cat = await get_or_create_debt_category(db, current_user.id, "expense")
                    cat_id = cat.id
                tx = Transaction(
                    user_id=current_user.id,
                    account_id=account.id,
                    category_id=cat_id,
                    type="expense",
                    amount=payload.amount,
                    description=f"Loan to {payload.person_name.strip()}",
                    transaction_date=issue_dt,
                    **Transaction.populate_jalali_fields(issue_dt),
                )
                db.add(tx)
                await db.flush()
                tx_id = tx.id
            elif payload.type == "borrowed":
                # Money borrowed from person -> Income (money enters my account)
                account.current_balance += payload.amount
                if payload.category_id:
                    cat_id = payload.category_id
                else:
                    cat = await get_or_create_debt_category(db, current_user.id, "income")
                    cat_id = cat.id
                tx = Transaction(
                    user_id=current_user.id,
                    account_id=account.id,
                    category_id=cat_id,
                    type="income",
                    amount=payload.amount,
                    description=f"Loan from {payload.person_name.strip()}",
                    transaction_date=issue_dt,
                    **Transaction.populate_jalali_fields(issue_dt),
                )
                db.add(tx)
                await db.flush()
                tx_id = tx.id

    j_issue = format_jalali_date_str(issue_dt) or ""
    j_due = format_jalali_date_str(payload.due_date) if payload.due_date else None

    new_debt = Debt(
        user_id=current_user.id,
        account_id=payload.account_id,
        transaction_id=tx_id,
        person_name=payload.person_name.strip(),
        type=payload.type,
        amount=payload.amount,
        remaining_amount=payload.amount,
        status="pending",
        description=payload.description.strip() if payload.description else None,
        contact_info=payload.contact_info.strip() if payload.contact_info else None,
        issue_date=issue_dt,
        j_issue_date=j_issue,
        due_date=payload.due_date,
        j_due_date=j_due,
    )

    db.add(new_debt)
    await db.commit()
    saved = await fetch_debt_with_payments(db, new_debt.id, current_user.id)
    if not saved:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to reload created debt.")
    return compute_debt_fields(saved, now_utc)


@router.get(
    "/{debt_id}",
    response_model=DebtOut,
    summary="Get single debt details",
)
async def get_debt(
    debt_id: uuid.UUID,
    current_user: CurrentUserDep,
    db: SessionDep,
) -> DebtOut:
    now_utc = datetime.now(timezone.utc)
    stmt = (
        select(Debt)
        .where(Debt.id == debt_id, Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
    )
    result = await db.execute(stmt)
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Debt record not found.",
        )
    return compute_debt_fields(debt, now_utc)


@router.put(
    "/{debt_id}",
    response_model=DebtOut,
    summary="Update a debt entry",
)
async def update_debt(
    debt_id: uuid.UUID,
    payload: DebtUpdate,
    current_user: CurrentUserDep,
    db: SessionDep,
) -> DebtOut:
    now_utc = datetime.now(timezone.utc)
    stmt = (
        select(Debt)
        .where(Debt.id == debt_id, Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
        .with_for_update()
    )
    result = await db.execute(stmt)
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Debt record not found.",
        )

    if payload.person_name is not None:
        debt.person_name = payload.person_name.strip()
    if payload.type is not None:
        debt.type = payload.type
    if payload.description is not None:
        debt.description = payload.description.strip() if payload.description else None
    if payload.contact_info is not None:
        debt.contact_info = payload.contact_info.strip() if payload.contact_info else None
    if payload.due_date is not None:
        debt.due_date = payload.due_date
        debt.j_due_date = format_jalali_date_str(payload.due_date)
    if payload.account_id is not None:
        debt.account_id = payload.account_id

    if payload.amount is not None:
        total_paid = sum((p.amount for p in debt.payments), Decimal("0.00"))
        if payload.amount < total_paid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"New amount ({payload.amount}) cannot be less than already settled payments ({total_paid}).",
            )
        debt.amount = payload.amount
        debt.remaining_amount = payload.amount - total_paid
        if debt.remaining_amount == Decimal("0.00"):
            debt.status = "settled"
        elif total_paid > Decimal("0.00"):
            debt.status = "partially_paid"
        else:
            debt.status = "pending"

    await db.commit()
    saved = await fetch_debt_with_payments(db, debt.id, current_user.id)
    if not saved:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to reload updated debt.")
    return compute_debt_fields(saved, now_utc)


@router.delete(
    "/{debt_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a debt entry",
)
async def delete_debt(
    debt_id: uuid.UUID,
    current_user: CurrentUserDep,
    db: SessionDep,
) -> None:
    stmt = (
        select(Debt)
        .where(Debt.id == debt_id, Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
    )
    result = await db.execute(stmt)
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Debt record not found.",
        )

    # Revert linked transaction for initial debt creation if present
    if debt.transaction_id:
        tx_stmt = select(Transaction).where(
            Transaction.id == debt.transaction_id, Transaction.user_id == current_user.id
        )
        tx_res = await db.execute(tx_stmt)
        tx = tx_res.scalar_one_or_none()
        if tx:
            acc_stmt = (
                select(Account)
                .where(Account.id == tx.account_id, Account.user_id == current_user.id)
                .with_for_update()
            )
            acc_res = await db.execute(acc_stmt)
            acc = acc_res.scalar_one_or_none()
            if acc:
                if tx.type == "income":
                    acc.current_balance -= tx.amount
                elif tx.type == "expense":
                    acc.current_balance += tx.amount
            await db.delete(tx)

    # Revert linked transactions for child payments if present
    for payment in debt.payments:
        if payment.transaction_id:
            ptx_stmt = select(Transaction).where(
                Transaction.id == payment.transaction_id, Transaction.user_id == current_user.id
            )
            ptx_res = await db.execute(ptx_stmt)
            ptx = ptx_res.scalar_one_or_none()
            if ptx:
                acc_stmt = (
                    select(Account)
                    .where(Account.id == ptx.account_id, Account.user_id == current_user.id)
                    .with_for_update()
                )
                acc_res = await db.execute(acc_stmt)
                acc = acc_res.scalar_one_or_none()
                if acc:
                    if ptx.type == "income":
                        acc.current_balance -= ptx.amount
                    elif ptx.type == "expense":
                        acc.current_balance += ptx.amount
                await db.delete(ptx)

    await db.delete(debt)
    await db.commit()


@router.post(
    "/{debt_id}/payments",
    response_model=DebtOut,
    status_code=status.HTTP_201_CREATED,
    summary="Record settlement payment or loan increase for debt",
    description="Registers a partial repayment (decreases remaining balance) or a loan addition (increases total principal and remaining balance).",
)
async def record_payment(
    debt_id: uuid.UUID,
    payload: DebtPaymentCreate,
    current_user: CurrentUserDep,
    db: SessionDep,
) -> DebtOut:
    now_utc = datetime.now(timezone.utc)
    payment_dt = payload.payment_date or now_utc

    stmt = (
        select(Debt)
        .where(Debt.id == debt_id, Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
        .with_for_update()
    )
    result = await db.execute(stmt)
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Debt record not found.",
        )

    j_payment_date = format_jalali_date_str(payment_dt) or ""
    action_type = payload.type or "repayment"
    eff_account_id = payload.account_id or debt.account_id

    # Handle account balance impact and transaction creation
    tx_id = None
    if eff_account_id and payload.update_account_balance:
        acc_stmt = (
            select(Account)
            .where(Account.id == eff_account_id, Account.user_id == current_user.id)
            .with_for_update()
        )
        acc_res = await db.execute(acc_stmt)
        account = acc_res.scalar_one_or_none()
        if not account:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected account not found or does not belong to you.",
            )

        if debt.type == "lent":
            if action_type == "loan_increase":
                # We lent more money out of our bank account -> Expense
                account.current_balance -= payload.amount
                if payload.category_id:
                    cat_id = payload.category_id
                else:
                    cat = await get_or_create_debt_category(db, current_user.id, "expense")
                    cat_id = cat.id
                note_str = f" ({payload.notes.strip()})" if payload.notes else ""
                tx = Transaction(
                    user_id=current_user.id,
                    account_id=account.id,
                    category_id=cat_id,
                    type="expense",
                    amount=payload.amount,
                    description=f"Additional loan to {debt.person_name}{note_str}",
                    transaction_date=payment_dt,
                    **Transaction.populate_jalali_fields(payment_dt),
                )
                db.add(tx)
                await db.flush()
                tx_id = tx.id
            else:
                # Borrower returned money to our bank account
                account.current_balance += payload.amount
                settlement_mode = getattr(payload, "settlement_mode", "reimbursement")
                if settlement_mode != "balance_only":
                    note_str = f" ({payload.notes.strip()})" if payload.notes else ""
                    if payload.category_id:
                        cat_id = payload.category_id
                    else:
                        cat = await get_or_create_debt_category(db, current_user.id, "income")
                        cat_id = cat.id
                    tx_desc = (
                        f"Payment for service from {debt.person_name}{note_str}"
                        if settlement_mode == "income"
                        else f"Repayment from {debt.person_name}{note_str}"
                    )
                    tx = Transaction(
                        user_id=current_user.id,
                        account_id=account.id,
                        category_id=cat_id,
                        type="income",
                        amount=payload.amount,
                        description=tx_desc,
                        transaction_date=payment_dt,
                        **Transaction.populate_jalali_fields(payment_dt),
                    )
                    db.add(tx)
                    await db.flush()
                    tx_id = tx.id
        elif debt.type == "borrowed":
            if action_type == "loan_increase":
                # We borrowed more money into our bank account -> Income
                account.current_balance += payload.amount
                if payload.category_id:
                    cat_id = payload.category_id
                else:
                    cat = await get_or_create_debt_category(db, current_user.id, "income")
                    cat_id = cat.id
                note_str = f" ({payload.notes.strip()})" if payload.notes else ""
                tx = Transaction(
                    user_id=current_user.id,
                    account_id=account.id,
                    category_id=cat_id,
                    type="income",
                    amount=payload.amount,
                    description=f"Additional borrowing from {debt.person_name}{note_str}",
                    transaction_date=payment_dt,
                    **Transaction.populate_jalali_fields(payment_dt),
                )
                db.add(tx)
                await db.flush()
                tx_id = tx.id
            else:
                # We repaid part of what we owe from our bank account -> Expense
                account.current_balance -= payload.amount
                settlement_mode = getattr(payload, "settlement_mode", "reimbursement")
                if settlement_mode != "balance_only":
                    note_str = f" ({payload.notes.strip()})" if payload.notes else ""
                    if payload.category_id:
                        cat_id = payload.category_id
                    else:
                        cat = await get_or_create_debt_category(db, current_user.id, "expense")
                        cat_id = cat.id
                    tx = Transaction(
                        user_id=current_user.id,
                        account_id=account.id,
                        category_id=cat_id,
                        type="expense",
                        amount=payload.amount,
                        description=f"Debt repayment to {debt.person_name}{note_str}",
                        transaction_date=payment_dt,
                        **Transaction.populate_jalali_fields(payment_dt),
                    )
                    db.add(tx)
                    await db.flush()
                    tx_id = tx.id

    if action_type == "loan_increase":
        # Increasing loan / lending more
        if debt.status == "settled":
            debt.amount = payload.amount
            debt.remaining_amount = payload.amount
        else:
            debt.amount += payload.amount
            debt.remaining_amount += payload.amount

        debt.status = "pending"

        payment = DebtPayment(
            debt_id=debt.id,
            account_id=eff_account_id,
            transaction_id=tx_id,
            type="loan_increase",
            amount=payload.amount,
            payment_date=payment_dt,
            j_payment_date=j_payment_date,
            notes=payload.notes.strip() if payload.notes else None,
        )
        db.add(payment)
    else:
        # Repayment / settlement flow (supports exact settlement, partial payments, and overpayments)
        current_net = debt.remaining_amount if debt.type == "lent" else -debt.remaining_amount
        if debt.status == "settled":
            current_net = Decimal("0.00")

        # In a repayment:
        # If lent: counterparty pays us -> net balance decreases
        # If borrowed: we pay counterparty -> net balance increases towards 0
        if debt.type == "lent":
            new_net = current_net - payload.amount
        else:
            new_net = current_net + payload.amount

        payment = DebtPayment(
            debt_id=debt.id,
            account_id=eff_account_id,
            transaction_id=tx_id,
            type="repayment",
            amount=payload.amount,
            payment_date=payment_dt,
            j_payment_date=j_payment_date,
            notes=payload.notes.strip() if payload.notes else None,
        )
        db.add(payment)

        if new_net > Decimal("0.00"):
            if debt.type == "borrowed":
                # Overpaid a borrowed debt -> position flipped, now they owe us!
                debt.type = "lent"
                debt.amount = new_net
                debt.remaining_amount = new_net
                debt.status = "pending"
            else:
                debt.type = "lent"
                debt.remaining_amount = new_net
                if new_net > debt.amount:
                    debt.amount = new_net
                debt.status = "partially_paid"
        elif new_net < Decimal("0.00"):
            if debt.type == "lent":
                # Overpaid a lent debt (e.g. owed 3500, paid 4000) -> position flipped, now we owe them!
                debt.type = "borrowed"
                debt.amount = abs(new_net)
                debt.remaining_amount = abs(new_net)
                debt.status = "pending"
            else:
                # Partially paid a borrowed debt
                debt.type = "borrowed"
                debt.remaining_amount = abs(new_net)
                debt.status = "partially_paid"
        else:
            # Completely even / settled
            debt.remaining_amount = Decimal("0.00")
            debt.status = "settled"

    await db.commit()
    saved = await fetch_debt_with_payments(db, debt.id, current_user.id)
    if not saved:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to reload debt after transaction.")
    return compute_debt_fields(saved, now_utc)


@router.delete(
    "/{debt_id}/payments/{payment_id}",
    response_model=DebtOut,
    summary="Revert/delete a payment record",
    description="Deletes a settlement payment or loan addition and recalculates the balance.",
)
async def delete_payment(
    debt_id: uuid.UUID,
    payment_id: uuid.UUID,
    current_user: CurrentUserDep,
    db: SessionDep,
) -> DebtOut:
    now_utc = datetime.now(timezone.utc)

    debt_stmt = (
        select(Debt)
        .where(Debt.id == debt_id, Debt.user_id == current_user.id)
        .options(selectinload(Debt.payments))
        .with_for_update()
    )
    result = await db.execute(debt_stmt)
    debt = result.scalar_one_or_none()
    if not debt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Debt record not found.",
        )

    pay_stmt = select(DebtPayment).where(
        DebtPayment.id == payment_id,
        DebtPayment.debt_id == debt.id,
    )
    pay_res = await db.execute(pay_stmt)
    payment = pay_res.scalar_one_or_none()
    if not payment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Payment record not found.",
        )

    # Revert linked transaction if present
    if payment.transaction_id:
        tx_stmt = select(Transaction).where(
            Transaction.id == payment.transaction_id, Transaction.user_id == current_user.id
        )
        tx_res = await db.execute(tx_stmt)
        tx = tx_res.scalar_one_or_none()
        if tx:
            acc_stmt = (
                select(Account)
                .where(Account.id == tx.account_id, Account.user_id == current_user.id)
                .with_for_update()
            )
            acc_res = await db.execute(acc_stmt)
            acc = acc_res.scalar_one_or_none()
            if acc:
                if tx.type == "income":
                    acc.current_balance -= tx.amount
                elif tx.type == "expense":
                    acc.current_balance += tx.amount
            await db.delete(tx)

    pay_type = getattr(payment, "type", "repayment")
    if pay_type == "loan_increase":
        debt.amount -= payment.amount
        debt.remaining_amount -= payment.amount
    else:
        debt.remaining_amount += payment.amount

    await db.delete(payment)

    # Recalculate status
    total_repaid = sum(
        (p.amount for p in debt.payments if p.id != payment_id and getattr(p, "type", "repayment") == "repayment"),
        Decimal("0.00"),
    )
    if debt.remaining_amount <= Decimal("0.00"):
        debt.remaining_amount = Decimal("0.00")
        debt.status = "settled"
    elif total_repaid > Decimal("0.00"):
        debt.status = "partially_paid"
    else:
        debt.status = "pending"

    await db.commit()
    saved = await fetch_debt_with_payments(db, debt.id, current_user.id)
    if not saved:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to reload debt after payment removal.")
    return compute_debt_fields(saved, now_utc)
