import uuid
from datetime import date, time, datetime
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict, field_validator
from backend.app.services.currency import rials_to_ktoman, format_ktoman


class LedgerEntryInput(BaseModel):
    account_id: uuid.UUID
    entry_type: str  # DEBIT or CREDIT
    amount_irr: int = Field(gt=0)
    notes: Optional[str] = None


class LedgerEntryRead(BaseModel):
    id: uuid.UUID
    account_id: uuid.UUID
    account_name: Optional[str] = None
    account_type: Optional[str] = None
    account_subtype: Optional[str] = None
    entry_type: str
    amount_irr: int
    amount_ktoman: float
    notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class TransactionCreate(BaseModel):
    transaction_date: date
    transaction_time: Optional[time] = None
    description: str
    category_id: Optional[uuid.UUID] = None
    entries: List[LedgerEntryInput] = Field(min_length=2)
    reference_number: Optional[str] = None

    @field_validator("category_id", mode="before")
    @classmethod
    def sanitize_category_id(cls, v):
        if v == "" or v is None:
            return None
        return v


class QuickEntryCreate(BaseModel):
    """
    Sub-3s quick entry payload:
    Converts amount_ktoman to IRR automatically.
    """
    amount_ktoman: float = Field(gt=0)
    type: str = "EXPENSE"  # EXPENSE, INCOME, or TRANSFER
    account_id: uuid.UUID  # Source account (Bank/Cash)
    to_account_id: Optional[uuid.UUID] = None  # Destination account (for TRANSFER)
    category_id: Optional[uuid.UUID] = None  # Category (for EXPENSE/INCOME)
    description: str
    date: Optional[str] = None  # Jalali date "1403/08/25" or Gregorian "2024-11-15"
    raw_sms: Optional[str] = None

    @field_validator("category_id", "to_account_id", mode="before")
    @classmethod
    def sanitize_optional_uuids(cls, v):
        if v == "" or v is None:
            return None
        return v


class TransactionUpdate(BaseModel):
    """Atomic PATCH payload for editing posted EXPENSE, INCOME, or TRANSFER transactions."""
    type: Optional[str] = None  # EXPENSE, INCOME, or TRANSFER
    amount_ktoman: Optional[float] = Field(default=None, gt=0)
    account_id: Optional[uuid.UUID] = None
    to_account_id: Optional[uuid.UUID] = None
    category_id: Optional[uuid.UUID] = None
    description: Optional[str] = None
    date: Optional[str] = None  # Jalali "1403/08/25" or Gregorian "2024-11-15"

    @field_validator("category_id", "to_account_id", "account_id", mode="before")
    @classmethod
    def sanitize_optional_uuids(cls, v):
        if v == "" or v is None:
            return None
        return v


class TransactionRead(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    transaction_date: date
    transaction_time: Optional[time] = None
    jalali_date: str
    jalali_year: int
    jalali_month: int
    jalali_day: int
    description: Optional[str] = None
    reference_number: Optional[str] = None
    source: str
    status: str
    category_id: Optional[uuid.UUID] = None
    category_name: Optional[str] = None
    category_icon: Optional[str] = None
    category_color: Optional[str] = None
    amount_irr: Optional[int] = None
    amount_ktoman: Optional[float] = None
    amount_formatted: Optional[str] = None
    entries: List[LedgerEntryRead] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
