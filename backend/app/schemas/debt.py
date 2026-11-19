import uuid
from datetime import date, datetime
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict, field_validator
from backend.app.services.currency import rials_to_ktoman, format_ktoman


class DebtBase(BaseModel):
    contact_name: str
    contact_phone: Optional[str] = None
    type: str  # RECEIVABLE or PAYABLE
    origin_type: str = "CASH_OUTFLOW"  # CASH_OUTFLOW or SERVICE_INCOME
    income_category_id: Optional[uuid.UUID] = None
    due_date: Optional[date] = None
    notes: Optional[str] = None

    @field_validator("income_category_id", mode="before")
    @classmethod
    def sanitize_income_category_id(cls, v):
        if v == "" or v is None:
            return None
        return v


class DebtCreate(DebtBase):
    amount_ktoman: float = Field(gt=0)
    bank_account_id: Optional[uuid.UUID] = None  # Required if origin_type == 'CASH_OUTFLOW'

    @field_validator("bank_account_id", mode="before")
    @classmethod
    def sanitize_bank_account_id(cls, v):
        if v == "" or v is None:
            return None
        return v


class DebtTopUpRequest(BaseModel):
    additional_amount_ktoman: float = Field(gt=0)
    bank_account_id: Optional[uuid.UUID] = None  # Required if origin_type == 'CASH_OUTFLOW'
    notes: Optional[str] = None

    @field_validator("bank_account_id", mode="before")
    @classmethod
    def sanitize_topup_bank_account_id(cls, v):
        if v == "" or v is None:
            return None
        return v


class DebtSettleRequest(BaseModel):
    amount_ktoman: float = Field(gt=0)
    bank_account_id: uuid.UUID
    settlement_date: Optional[date] = None
    notes: Optional[str] = None


class DebtSettlementRead(BaseModel):
    id: uuid.UUID
    debt_id: uuid.UUID
    transaction_id: uuid.UUID
    amount_irr: int
    amount_ktoman: float
    settlement_date: date
    jalali_settlement_date: str
    notes: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DebtRead(DebtBase):
    id: uuid.UUID
    user_id: uuid.UUID
    total_amount_irr: int
    total_amount_ktoman: float
    total_amount_formatted: str
    remaining_amount_irr: int
    remaining_amount_ktoman: float
    remaining_amount_formatted: str
    account_id: uuid.UUID
    origin_type: str
    income_category_id: Optional[uuid.UUID] = None
    income_category_name: Optional[str] = None
    jalali_due_date: Optional[str] = None
    status: str
    settlements: List[DebtSettlementRead] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @classmethod
    def from_orm_model(cls, d):
        cat_name = None
        if hasattr(d, "income_category") and d.income_category:
            cat_name = d.income_category.name

        return cls(
            id=d.id,
            user_id=d.user_id,
            contact_name=d.contact_name,
            contact_phone=d.contact_phone,
            type=d.type,
            origin_type=getattr(d, "origin_type", "CASH_OUTFLOW") or "CASH_OUTFLOW",
            income_category_id=getattr(d, "income_category_id", None),
            income_category_name=cat_name,
            due_date=d.due_date,
            notes=d.notes,
            total_amount_irr=d.total_amount,
            total_amount_ktoman=rials_to_ktoman(d.total_amount),
            total_amount_formatted=format_ktoman(d.total_amount),
            remaining_amount_irr=d.remaining_amount,
            remaining_amount_ktoman=rials_to_ktoman(d.remaining_amount),
            remaining_amount_formatted=format_ktoman(d.remaining_amount),
            account_id=d.account_id,
            jalali_due_date=d.jalali_due_date,
            status=d.status,
            settlements=[
                DebtSettlementRead(
                    id=s.id,
                    debt_id=s.debt_id,
                    transaction_id=s.transaction_id,
                    amount_irr=s.amount,
                    amount_ktoman=rials_to_ktoman(s.amount),
                    settlement_date=s.settlement_date,
                    jalali_settlement_date=s.jalali_settlement_date,
                    notes=s.notes,
                    created_at=s.created_at
                )
                for s in (d.settlements or [])
            ],
            created_at=d.created_at,
            updated_at=d.updated_at
        )
