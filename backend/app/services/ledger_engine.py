import uuid
from typing import List, Dict, Any, Tuple, Optional
from datetime import date, time
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.account import Account
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.category import Category
from backend.app.services.currency import rials_to_ktoman, ktoman_to_rials
from backend.app.services.jalali import gregorian_to_jalali, tehran_today


class FinancialLedgerImbalanceError(ValueError):
    """Raised when sum of debits does not equal sum of credits in a transaction."""
    pass


class LedgerEngine:
    @staticmethod
    def calculate_account_balance_delta(account_type: str, entry_type: str, amount: int) -> int:
        """
        Calculates the delta on an account's balance based on its accounting type.
        - ASSET / EXPENSE: DEBIT increases (+), CREDIT decreases (-)
        - LIABILITY / EQUITY / INCOME: CREDIT increases (+), DEBIT decreases (-)
        """
        acc_type = account_type.upper()
        ent_type = entry_type.upper()

        if acc_type in ("ASSET", "EXPENSE"):
            return amount if ent_type == "DEBIT" else -amount
        elif acc_type in ("LIABILITY", "EQUITY", "INCOME"):
            return amount if ent_type == "CREDIT" else -amount
        else:
            raise ValueError(f"Unknown account type: {account_type}")

    @staticmethod
    async def get_or_create_category_account(
        session: AsyncSession,
        user_id: uuid.UUID,
        category: Category
    ) -> Account:
        """
        Retrieves or creates an internal ledger account (EXPENSE or INCOME)
        associated with a category for clean double-entry posting.
        """
        account_type = "EXPENSE" if category.type == "EXPENSE" else "INCOME"
        acc_name = f"حساب دسته‌بندی {category.name}"

        # Look for existing account
        query = select(Account).where(
            Account.user_id == user_id,
            Account.account_type == account_type,
            Account.name == acc_name
        )
        result = await session.execute(query)
        account = result.scalar_one_or_none()

        if not account:
            account = Account(
                user_id=user_id,
                name=acc_name,
                account_type=account_type,
                subtype=f"{account_type.lower()}_category",
                balance_cached=0,
                color=category.color,
                icon=category.icon
            )
            session.add(account)
            await session.flush()

        return account

    @classmethod
    async def post_transaction(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        tx_date: date,
        description: str,
        entries_data: List[Dict[str, Any]],
        tx_time: Optional[time] = None,
        category_id: Optional[uuid.UUID] = None,
        source: str = "MANUAL",
        raw_sms: Optional[str] = None,
        reference_number: Optional[str] = None
    ) -> Transaction:
        """
        Creates an atomic double-entry transaction and validates sum(Debits) == sum(Credits).
        Updates balance_cached on all affected accounts.
        """
        if len(entries_data) < 2:
            raise FinancialLedgerImbalanceError("A transaction must have at least 2 balanced ledger entries.")

        total_debit = 0
        total_credit = 0

        # Validate amounts and compute debit/credit sums
        for entry in entries_data:
            amt = entry["amount"]
            if amt <= 0:
                raise ValueError(f"Ledger entry amount must be positive, got {amt}")
            etype = entry["entry_type"].upper()
            if etype == "DEBIT":
                total_debit += amt
            elif etype == "CREDIT":
                total_credit += amt
            else:
                raise ValueError(f"Invalid entry type: {etype}. Must be DEBIT or CREDIT.")

        if total_debit != total_credit:
            raise FinancialLedgerImbalanceError(
                f"Ledger Imbalance: Total Debits ({total_debit} IRR) != Total Credits ({total_credit} IRR). Difference: {total_debit - total_credit}"
            )

        # Validate and lock all unique target accounts in deterministic ascending UUID order
        unique_account_ids = sorted({entry["account_id"] for entry in entries_data})
        acc_res = await session.execute(
            select(Account)
            .where(Account.id.in_(unique_account_ids), Account.user_id == user_id)
            .order_by(Account.id.asc())
            .with_for_update()
        )
        accounts_map = {acc.id: acc for acc in acc_res.scalars().all()}
        if len(accounts_map) != len(unique_account_ids):
            missing_ids = [str(aid) for aid in unique_account_ids if aid not in accounts_map]
            raise ValueError(f"Account not found for user {user_id}: {', '.join(missing_ids)}")

        # Jalali dates
        j_year, j_month, j_day, j_date_str = gregorian_to_jalali(tx_date)

        # Create Transaction
        transaction = Transaction(
            user_id=user_id,
            transaction_date=tx_date,
            transaction_time=tx_time,
            jalali_date=j_date_str,
            jalali_year=j_year,
            jalali_month=j_month,
            jalali_day=j_day,
            description=description,
            category_id=category_id,
            source=source,
            raw_sms=raw_sms,
            reference_number=reference_number,
            status="POSTED"
        )
        session.add(transaction)
        await session.flush()

        # Create Ledger Entries and update Account cached balances
        for entry in entries_data:
            account_id = entry["account_id"]
            amt = entry["amount"]
            etype = entry["entry_type"].upper()
            account = accounts_map[account_id]

            ledger_entry = LedgerEntry(
                transaction_id=transaction.id,
                account_id=account.id,
                entry_type=etype,
                amount=amt,
                notes=entry.get("notes")
            )
            session.add(ledger_entry)

            # Update cached balance
            delta = cls.calculate_account_balance_delta(account.account_type, etype, amt)
            account.balance_cached += delta

        await session.flush()
        return transaction

    @classmethod
    async def create_quick_expense(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        amount_irr: int,
        bank_account_id: uuid.UUID,
        category: Category,
        description: str,
        tx_date: Optional[date] = None,
        tx_time: Optional[time] = None,
        source: str = "QUICK_ENTRY",
        raw_sms: Optional[str] = None,
        reference_number: Optional[str] = None
    ) -> Transaction:
        """
        Creates a quick expense transaction:
        - DEBIT: Category Expense Account (+Expense)
        - CREDIT: Bank Account (-Asset)
        """
        if not tx_date:
            tx_date = tehran_today()

        category_acc = await cls.get_or_create_category_account(session, user_id, category)

        entries = [
            {"account_id": category_acc.id, "entry_type": "DEBIT", "amount": amount_irr, "notes": f"هزینه {category.name}"},
            {"account_id": bank_account_id, "entry_type": "CREDIT", "amount": amount_irr, "notes": f"برداشت از حساب"}
        ]

        return await cls.post_transaction(
            session=session,
            user_id=user_id,
            tx_date=tx_date,
            tx_time=tx_time,
            description=description,
            entries_data=entries,
            category_id=category.id,
            source=source,
            raw_sms=raw_sms,
            reference_number=reference_number
        )

    @classmethod
    async def create_quick_income(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        amount_irr: int,
        bank_account_id: uuid.UUID,
        category: Category,
        description: str,
        tx_date: Optional[date] = None,
        tx_time: Optional[time] = None,
        source: str = "QUICK_ENTRY",
        raw_sms: Optional[str] = None,
        reference_number: Optional[str] = None
    ) -> Transaction:
        """
        Creates a quick income transaction:
        - DEBIT: Bank Account (+Asset)
        - CREDIT: Category Income Account (+Income)
        """
        if not tx_date:
            tx_date = tehran_today()

        category_acc = await cls.get_or_create_category_account(session, user_id, category)

        entries = [
            {"account_id": bank_account_id, "entry_type": "DEBIT", "amount": amount_irr, "notes": "واریز به حساب"},
            {"account_id": category_acc.id, "entry_type": "CREDIT", "amount": amount_irr, "notes": f"درآمد {category.name}"}
        ]

        return await cls.post_transaction(
            session=session,
            user_id=user_id,
            tx_date=tx_date,
            tx_time=tx_time,
            description=description,
            entries_data=entries,
            category_id=category.id,
            source=source,
            raw_sms=raw_sms,
            reference_number=reference_number
        )

    @classmethod
    async def create_transfer(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        amount_irr: int,
        from_account_id: uuid.UUID,
        to_account_id: uuid.UUID,
        description: str,
        tx_date: Optional[date] = None,
        tx_time: Optional[time] = None
    ) -> Transaction:
        """
        Creates an account transfer:
        - DEBIT: Destination Account (+Asset)
        - CREDIT: Source Account (-Asset)
        """
        if from_account_id == to_account_id:
            raise ValueError("Source and destination accounts cannot be the same.")

        if not tx_date:
            tx_date = tehran_today()

        entries = [
            {"account_id": to_account_id, "entry_type": "DEBIT", "amount": amount_irr, "notes": "انتقال ورودی"},
            {"account_id": from_account_id, "entry_type": "CREDIT", "amount": amount_irr, "notes": "انتقال خروجی"}
        ]

        return await cls.post_transaction(
            session=session,
            user_id=user_id,
            tx_date=tx_date,
            tx_time=tx_time,
            description=description,
            entries_data=entries,
            source="MANUAL"
        )

    @classmethod
    async def compute_balance_sheet(cls, session: AsyncSession, user_id: uuid.UUID) -> Dict[str, Any]:
        """
        Computes Balance Sheet:
        Assets = Liabilities + Equity + (Income - Expense)
        Liquid Net Worth = Assets - Liabilities
        """
        query = select(Account.account_type, func.sum(Account.balance_cached)).where(
            Account.user_id == user_id
        ).group_by(Account.account_type)

        result = await session.execute(query)
        type_totals = {row[0].upper(): int(row[1] or 0) for row in result.all()}

        assets = type_totals.get("ASSET", 0)
        liabilities = type_totals.get("LIABILITY", 0)
        equity = type_totals.get("EQUITY", 0)
        income = type_totals.get("INCOME", 0)
        expense = type_totals.get("EXPENSE", 0)

        # Net income added to equity
        net_retained = income - expense
        total_liabilities_equity = liabilities + equity + net_retained

        # Check balance
        is_balanced = (assets == total_liabilities_equity)
        discrepancy = assets - total_liabilities_equity

        liquid_net_worth_irr = assets - liabilities

        return {
            "assets_total_irr": assets,
            "assets_total_ktoman": rials_to_ktoman(assets),
            "liabilities_total_irr": liabilities,
            "liabilities_total_ktoman": rials_to_ktoman(liabilities),
            "equity_total_irr": equity,
            "equity_total_ktoman": rials_to_ktoman(equity),
            "income_total_irr": income,
            "income_total_ktoman": rials_to_ktoman(income),
            "expense_total_irr": expense,
            "expense_total_ktoman": rials_to_ktoman(expense),
            "net_income_irr": net_retained,
            "net_income_ktoman": rials_to_ktoman(net_retained),
            "liquid_net_worth_irr": liquid_net_worth_irr,
            "liquid_net_worth_ktoman": rials_to_ktoman(liquid_net_worth_irr),
            "is_balanced": is_balanced,
            "discrepancy_irr": discrepancy
        }
