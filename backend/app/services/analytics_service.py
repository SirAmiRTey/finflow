import statistics
import uuid
from datetime import date, timedelta
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy import select, func, and_
from sqlalchemy.orm import aliased, selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.budget import Budget
from backend.app.services.category_utils import get_accessible_category
from backend.app.services.jalali import (
    JALALI_MONTH_NAMES,
    days_in_jalali_month,
    get_jalali_month_range,
    gregorian_to_jalali,
    jalali_to_gregorian,
    tehran_today,
)
from backend.app.services.currency import rials_to_ktoman, format_ktoman

RANGE_PERIOD_LABELS: Dict[str, str] = {
    "7d": "۷ روز گذشته",
    "30d": "۳۰ روز گذشته",
    "1y": "۱ سال گذشته",
    "all": "کل دوره",
}


def resolve_range_context(
    time_range: str = "month",
    jalali_year: Optional[int] = None,
    jalali_month: Optional[int] = None,
) -> Tuple[Optional[date], Optional[date], int, int, str]:
    """
    Resolves (start_date, end_date, display_year, display_month, period_label)
    in Asia/Tehran for the requested time_range.
    """
    today = tehran_today()
    cur_y, cur_m, _, _ = gregorian_to_jalali(today)
    y = cur_y if jalali_year is None else jalali_year
    m = cur_m if jalali_month is None else jalali_month

    if time_range == "month":
        start_date, end_date = get_jalali_month_range(y, m)
        period_label = f"{JALALI_MONTH_NAMES[m - 1]} {y}"
        return start_date, end_date, y, m, period_label
    if time_range == "7d":
        return today - timedelta(days=6), today, cur_y, cur_m, RANGE_PERIOD_LABELS["7d"]
    if time_range == "30d":
        return today - timedelta(days=29), today, cur_y, cur_m, RANGE_PERIOD_LABELS["30d"]
    if time_range == "1y":
        return today - timedelta(days=364), today, cur_y, cur_m, RANGE_PERIOD_LABELS["1y"]
    if time_range == "all":
        return None, None, cur_y, cur_m, RANGE_PERIOD_LABELS["all"]
    raise ValueError(f"Unsupported time range: {time_range}")


def _date_filters(start_date: Optional[date], end_date: Optional[date]) -> List[Any]:
    filters: List[Any] = []
    if start_date is not None:
        filters.append(Transaction.transaction_date >= start_date)
    if end_date is not None:
        filters.append(Transaction.transaction_date <= end_date)
    return filters


