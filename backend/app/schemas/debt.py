from datetime import datetime
from decimal import Decimal
from typing import List, Literal, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


DebtType = Literal["lent", "borrowed"]
DebtStatus = Literal["pending", "partially_paid", "settled", "overdue"]


# ------------------------------------------------------------------------------
# Debt Payment Schemas
# ------------------------------------------------------------------------------
class DebtPaymentCreate(BaseModel):
    amount: Decimal = Field(..., gt=0, description="Amount in k-Toman")
    type: Literal["repayment", "loan_increase"] = Field(default="repayment", description="'repayment' (decreases balance) or 'loan_increase' (increases principal & balance)")
    payment_date: Optional[datetime] = Field(None, description="Payment timestamp (defaults to current time)")
    notes: Optional[str] = Field(None, max_length=500, description="Optional payment remarks")
    account_id: Optional[UUID] = Field(None, description="Account used for settlement")
    update_account_balance: bool = Field(True, description="Whether to debit/credit the account and record a linked transaction")
    settlement_mode: Literal["reimbursement", "income", "balance_only"] = Field(
        default="reimbursement",
        description="'reimbursement' (debt settlement), 'income' (service revenue), or 'balance_only' (account balance without income transaction)",
    )
    category_id: Optional[UUID] = Field(None, description="Optional category to associate with the transaction")


class DebtPaymentOut(BaseModel):
    id: UUID
    debt_id: UUID
    account_id: Optional[UUID] = None
    transaction_id: Optional[UUID] = None
    type: str = "repayment"
    amount: Decimal
    payment_date: datetime
    j_payment_date: str
    notes: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ------------------------------------------------------------------------------
# Debt Master Schemas
# ------------------------------------------------------------------------------
class DebtCreate(BaseModel):
    person_name: str = Field(..., min_length=1, max_length=120, description="Counterparty name (e.g. Ali, Bank)")
    type: DebtType = Field(..., description="'lent' (They owe me) or 'borrowed' (I owe them)")
    amount: Decimal = Field(..., gt=0, description="Principal amount in k-Toman")
    due_date: Optional[datetime] = Field(None, description="Optional repayment due date")
    issue_date: Optional[datetime] = Field(None, description="Date debt occurred (defaults to now)")
    description: Optional[str] = Field(None, description="Reason or context for the debt")
    contact_info: Optional[str] = Field(None, max_length=120, description="Contact number, email, or telegram handle")
    account_id: Optional[UUID] = Field(None, description="Source or destination account")
    update_account_balance: bool = Field(True, description="Whether to deduct/credit the account and create a transaction")
    category_id: Optional[UUID] = Field(None, description="Optional category when recording initial loan/debt transaction")


class DebtUpdate(BaseModel):
    person_name: Optional[str] = Field(None, min_length=1, max_length=120)
    type: Optional[DebtType] = None
    amount: Optional[Decimal] = Field(None, gt=0)
    due_date: Optional[datetime] = None
    description: Optional[str] = None
    contact_info: Optional[str] = None
    account_id: Optional[UUID] = None


class DebtOut(BaseModel):
    id: UUID
    user_id: UUID
    account_id: Optional[UUID] = None
    transaction_id: Optional[UUID] = None
    person_name: str
    type: DebtType
    amount: Decimal
    remaining_amount: Decimal
    status: str
    description: Optional[str] = None
    contact_info: Optional[str] = None
    due_date: Optional[datetime] = None
    j_due_date: Optional[str] = None
    issue_date: datetime
    j_issue_date: str
    days_until_due: Optional[int] = None
    is_overdue: bool = False
    payments_count: int = 0
    payments: List[DebtPaymentOut] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ------------------------------------------------------------------------------
# Debt Summary & KPI Schemas
# ------------------------------------------------------------------------------
class DebtSummaryOut(BaseModel):
    total_lent: Decimal = Field(..., description="Active principal lent to others (k-Toman)")
    total_borrowed: Decimal = Field(..., description="Active principal borrowed from others (k-Toman)")
    remaining_lent: Decimal = Field(..., description="Net remaining money people owe me (Receivables)")
    remaining_borrowed: Decimal = Field(..., description="Net remaining money I owe others (Payables)")
    net_balance: Decimal = Field(..., description="remaining_lent - remaining_borrowed")
    active_lent_count: int = Field(..., description="Number of active debts where someone owes me")
    active_borrowed_count: int = Field(..., description="Number of active debts where I owe someone")
    overdue_count: int = Field(..., description="Number of overdue debts")
    overdue_amount: Decimal = Field(..., description="Total outstanding volume on overdue debts")
    due_soon_count: int = Field(..., description="Debts maturing in the next 7 days")
    settled_count: int = Field(..., description="Number of completely settled debts")
    settled_amount: Decimal = Field(..., description="Total settled volume")
    currency_symbol: str = "k-Toman"
    recent_urgent_debts: List[DebtOut] = Field(default_factory=list, description="Top urgent or high priority debts")

    model_config = ConfigDict(from_attributes=True)
