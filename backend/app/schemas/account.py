import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict
from backend.app.services.currency import rials_to_ktoman, format_ktoman


class AccountBase(BaseModel):
    name: str
    account_type: str  # ASSET, LIABILITY, EQUITY, INCOME, EXPENSE
    subtype: Optional[str] = "BANK"
    bank_name: Optional[str] = None
    card_number_masked: Optional[str] = None
    card_last_4: Optional[str] = None
    account_number: Optional[str] = None
    color: Optional[str] = None
    icon: Optional[str] = None


class AccountCreate(AccountBase):
    initial_balance_ktoman: float = 0.0


class AccountUpdate(BaseModel):
    name: Optional[str] = None
    bank_name: Optional[str] = None
    card_number_masked: Optional[str] = None
    card_last_4: Optional[str] = None
    color: Optional[str] = None
    icon: Optional[str] = None
    is_active: Optional[bool] = None


class AccountRead(AccountBase):
    id: uuid.UUID
    user_id: uuid.UUID
    balance_cached: int
    balance_ktoman: float
    balance_formatted: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @classmethod
    def from_orm_model(cls, acc):
        kt = rials_to_ktoman(acc.balance_cached)
        return cls(
            id=acc.id,
            user_id=acc.user_id,
            name=acc.name,
            account_type=acc.account_type,
            subtype=acc.subtype,
            bank_name=acc.bank_name,
            card_number_masked=acc.card_number_masked,
            card_last_4=acc.card_last_4,
            account_number=acc.account_number,
            color=acc.color,
            icon=acc.icon,
            balance_cached=acc.balance_cached,
            balance_ktoman=kt,
            balance_formatted=format_ktoman(acc.balance_cached),
            is_active=acc.is_active,
            created_at=acc.created_at,
            updated_at=acc.updated_at
        )
