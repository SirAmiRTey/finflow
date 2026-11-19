import uuid
from typing import Optional, Dict, Any, List
from datetime import date
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.debt import DebtLoan, DebtSettlement
from backend.app.models.account import Account
from backend.app.services.ledger_engine import LedgerEngine
from backend.app.services.jalali import gregorian_to_jalali


class DebtService:
    @classmethod
    async def create_debt(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        contact_name: str,
        debt_type: str,  # RECEIVABLE or PAYABLE
        total_amount_irr: int,
        bank_account_id: uuid.UUID,
        due_date: Optional[date] = None,
        contact_phone: Optional[str] = None,
        notes: Optional[str] = None
    ) -> DebtLoan:
        """
        Creates a new Debt/Loan record with initial double-entry balancing:
        - RECEIVABLE: Lent money to contact.
          DEBIT: Loan Receivable Account (+Asset)
          CREDIT: Bank Account (-Asset)
        - PAYABLE: Borrowed money from contact.
          DEBIT: Bank Account (+Asset)
          CREDIT: Loan Payable Account (+Liability)
        """
        dtype = debt_type.upper()
        if dtype not in ("RECEIVABLE", "PAYABLE"):
            raise ValueError(f"Invalid debt type: {debt_type}. Must be RECEIVABLE or PAYABLE.")

        if total_amount_irr <= 0:
            raise ValueError("Debt amount must be positive.")

        # Create or find dedicated ledger account for this contact's loan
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

        # Build initial double-entry journal
        today = date.today()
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
        - RECEIVABLE (Contact pays user):
          DEBIT: Bank Account (+Asset)
          CREDIT: Loan Receivable Account (-Asset)
        - PAYABLE (User pays contact):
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

        tx_date = settlement_date or date.today()
        _, _, _, j_settle_date = gregorian_to_jalali(tx_date)

        if debt.type == "RECEIVABLE":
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