class AnalyticsService:
    @classmethod
    async def get_sankey_flow(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> Dict[str, Any]:
        """
        Builds Sankey diagram data:
        Tier 1 (Income sources) -> Tier 2 (Bank accounts) -> Tier 3 (Expense categories)
        Strictly excludes internal transfers (Asset -> Asset) and non-operating capital/debt movements.
        """
        start_date, end_date, _, _, _ = resolve_range_context(time_range, jalali_year, jalali_month)
        date_filters = _date_filters(start_date, end_date)

        nodes = []
        node_names = set()
        links = []

        def add_node(name: str, depth: int):
            if name not in node_names:
                node_names.add(name)
                nodes.append({"name": name, "depth": depth})

        # 1. Income flows: Income Category/Account (Credit) -> Bank Account (Debit)
        le_income = aliased(LedgerEntry)
        acc_income = aliased(Account)
        le_asset = aliased(LedgerEntry)
        acc_asset = aliased(Account)

        inc_query = select(
            func.coalesce(Transaction.description, acc_income.name),
            acc_asset.name,
            func.sum(le_income.amount)
        ).select_from(Transaction).join(
            le_income, and_(Transaction.id == le_income.transaction_id, le_income.entry_type == "CREDIT")
        ).join(
            acc_income, and_(le_income.account_id == acc_income.id, acc_income.account_type == "INCOME")
        ).join(
            le_asset, and_(Transaction.id == le_asset.transaction_id, le_asset.entry_type == "DEBIT")
        ).join(
            acc_asset, and_(le_asset.account_id == acc_asset.id, acc_asset.account_type == "ASSET")
        ).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            *date_filters,
        ).group_by(
            func.coalesce(Transaction.description, acc_income.name),
            acc_asset.name
        )

        inc_res = await session.execute(inc_query)
        for desc, acc_name, amt in inc_res.all():
            amt_irr = int(amt or 0)
            inc_src = desc or "درآمد عمومی"
            add_node(inc_src, 0)
            add_node(acc_name, 1)
            links.append({
                "source": inc_src,
                "target": acc_name,
                "value": rials_to_ktoman(amt_irr)
            })

        # 2. Expense flows: Bank Account (Credit) -> Expense Category (Debit)
        le_exp = aliased(LedgerEntry)
        acc_exp = aliased(Account)
        le_src = aliased(LedgerEntry)
        acc_src = aliased(Account)

        exp_query = select(
            acc_src.name,
            func.coalesce(Category.name, acc_exp.name),
            func.sum(le_exp.amount)
        ).select_from(Transaction).join(
            le_exp, and_(Transaction.id == le_exp.transaction_id, le_exp.entry_type == "DEBIT")
        ).join(
            acc_exp, and_(le_exp.account_id == acc_exp.id, acc_exp.account_type == "EXPENSE")
        ).join(
            le_src, and_(Transaction.id == le_src.transaction_id, le_src.entry_type == "CREDIT")
        ).join(
            acc_src, and_(le_src.account_id == acc_src.id, acc_src.account_type == "ASSET")
        ).outerjoin(
            Category, Transaction.category_id == Category.id
        ).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            *date_filters,
        ).group_by(
            acc_src.name,
            func.coalesce(Category.name, acc_exp.name)
        )

        exp_res = await session.execute(exp_query)
        for acc_name, cat_name, amt in exp_res.all():
            amt_irr = int(amt or 0)
            target_cat = cat_name or "سایر مخارج"
            add_node(acc_name, 1)
            add_node(target_cat, 2)
            links.append({
                "source": acc_name,
                "target": target_cat,
                "value": rials_to_ktoman(amt_irr)
            })

        return {"nodes": nodes, "links": links}

    @classmethod
    async def get_jalali_heatmap(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> Dict[str, Any]:
        """
        Builds spending buckets for the requested time_range:
        - "month": daily buckets 1..days_in_month
        - "7d" / "30d": chronological daily buckets from start_date to end_date
        - "1y" / "all": chronological monthly rollup buckets grouped by (jalali_year, jalali_month)
        """
        start_date, end_date, disp_y, disp_m, period_label = resolve_range_context(
            time_range, jalali_year, jalali_month
        )
        date_filters = _date_filters(start_date, end_date)

        if time_range == "month":
            total_days = days_in_jalali_month(disp_y, disp_m)
            day_totals = {d: {"amount_irr": 0, "count": 0} for d in range(1, total_days + 1)}

            query = select(
                Transaction.jalali_day,
                func.sum(LedgerEntry.amount),
                func.count(Transaction.id.distinct())
            ).join(
                Transaction, LedgerEntry.transaction_id == Transaction.id
            ).join(
                Account, LedgerEntry.account_id == Account.id
            ).where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                *date_filters,
                Account.account_type == "EXPENSE",
                LedgerEntry.entry_type == "DEBIT"
            ).group_by(Transaction.jalali_day)

            res = await session.execute(query)
            for j_day, sum_amt, count in res.all():
                if j_day is not None and 1 <= j_day <= total_days:
                    day_totals[j_day]["amount_irr"] = int(sum_amt or 0)
                    day_totals[j_day]["count"] = int(count or 0)

            data = [
                {
                    "day": d,
                    "jalali_year": disp_y,
                    "jalali_month": disp_m,
                    "jalali_day": d,
                    "jalali_date": f"{disp_y:04d}/{disp_m:02d}/{d:02d}",
                    "label": f"{d}",
                    "bucket_type": "day",
                    "amount_irr": day_totals[d]["amount_irr"],
                    "amount_ktoman": rials_to_ktoman(day_totals[d]["amount_irr"]),
                    "count": day_totals[d]["count"],
                }
                for d in range(1, total_days + 1)
            ]

            return {
                "jalali_year": disp_y,
                "jalali_month": disp_m,
                "days_in_month": total_days,
                "range": "month",
                "period_label": period_label,
                "bucket_type": "day",
                "daily_data": data,
            }

        if time_range in ("7d", "30d"):
            assert start_date is not None and end_date is not None
            query = select(
                Transaction.jalali_year,
                Transaction.jalali_month,
                Transaction.jalali_day,
                func.sum(LedgerEntry.amount),
                func.count(Transaction.id.distinct()),
            ).join(
                Transaction, LedgerEntry.transaction_id == Transaction.id
            ).join(
                Account, LedgerEntry.account_id == Account.id
            ).where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                *date_filters,
                Account.account_type == "EXPENSE",
                LedgerEntry.entry_type == "DEBIT",
            ).group_by(Transaction.jalali_year, Transaction.jalali_month, Transaction.jalali_day)

            res = await session.execute(query)
            totals_map: Dict[Tuple[int, int, int], Dict[str, int]] = {}
            for jy, jm, jd, sum_amt, count in res.all():
                totals_map[(int(jy), int(jm), int(jd))] = {
                    "amount_irr": int(sum_amt or 0),
                    "count": int(count or 0),
                }

            data = []
            cur_d = start_date
            idx = 1
            while cur_d <= end_date:
                jy, jm, jd, j_str = gregorian_to_jalali(cur_d)
                bucket = totals_map.get((jy, jm, jd), {"amount_irr": 0, "count": 0})
                data.append(
                    {
                        "day": idx,
                        "jalali_year": jy,
                        "jalali_month": jm,
                        "jalali_day": jd,
                        "jalali_date": j_str,
                        "label": f"{jm:02d}/{jd:02d}",
                        "bucket_type": "day",
                        "amount_irr": bucket["amount_irr"],
                        "amount_ktoman": rials_to_ktoman(bucket["amount_irr"]),
                        "count": bucket["count"],
                    }
                )
                cur_d += timedelta(days=1)
                idx += 1

            return {
                "jalali_year": disp_y,
                "jalali_month": disp_m,
                "days_in_month": len(data),
                "range": time_range,
                "period_label": period_label,
                "bucket_type": "day",
                "daily_data": data,
            }

        # Monthly rollup for "1y" and "all"
        query = select(
            Transaction.jalali_year,
            Transaction.jalali_month,
            func.sum(LedgerEntry.amount),
            func.count(Transaction.id.distinct()),
        ).join(
            Transaction, LedgerEntry.transaction_id == Transaction.id
        ).join(
            Account, LedgerEntry.account_id == Account.id
        ).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            *date_filters,
            Account.account_type == "EXPENSE",
            LedgerEntry.entry_type == "DEBIT",
        ).group_by(
            Transaction.jalali_year,
            Transaction.jalali_month,
        ).order_by(
            Transaction.jalali_year.asc(),
            Transaction.jalali_month.asc(),
        )

        res = await session.execute(query)
        data = []
        for idx, (jy, jm, sum_amt, count) in enumerate(res.all(), start=1):
            amt_irr = int(sum_amt or 0)
            j_str = f"{int(jy):04d}/{int(jm):02d}"
            data.append(
                {
                    "day": idx,
                    "jalali_year": int(jy),
                    "jalali_month": int(jm),
                    "jalali_day": None,
                    "jalali_date": j_str,
                    "label": j_str,
                    "bucket_type": "month",
                    "amount_irr": amt_irr,
                    "amount_ktoman": rials_to_ktoman(amt_irr),
                    "count": int(count or 0),
                }
            )

        return {
            "jalali_year": disp_y,
            "jalali_month": disp_m,
            "days_in_month": len(data),
            "range": time_range,
            "period_label": period_label,
            "bucket_type": "month",
            "daily_data": data,
        }

    @classmethod
    async def get_cumulative_burn(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> Dict[str, Any]:
        """
        Computes cumulative actual spend vs linear ideal budget vs projected trajectory.
        For non-month ranges, computes rolling cumulative spend across daily ("7d"/"30d")
        or monthly ("1y"/"all") buckets with 0.0 budget cap.
        """
        if time_range != "month":
            heatmap = await cls.get_jalali_heatmap(
                session, user_id, jalali_year, jalali_month, time_range=time_range
            )
            days: List[str] = []
            actual_spend: List[Optional[float]] = []
            cumulative = 0.0
            for item in heatmap["daily_data"]:
                days.append(item["label"])
                cumulative += item["amount_ktoman"]
                actual_spend.append(round(cumulative, 2))
            return {
                "days": days,
                "actual_spend": actual_spend,
                "ideal_spend": [0.0 for _ in days],
                "projected_spend": [None for _ in days],
                "budget_cap_ktoman": 0.0,
            }

        total_days = days_in_jalali_month(jalali_year, jalali_month)

        # Budget cap
        b_res = await session.execute(
            select(func.sum(Budget.amount)).where(
                Budget.user_id == user_id,
                Budget.jalali_year == jalali_year,
                Budget.jalali_month == jalali_month
            )
        )
        budget_cap_irr = int(b_res.scalar() or 0)
        budget_cap_ktoman = rials_to_ktoman(budget_cap_irr)

        # Daily expense
        heatmap = await cls.get_jalali_heatmap(
            session, user_id, jalali_year, jalali_month, time_range="month"
        )
        daily_map = {item["day"]: item["amount_ktoman"] for item in heatmap["daily_data"]}

        days = [f"{d}" for d in range(1, total_days + 1)]
        actual_spend = []
        ideal_spend = []
        projected_spend = []

        cumulative = 0.0
        ideal_slope = budget_cap_ktoman / total_days if total_days > 0 else 0

        # Current active day
        from backend.app.services.jalali import current_jalali
        c_y, c_m, c_d, _ = current_jalali()
        as_of_day = c_d if (jalali_year == c_y and jalali_month == c_m) else (total_days if jalali_year < c_y or (jalali_year == c_y and jalali_month < c_m) else 1)

        for d in range(1, total_days + 1):
            if d <= as_of_day:
                cumulative += daily_map.get(d, 0.0)
                actual_spend.append(round(cumulative, 2))
            else:
                actual_spend.append(None)

            ideal_val = round(ideal_slope * d, 2)
            ideal_spend.append(ideal_val)

        # Projected spend
        velocity = cumulative / max(1, as_of_day)
        for d in range(1, total_days + 1):
            if d < as_of_day:
                projected_spend.append(None)
            else:
                proj_val = round(cumulative + velocity * (d - as_of_day), 2)
                projected_spend.append(proj_val)

        return {
            "days": days,
            "actual_spend": actual_spend,
            "ideal_spend": ideal_spend,
            "projected_spend": projected_spend,
            "budget_cap_ktoman": budget_cap_ktoman
        }

    @classmethod
    async def get_top_outliers(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> List[Dict[str, Any]]:
        """
        Detects statistical spending anomalies:
        - Transaction > 2.5x median expense OR >= 15% of total period spend
        """
        start_date, end_date, _, _, _ = resolve_range_context(time_range, jalali_year, jalali_month)
        date_filters = _date_filters(start_date, end_date)

        q = select(
            Transaction.id,
            Transaction.description,
            Transaction.jalali_date,
            LedgerEntry.amount,
            Category.name.label("category_name"),
            Category.slug.label("category_slug")
        ).join(
            LedgerEntry, Transaction.id == LedgerEntry.transaction_id
        ).join(
            Account, LedgerEntry.account_id == Account.id
        ).outerjoin(
            Category, Transaction.category_id == Category.id
        ).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            *date_filters,
            Account.account_type == "EXPENSE",
            LedgerEntry.entry_type == "DEBIT"
        ).order_by(LedgerEntry.amount.desc())

        res = await session.execute(q)
        rows = res.all()
        if not rows:
            return []

        amounts = [int(r[3] or 0) for r in rows]
        total_spend = sum(amounts)
        median_val = statistics.median(amounts) if amounts else 0

        threshold_multiplier = 2.5
        outliers = []

        for tx_id, desc, j_date, amt, cat_name, cat_slug in rows:
            amt_irr = int(amt or 0)
            multiplier = round(amt_irr / max(1, median_val), 1)
            pct = round((amt_irr / max(1, total_spend)) * 100, 1)

            if amt_irr >= (median_val * threshold_multiplier) or pct >= 15.0:
                outliers.append({
                    "id": str(tx_id),
                    "title": desc or "هزینه بدون عنوان",
                    "category": cat_name or "متفرقه",
                    "category_slug": cat_slug or "other",
                    "amount_irr": amt_irr,
                    "amount_ktoman": rials_to_ktoman(amt_irr),
                    "jalali_date": j_date,
                    "anomaly_multiplier": multiplier,
                    "percentage_of_total": pct
                })

        return outliers[:10]

    @classmethod
    async def get_category_donut(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> Dict[str, Any]:
        """
        Builds Category Donut distribution with percentages and total k-Toman KPI.
        """
        start_date, end_date, _, _, _ = resolve_range_context(time_range, jalali_year, jalali_month)
        date_filters = _date_filters(start_date, end_date)

        q = select(
            Category.id,
            Category.name,
            Category.color,
            func.sum(LedgerEntry.amount)
        ).join(
            Transaction, LedgerEntry.transaction_id == Transaction.id
        ).join(
            Account, LedgerEntry.account_id == Account.id
        ).outerjoin(
            Category, Transaction.category_id == Category.id
        ).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            *date_filters,
            Account.account_type == "EXPENSE",
            LedgerEntry.entry_type == "DEBIT"
        ).group_by(Category.id, Category.name, Category.color)

        res = await session.execute(q)
        rows = res.all()

        total_irr = sum(int(r[3] or 0) for r in rows)
        total_ktoman = rials_to_ktoman(total_irr)

        series_data = []
        palette = ["#22C55E", "#38BDF8", "#F59E0B", "#EF4444", "#A855F7", "#EC4899", "#14B8A6", "#64748B"]

        for idx, (cat_id, cat_name, cat_color, amt) in enumerate(rows):
            amt_irr = int(amt or 0)
            name = cat_name or "سایر"
            color = cat_color or palette[idx % len(palette)]
            val_ktoman = rials_to_ktoman(amt_irr)
            pct = round((amt_irr / max(1, total_irr)) * 100, 1)
            series_data.append({
                "category_id": str(cat_id) if cat_id else None,
                "name": name,
                "value": val_ktoman,
                "amount_irr": amt_irr,
                "color": color,
                "percentage": pct
            })

        return {
            "total_irr": total_irr,
            "total_ktoman": total_ktoman,
            "total_formatted": format_ktoman(total_irr),
            "series": series_data
        }

    @classmethod
    async def get_monthly_overview(
        cls,
        session: AsyncSession,
        user_id: Any,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> Dict[str, Any]:
        """Returns income, expense, net savings, and posted transaction count for the requested range."""
        start_date, end_date, disp_y, disp_m, period_label = resolve_range_context(
            time_range, jalali_year, jalali_month
        )
        date_filters = _date_filters(start_date, end_date)

        inc_q = (
            select(func.coalesce(func.sum(LedgerEntry.amount), 0))
            .join(Transaction, LedgerEntry.transaction_id == Transaction.id)
            .join(Account, LedgerEntry.account_id == Account.id)
            .where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                *date_filters,
                Account.account_type == "INCOME",
                LedgerEntry.entry_type == "CREDIT",
            )
        )
        income_irr = int((await session.execute(inc_q)).scalar() or 0)

        exp_q = (
            select(func.coalesce(func.sum(LedgerEntry.amount), 0))
            .join(Transaction, LedgerEntry.transaction_id == Transaction.id)
            .join(Account, LedgerEntry.account_id == Account.id)
            .where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                *date_filters,
                Account.account_type == "EXPENSE",
                LedgerEntry.entry_type == "DEBIT",
            )
        )
        expense_irr = int((await session.execute(exp_q)).scalar() or 0)

        cnt_q = select(func.count(Transaction.id)).where(
            Transaction.user_id == user_id,
            Transaction.status != "VOIDED",
            *date_filters,
        )
        tx_count = int((await session.execute(cnt_q)).scalar() or 0)

        net_savings_irr = income_irr - expense_irr
        return {
            "jalali_year": disp_y,
            "jalali_month": disp_m,
            "range": time_range,
            "period_label": period_label,
            "income_irr": income_irr,
            "income_ktoman": rials_to_ktoman(income_irr),
            "expense_irr": expense_irr,
            "expense_ktoman": rials_to_ktoman(expense_irr),
            "net_savings_irr": net_savings_irr,
            "net_savings_ktoman": rials_to_ktoman(net_savings_irr),
            "transaction_count": tx_count,
        }

    @classmethod
    async def get_category_drill(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        category_id: uuid.UUID,
        jalali_year: int,
        jalali_month: int,
        time_range: str = "month",
    ) -> Optional[Dict[str, Any]]:
        """Returns category info, spend, monthly budget cap (in month mode), and transactions for the range."""
        from backend.app.api.v1.transactions import serialize_transaction

        category = await get_accessible_category(session, user_id, category_id)
        if not category:
            return None

        start_date, end_date, disp_y, disp_m, period_label = resolve_range_context(
            time_range, jalali_year, jalali_month
        )
        date_filters = _date_filters(start_date, end_date)

        tx_q = (
            select(Transaction)
            .options(
                selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
                selectinload(Transaction.category),
            )
            .where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                Transaction.category_id == category_id,
                *date_filters,
            )
            .order_by(Transaction.transaction_date.desc(), Transaction.created_at.desc())
        )
        txs = (await session.execute(tx_q)).scalars().all()
        serialized = [serialize_transaction(tx) for tx in txs]
        total_irr = sum((t.amount_irr or 0) for t in serialized)

        budget_cap_irr: Optional[int] = None
        budget_cap_ktoman: Optional[float] = None
        budget_percentage: Optional[float] = None
        if time_range == "month":
            b_res = await session.execute(
                select(Budget).where(
                    Budget.user_id == user_id,
                    Budget.category_id == category_id,
                    Budget.jalali_year == disp_y,
                    Budget.jalali_month == disp_m,
                )
            )
            budget = b_res.scalar_one_or_none()
            if budget:
                budget_cap_irr = int(budget.amount or 0)
                budget_cap_ktoman = rials_to_ktoman(budget_cap_irr)
                budget_percentage = round((total_irr / budget_cap_irr) * 100, 1) if budget_cap_irr > 0 else 0.0

        return {
            "jalali_year": disp_y,
            "jalali_month": disp_m,
            "range": time_range,
            "period_label": period_label,
            "category": {
                "id": category.id,
                "name": category.name,
                "slug": category.slug,
                "type": category.type,
                "icon": category.icon,
                "color": category.color,
            },
            "total_irr": total_irr,
            "total_ktoman": rials_to_ktoman(total_irr),
            "total_formatted": format_ktoman(total_irr),
            "transaction_count": len(serialized),
            "budget_cap_irr": budget_cap_irr,
            "budget_cap_ktoman": budget_cap_ktoman,
            "budget_percentage": budget_percentage,
            "transactions": serialized,
        }

    @classmethod
    async def get_heatmap_day(
        cls,
        session: AsyncSession,
        user_id: uuid.UUID,
        jalali_year: int,
        jalali_month: int,
        jalali_day: int,
    ) -> Dict[str, Any]:
        """Returns Jalali date summary (income/expense/net) and chronological transactions for a specific day."""
        from backend.app.api.v1.transactions import serialize_transaction

        target_date = jalali_to_gregorian(jalali_year, jalali_month, jalali_day)
        jalali_date = f"{jalali_year:04d}/{jalali_month:02d}/{jalali_day:02d}"
        period_label = f"{jalali_day} {JALALI_MONTH_NAMES[jalali_month - 1]} {jalali_year}"

        tx_q = (
            select(Transaction)
            .options(
                selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
                selectinload(Transaction.category),
            )
            .where(
                Transaction.user_id == user_id,
                Transaction.status != "VOIDED",
                Transaction.transaction_date == target_date,
            )
            .order_by(Transaction.transaction_time.asc().nulls_last(), Transaction.created_at.asc())
        )
        txs = (await session.execute(tx_q)).scalars().all()

        income_irr = 0
        expense_irr = 0
        for tx in txs:
            for entry in tx.ledger_entries:
                if not entry.account:
                    continue
                acc_type = entry.account.account_type.upper()
                if acc_type == "INCOME" and entry.entry_type == "CREDIT":
                    income_irr += entry.amount
                elif acc_type == "EXPENSE" and entry.entry_type == "DEBIT":
                    expense_irr += entry.amount

        net_irr = income_irr - expense_irr
        serialized = [serialize_transaction(tx) for tx in txs]

        return {
            "jalali_year": jalali_year,
            "jalali_month": jalali_month,
            "jalali_day": jalali_day,
            "jalali_date": jalali_date,
            "period_label": period_label,
            "income_irr": income_irr,
            "income_ktoman": rials_to_ktoman(income_irr),
            "expense_irr": expense_irr,
            "expense_ktoman": rials_to_ktoman(expense_irr),
            "net_irr": net_irr,
            "net_ktoman": rials_to_ktoman(net_irr),
            "transaction_count": len(serialized),
            "transactions": serialized,
        }
