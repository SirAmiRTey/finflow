import math
from typing import Dict, Any, Optional
from datetime import date
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.budget import Budget
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.account import Account
from backend.app.services.jalali import days_in_jalali_month, gregorian_to_jalali, get_jalali_month_range
from backend.app.services.currency import rials_to_ktoman


class BudgetEngine:
    @classmethod
    async def get_monthly_runway(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        as_of_day: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Calculates monthly budget burn velocity, runway allowance,
        and exhaustion day based on exact Solar Hijri month length.
        """
        total_days = days_in_jalali_month(jalali_year, jalali_month)

        # Determine current day of month
        today = date.today()
        cur_year, cur_month, cur_day, _ = gregorian_to_jalali(today)

        if as_of_day is not None:
            day_of_month = min(max(1, as_of_day), total_days)
        elif jalali_year == cur_year and jalali_month == cur_month:
            day_of_month = min(cur_day, total_days)
        elif (jalali_year < cur_year) or (jalali_year == cur_year and jalali_month < cur_month):
            day_of_month = total_days  # Past month
        else:
            day_of_month = 1  # Future month

        days_remaining = max(0, total_days - day_of_month)

        # 1. Total monthly budget from DB
        b_query = select(func.sum(Budget.amount)).where(
            Budget.user_id == user_id,
            Budget.jalali_year == jalali_year,
            Budget.jalali_month == jalali_month
        )
        b_res = await session.execute(b_query)
        total_budget_irr = b_res.scalar() or 0

        # 2. Cumulative spent in this month
        # We query transactions in this jalali year & month where ledger entry is on an EXPENSE account
        start_date, end_date = get_jalali_month_range(jalali_year, jalali_month)

        # Filter by transactions up to the as-of date
        tx_query = select(func.sum(LedgerEntry.amount)).join(
            Transaction, LedgerEntry.transaction_id == Transaction.id
        ).join(
            Account, LedgerEntry.account_id == Account.id
        ).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            Transaction.transaction_date >= start_date,
            Transaction.transaction_date <= end_date,
            Transaction.jalali_day <= day_of_month,
            Account.account_type == "EXPENSE",
            LedgerEntry.entry_type == "DEBIT"
        )
        tx_res = await session.execute(tx_query)
        spent_irr = tx_res.scalar() or 0

        # Calculations
        remaining_budget_irr = total_budget_irr - spent_irr

        if total_budget_irr > 0:
            ideal_daily_burn_irr = total_budget_irr / total_days
        else:
            ideal_daily_burn_irr = 0

        actual_daily_velocity_irr = spent_irr / max(1, day_of_month)

        if total_budget_irr > 0 and ideal_daily_burn_irr > 0:
            burn_velocity_index = round(actual_daily_velocity_irr / ideal_daily_burn_irr, 2)
        else:
            burn_velocity_index = 1.0 if spent_irr == 0 else 2.0

        if remaining_budget_irr > 0 and days_remaining > 0:
            daily_runway_irr = int(remaining_budget_irr / days_remaining)
        else:
            daily_runway_irr = 0

        projected_spend_irr = int(actual_daily_velocity_irr * total_days)

        # Days to exhaustion
        days_to_exhaustion: Optional[int] = None
        if total_budget_irr > 0 and actual_daily_velocity_irr > 0 and projected_spend_irr > total_budget_irr:
            exhaust_day = math.floor(total_budget_irr / actual_daily_velocity_irr)
            if exhaust_day <= total_days:
                days_to_exhaustion = max(1, exhaust_day)

        # Status
        if total_budget_irr == 0:
            status = "NO_BUDGET"
        elif remaining_budget_irr <= 0:
            status = "EXHAUSTED"
        elif burn_velocity_index > 1.05:
            status = "BURNING_FAST"
        elif burn_velocity_index >= 0.90:
            status = "ON_BUDGET"
        else:
            status = "FRUGAL"

        return {
            "jalali_year": jalali_year,
            "jalali_month": jalali_month,
            "days_in_month": total_days,
            "day_of_month": day_of_month,
            "days_remaining": days_remaining,
            "total_budget_irr": total_budget_irr,
            "total_budget_ktoman": rials_to_ktoman(total_budget_irr),
            "spent_irr": spent_irr,
            "spent_ktoman": rials_to_ktoman(spent_irr),
            "remaining_budget_irr": remaining_budget_irr,
            "remaining_budget_ktoman": rials_to_ktoman(remaining_budget_irr),
            "daily_runway_irr": daily_runway_irr,
            "daily_runway_ktoman": rials_to_ktoman(daily_runway_irr),
            "burn_velocity_irr_per_day": int(actual_daily_velocity_irr),
            "burn_velocity_ktoman_per_day": rials_to_ktoman(int(actual_daily_velocity_irr)),
            "burn_velocity_index": burn_velocity_index,
            "projected_spend_irr": projected_spend_irr,
            "projected_spend_ktoman": rials_to_ktoman(projected_spend_irr),
            "days_to_exhaustion": days_to_exhaustion,
            "status": status
        }
