import uuid
from typing import Optional, Dict, Any, List
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.debt import DebtLoan, DebtSettlement
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.services.category_utils import accessible_category_clause, get_accessible_category
from backend.app.services.ledger_engine import LedgerEngine
from backend.app.services.jalali import gregorian_to_jalali, tehran_today


class DebtService:
    @classmethod
    async def create_debt(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        contact_name: str,
        debt_type: str,  # RECEIVABLE or PAYABLE
        total_amount_irr: int,
        bank_account_id: Optional[uuid.UUID] = None,
        origin_type: str = "CASH_OUTFLOW",
        income_category_id: Optional[uuid.UUID] = None,
        due_date: Optional[date] = None,
        contact_phone: Optional[str] = None,
        notes: Optional[str] = None
    ) -> DebtLoan:
        """
        Creates a new Debt/Loan record with initial double-entry balancing:
        - RECEIVABLE (CASH_OUTFLOW): Lent money to contact.
          DEBIT: Loan Receivable Account (+Asset)
          CREDIT: Bank Account (-Asset)
        - RECEIVABLE (SERVICE_INCOME): Work or service performed.
          No bank deduction at creation. When settled, funds deposit to bank
          and post atomically as recognized revenue in the linked Income Category.
        - PAYABLE (CASH_OUTFLOW): Borrowed money from contact.
          DEBIT: Bank Account (+Asset)
          CREDIT: Loan Payable Account (+Liability)
        """
        dtype = debt_type.upper()
        if dtype not in ("RECEIVABLE", "PAYABLE"):
            raise ValueError(f"Invalid debt type: {debt_type}. Must be RECEIVABLE or PAYABLE.")

        origin = (origin_type or "CASH_OUTFLOW").upper()
        if origin not in ("CASH_OUTFLOW", "SERVICE_INCOME"):
            raise ValueError(f"Invalid origin_type: {origin_type}. Must be CASH_OUTFLOW or SERVICE_INCOME.")

        if total_amount_irr <= 0:
            raise ValueError("Debt amount must be positive.")

        if origin == "SERVICE_INCOME":
            if dtype != "RECEIVABLE":
                raise ValueError("SERVICE_INCOME origin is only valid for RECEIVABLE debts.")
            if income_category_id:
                inc_cat = await get_accessible_category(session, user_id, income_category_id)
                if not inc_cat:
                    raise ValueError("Invalid income_category_id for user.")
            else:
                # Find default or first accessible income category
                cat_q = select(Category).where(
                    accessible_category_clause(user_id),
                    Category.type == "INCOME"
                ).order_by(Category.user_id.is_(None).asc())
                cat_res = await session.execute(cat_q)
                def_cat = cat_res.scalars().first()
                if def_cat:
                    income_category_id = def_cat.id
                else:
                    new_cat = Category(
                        user_id=user_id,
                        name="Freelance & Consulting",
                        slug="freelance",
                        type="INCOME",
                        icon="laptop",
                        color="#10B981",
                        is_system=False
                    )
                    session.add(new_cat)
                    await session.flush()
                    income_category_id = new_cat.id
        else:
            if not bank_account_id:
                raise ValueError("bank_account_id is required for CASH_OUTFLOW debt creation.")

        # Create or find dedicated ledger account for this contact's loan tracking
        account_type = "ASSET" if dtype == "RECEIVABLE" else "LIABILITY"
        acc_subtype = "loan_receivable" if dtype == "RECEIVABLE" else "loan_payable"
        prefix = "طلب از" if dtype == "RECEIVABLE" else "قرض از"
        account_name = f"{prefix} {contact_name}"

        loan_acc = Account(
            user_id=user_id,
            name=account_name,
            account_type=account_type,
            subtype=acc_subtype,
            balance_cached=0,
            icon="hand-coins",
            color="#F59E0B"
        )
        session.add(loan_acc)
        await session.flush()

        jalali_due = None
        if due_date:
            _, _, _, jalali_due = gregorian_to_jalali(due_date)

        # Create Debt record
        debt = DebtLoan(
            user_id=user_id,
            contact_name=contact_name,
            contact_phone=contact_phone,
            type=dtype,
            origin_type=origin,
            income_category_id=income_category_id,
            total_amount=total_amount_irr,
            remaining_amount=total_amount_irr,
            account_id=loan_acc.id,
            due_date=due_date,
            jalali_due_date=jalali_due,
            status="ACTIVE",
            notes=notes
        )
        session.add(debt)
        await session.flush()

        # Build initial double-entry journal if direct cash outflow/inflow
        today = tehran_today()
        if origin == "CASH_OUTFLOW":
            if dtype == "RECEIVABLE":
                # Lent money: Debit Loan Asset, Credit Bank Card
                entries = [
                    {"account_id": loan_acc.id, "entry_type": "DEBIT", "amount": total_amount_irr, "notes": f"ایجاد طلب از {contact_name}"},
                    {"account_id": bank_account_id, "entry_type": "CREDIT", "amount": total_amount_irr, "notes": f"پرداخت وام به {contact_name}"}
                ]
                desc = f"پرداخت وام به {contact_name}"
            else:
                # Borrowed money: Debit Bank Card, Credit Loan Liability
                entries = [
                    {"account_id": bank_account_id, "entry_type": "DEBIT", "amount": total_amount_irr, "notes": f"دریافت قرض از {contact_name}"},
                    {"account_id": loan_acc.id, "entry_type": "CREDIT", "amount": total_amount_irr, "notes": f"ایجاد تعهد قرض به {contact_name}"}
                ]
                desc = f"دریافت قرض از {contact_name}"

            await LedgerEngine.post_transaction(
                session=session,
                user_id=user_id,
                tx_date=today,
                description=desc,
                entries_data=entries,
                source="MANUAL"
            )

        return debt

    @classmethod
    async def topup_debt(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        debt_id: uuid.UUID,
        additional_amount_irr: int,
        bank_account_id: Optional[uuid.UUID] = None,
        notes: Optional[str] = None
    ) -> DebtLoan:
        """
        Incrementally increases an existing debt/loan balance without record duplication.
        - If CASH_OUTFLOW RECEIVABLE: debits loan account, credits bank account.
        - If CASH_OUTFLOW PAYABLE: debits bank account, credits loan account.
        - If SERVICE_INCOME: increases balance without initial cash outflow.
        """
        if additional_amount_irr <= 0:
            raise ValueError("Top-up amount must be positive.")

        q = select(DebtLoan).where(DebtLoan.id == debt_id, DebtLoan.user_id == user_id).with_for_update()
        res = await session.execute(q)
        debt = res.scalar_one_or_none()
        if not debt:
            raise ValueError(f"Debt {debt_id} not found.")

        today = tehran_today()

        if debt.origin_type == "CASH_OUTFLOW":
            if not bank_account_id:
                raise ValueError("bank_account_id is required to top up CASH_OUTFLOW debt.")

            if debt.type == "RECEIVABLE":
                # Lent additional funds: Debit Loan Asset, Credit Bank Card
                entries = [
                    {"account_id": debt.account_id, "entry_type": "DEBIT", "amount": additional_amount_irr, "notes": f"افزایش طلب از {debt.contact_name}"},
                    {"account_id": bank_account_id, "entry_type": "CREDIT", "amount": additional_amount_irr, "notes": f"پرداخت وام مجدد به {debt.contact_name}"}
                ]
                desc = f"افزایش طلب و وام به {debt.contact_name}"
            else:
                # Borrowed additional funds: Debit Bank Card, Credit Loan Liability
                entries = [
                    {"account_id": bank_account_id, "entry_type": "DEBIT", "amount": additional_amount_irr, "notes": f"دریافت قرض مجدد از {debt.contact_name}"},
                    {"account_id": debt.account_id, "entry_type": "CREDIT", "amount": additional_amount_irr, "notes": f"افزایش تعهد قرض به {debt.contact_name}"}
                ]
                desc = f"دریافت قرض مجدد از {debt.contact_name}"

            await LedgerEngine.post_transaction(
                session=session,
                user_id=user_id,
                tx_date=today,
                description=desc,
                entries_data=entries,
                source="MANUAL"
            )

        debt.total_amount += additional_amount_irr
        debt.remaining_amount += additional_amount_irr
        debt.status = "ACTIVE"
        if notes:
            debt.notes = f"{debt.notes}\n[Top-up]: {notes}" if debt.notes else f"[Top-up]: {notes}"

        await session.flush()
        return debt

    @classmethod
    async def settle_debt(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        debt_id: uuid.UUID,
        settlement_amount_irr: int,
        bank_account_id: uuid.UUID,
        settlement_date: Optional[date] = None,
        notes: Optional[str] = None
    ) -> DebtSettlement:
        """
        Settles part or all of an active debt:
        - RECEIVABLE (SERVICE_INCOME): Contact pays user for rendered service.
          DEBIT: Bank Account (+Asset)
          CREDIT: Category Income Account (+Income revenue recognition)
        - RECEIVABLE (CASH_OUTFLOW): Contact reimburses user.
          DEBIT: Bank Account (+Asset)
          CREDIT: Loan Receivable Account (-Asset)
        - PAYABLE: User pays contact.
          DEBIT: Loan Payable Account (-Liability)
          CREDIT: Bank Account (-Asset)
        """
        # Fetch debt with row-level lock to prevent concurrent over-settlement
        q = select(DebtLoan).where(DebtLoan.id == debt_id, DebtLoan.user_id == user_id).with_for_update()
        res = await session.execute(q)
        debt = res.scalar_one_or_none()
        if not debt:
            raise ValueError(f"Debt {debt_id} not found.")

        if debt.status == "SETTLED" or debt.remaining_amount <= 0:
            raise ValueError("Debt is already completely settled.")

        if settlement_amount_irr <= 0:
            raise ValueError("Settlement amount must be positive.")

        if settlement_amount_irr > debt.remaining_amount:
            raise ValueError(
                f"Settlement amount ({settlement_amount_irr} IRR) exceeds remaining debt ({debt.remaining_amount} IRR)."
            )

        tx_date = settlement_date or tehran_today()
        _, _, _, j_settle_date = gregorian_to_jalali(tx_date)

        category_id_to_post = None

        if debt.origin_type == "SERVICE_INCOME":
            # Recognized Service Revenue on settlement
            inc_cat = None
            if debt.income_category_id:
                inc_cat = await get_accessible_category(session, user_id, debt.income_category_id)

            if not inc_cat:
                cat_q = select(Category).where(
                    accessible_category_clause(user_id),
                    Category.type == "INCOME"
                ).order_by(Category.user_id.is_(None).asc())
                inc_cat = (await session.execute(cat_q)).scalars().first()

            if not inc_cat:
                inc_cat = Category(
                    user_id=user_id,
                    name="Freelance & Consulting",
                    slug="freelance",
                    type="INCOME",
                    icon="laptop",
                    color="#10B981",
                    is_system=False
                )
                session.add(inc_cat)
                await session.flush()

            cat_acc = await LedgerEngine.get_or_create_category_account(session, user_id, inc_cat)

            entries = [
                {"account_id": bank_account_id, "entry_type": "DEBIT", "amount": settlement_amount_irr, "notes": f"واریز تسویه خدمات {debt.contact_name}"},
                {"account_id": cat_acc.id, "entry_type": "CREDIT", "amount": settlement_amount_irr, "notes": f"درآمد حاصل از {debt.contact_name} ({inc_cat.name})"}
            ]
            desc = f"تسویه خدمات و درآمد از {debt.contact_name}"
            category_id_to_post = inc_cat.id
        elif debt.type == "RECEIVABLE":
            # Money received: Debit Bank, Credit Loan Asset
            entries = [
                {"account_id": bank_account_id, "entry_type": "DEBIT", "amount": settlement_amount_irr, "notes": f"وصول طلب از {debt.contact_name}"},
                {"account_id": debt.account_id, "entry_type": "CREDIT", "amount": settlement_amount_irr, "notes": f"کاهش طلب {debt.contact_name}"}
            ]
            desc = f"تسویه طلب از {debt.contact_name}"
        else:
            # Money paid: Debit Loan Liability, Credit Bank
            entries = [
                {"account_id": debt.account_id, "entry_type": "DEBIT", "amount": settlement_amount_irr, "notes": f"کاهش بدهی به {debt.contact_name}"},
                {"account_id": bank_account_id, "entry_type": "CREDIT", "amount": settlement_amount_irr, "notes": f"پرداخت بدهی به {debt.contact_name}"}
            ]
            desc = f"تسویه بدهی به {debt.contact_name}"

        tx = await LedgerEngine.post_transaction(
            session=session,
            user_id=user_id,
            tx_date=tx_date,
            description=desc,
            entries_data=entries,
            category_id=category_id_to_post,
            source="MANUAL"
        )

        debt.remaining_amount -= settlement_amount_irr
        if debt.remaining_amount == 0:
            debt.status = "SETTLED"

        settlement = DebtSettlement(
            debt_id=debt.id,
            transaction_id=tx.id,
            amount=settlement_amount_irr,
            settlement_date=tx_date,
            jalali_settlement_date=j_settle_date,
            notes=notes
        )
        session.add(settlement)
        await session.flush()

        return settlement
