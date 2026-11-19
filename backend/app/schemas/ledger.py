from typing import Optional
from pydantic import BaseModel


class BalanceSheetResponse(BaseModel):
    assets_total_irr: int
    assets_total_ktoman: float
    liabilities_total_irr: int
    liabilities_total_ktoman: float
    equity_total_irr: int
    equity_total_ktoman: float
    income_total_irr: int
    income_total_ktoman: float
    expense_total_irr: int
    expense_total_ktoman: float
    net_income_irr: int
    net_income_ktoman: float
    liquid_net_worth_irr: int
    liquid_net_worth_ktoman: float
    is_balanced: bool
    discrepancy_irr: int


class LedgerVerificationResponse(BaseModel):
    is_valid: bool
    total_transactions_verified: int
    imbalanced_transaction_ids: list[str] = []
    message: str
