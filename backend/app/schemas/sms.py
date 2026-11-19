import uuid
from typing import Optional
from pydantic import BaseModel
from backend.app.services.sms_parser import ParsedSMSResult


class SMSParseRequest(BaseModel):
    raw_sms: str


class SMSParseResponse(BaseModel):
    bank: str
    transaction_type: str
    amount_irr: int
    amount_ktoman: float
    fee_irr: Optional[int] = None
    fee_ktoman: Optional[float] = None
    balance_irr: Optional[int] = None
    balance_ktoman: Optional[float] = None
    jalali_date: str
    transaction_time: Optional[str] = None
    card_number: Optional[str] = None
    card_last_4: Optional[str] = None
    account_number: Optional[str] = None
    reference_number: Optional[str] = None
    matched_account_id: Optional[uuid.UUID] = None
    matched_account_name: Optional[str] = None
    detected_category_slug: str
    detected_category_id: Optional[uuid.UUID] = None
    description: Optional[str] = None
    confidence: float
    is_valid: bool


class SMSParseAndCreateRequest(BaseModel):
    raw_sms: str
    account_id: Optional[uuid.UUID] = None
    category_id: Optional[uuid.UUID] = None
    description: Optional[str] = None
