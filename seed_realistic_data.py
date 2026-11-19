import asyncio
import uuid
from datetime import date, time, timedelta
import jdatetime
from sqlalchemy import select, delete

from backend.app.core.database import AsyncSessionLocal
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry
from backend.app.models.debt import DebtLoan, DebtSettlement
from backend.app.models.budget import Budget
from backend.app.services.ledger_engine import LedgerEngine
from backend.app.services.debt_service import DebtService
from backend.app.services.jalali import current_jalali, jalali_to_gregorian


async def seed_data():
    async with AsyncSessionLocal() as session:
        # 1. Fetch demo user
        user_res = await session.execute(select(User).where(User.email == "demo@finflow.ir"))
        user = user_res.scalar_one_or_none()
        if not user:
            print("Demo user not found!")
            return

        user_id = user.id
        print(f"Seeding rich financial data for demo user: {user.email} ({user_id})")

        # 2. Clean existing user transactions, debts, budgets to ensure clean seed
        await session.execute(delete(DebtSettlement).where(DebtSettlement.debt_id.in_(
            select(DebtLoan.id).where(DebtLoan.user_id == user_id)
        )))
        await session.execute(delete(DebtLoan).where(DebtLoan.user_id == user_id))
        await session.execute(delete(LedgerEntry).where(LedgerEntry.transaction_id.in_(
            select(Transaction.id).where(Transaction.user_id == user_id)
        )))
        await session.execute(delete(Transaction).where(Transaction.user_id == user_id))
        await session.execute(delete(Budget).where(Budget.user_id == user_id))
        await session.flush()

        # 3. Fetch or Create primary bank accounts
        acc_res = await session.execute(
            select(Account).where(Account.user_id == user_id, Account.subtype.in_(["bank", "cash"]))
        )
        existing_accounts = {a.name: a for a in acc_res.scalars().all()}

        # Reset existing balance_cached to 0
        for acc in existing_accounts.values():
            acc.balance_cached = 0

        # Define 3 standard bank cards
        card_mellat = existing_accounts.get("کارت اصلی (بانک پاسارگاد)") or existing_accounts.get("کارت بانک ملت")
        if not card_mellat:
            card_mellat = Account(
                user_id=user_id,
                name="کارت اصلی بانک ملت",
                account_type="ASSET",
                subtype="bank",
                bank_name="MELLAT",
                card_number_masked="610433******1234",
                card_last_4="1234",
                balance_cached=0,
                color="#E11D48",
                icon="credit-card"
            )
            session.add(card_mellat)
            await session.flush()

        card_blu = existing_accounts.get("کارت بلوبانک (سامان)")
        if not card_blu:
            card_blu = Account(
                user_id=user_id,
                name="کارت بلوبانک (سامان)",
                account_type="ASSET",
                subtype="bank",
                bank_name="BLU",
                card_number_masked="621986******5678",
                card_last_4="5678",
                balance_cached=0,
                color="#3B82F6",
                icon="credit-card"
            )
            session.add(card_blu)
            await session.flush()

        cash_wallet = existing_accounts.get("کیف پول نقدی")
        if not cash_wallet:
            cash_wallet = Account(
                user_id=user_id,
                name="کیف پول نقدی",
                account_type="ASSET",
                subtype="cash",
                balance_cached=0,
                color="#10B981",
                icon="wallet"
            )
            session.add(cash_wallet)
            await session.flush()

        # 4. Fetch Categories
        cat_res = await session.execute(select(Category))
        categories = {c.slug: c for c in cat_res.scalars().all()}
        print(f"Loaded {len(categories)} categories")

        # Exact categories
        cat_groceries = categories["groceries"]
        cat_dining = categories["dining"]
        cat_transport = categories["transport"]
        cat_bills = categories["bills"]
        cat_health = categories["health"]
        cat_shopping = categories["shopping"]
        cat_salary = categories["salary"]
        cat_investment = categories["investment"]
        cat_other = categories["other"]

        # Current Jalali date info
        j_year, j_month, j_day, j_formatted = current_jalali()
        print(f"Current Jalali Date: {j_formatted}")

        # Initial opening equity so balance sheet starts in positive standing
        # 1 k-toman = 10,000 IRR. 70,000 k-Toman = 700,000,000 IRR
        equity_acc_res = await session.execute(
            select(Account).where(Account.user_id == user_id, Account.account_type == "EQUITY")
        )
        equity_acc = equity_acc_res.scalar_one_or_none()
        if not equity_acc:
            equity_acc = Account(
                user_id=user_id,
                name="سرمایه اولیه و دارایی پایه",
                account_type="EQUITY",
                subtype="equity",
                balance_cached=0,
                color="#64748B"
            )
            session.add(equity_acc)
            await session.flush()

        # Opening balance entry on 1st of current month
        d1_greg = jalali_to_gregorian(j_year, j_month, 1)
        await LedgerEngine.post_transaction(
            session=session,
            user_id=user_id,
            tx_date=d1_greg,
            description="موجودی اولیه آغاز ماه",
            entries_data=[
                {"account_id": card_mellat.id, "entry_type": "DEBIT", "amount": 40_000 * 10_000, "notes": "افتتاح حساب ملت"},
                {"account_id": card_blu.id, "entry_type": "DEBIT", "amount": 20_000 * 10_000, "notes": "افتتاح حساب بلو"},
                {"account_id": cash_wallet.id, "entry_type": "DEBIT", "amount": 2_000 * 10_000, "notes": "موجودی نقد"},
                {"account_id": equity_acc.id, "entry_type": "CREDIT", "amount": 62_000 * 10_000, "notes": "سرمایه اولیه"}
            ],
            source="MANUAL"
        )

        # 5. Add Incomes
        # Salary on day 1
        await LedgerEngine.create_quick_income(
            session=session,
            user_id=user_id,
            amount_irr=65_000 * 10_000,  # 65,000 k-Toman (650M IRR)
            bank_account_id=card_mellat.id,
            category=cat_salary,
            description="واریز حقوق ماهانه شرکت تستی",
            tx_date=jalali_to_gregorian(j_year, j_month, 1),
            tx_time=time(9, 15),
            source="BANK_SMS",
            raw_sms="بانک ملت\nواریز: ۶۵۰,۰۰۰,۰۰۰ ریال\nبه: ۶۱۰۴۳۳******۱۲۳۴\nبابت: حقوق و دستمزد\n۱۴۰۳/۰۸/۰۱ ۰۹:۱۵"
        )

        # Freelance Income on day 12
        day_freelance = min(12, j_day)
        await LedgerEngine.create_quick_income(
            session=session,
            user_id=user_id,
            amount_irr=18_500 * 10_000,  # 18,500 k-Toman
            bank_account_id=card_blu.id,
            category=cat_investment,
            description="تسویه پروژه طراحی نرم‌افزار مالی",
            tx_date=jalali_to_gregorian(j_year, j_month, day_freelance),
            tx_time=time(16, 40),
            source="BANK_SMS",
            raw_sms="بانک سامان\nواریز: ۱۸۵,۰۰۰,۰۰۰ ریال\nبه: ۶۲۱۹۸۶******۵۶۷۸\nانتقال پایا\n۱۴۰۳/۰۸/۱۲ ۱۶:۴۰"
        )

        # 6. Add Expenses distributed throughout the month
        expense_plan = [
            (2, 4_500, card_mellat.id, cat_groceries, "خرید مواد غذایی ماهانه هایپراستار", time(11, 20), "برداشت هایپراستار"),
            (4, 180, card_blu.id, cat_transport, "سوخت بنزین خودرو جایگاه آزادی", time(18, 5), "جایگاه سوخت آزادی"),
            (5, 850, card_blu.id, cat_dining, "ناهار کاری در رستوران ارکیده", time(13, 30), "رستوران ارکیده"),
            (7, 320, card_mellat.id, cat_transport, "شارژ اسنپ و تپسی", time(8, 45), "اسنپ"),
            (9, 18_000, card_mellat.id, cat_other, "اجاره بهای ماهانه واحد مسکونی", time(10, 0), "اجاره مسکن"),  # Outlier!
            (11, 620, card_mellat.id, cat_groceries, "خرید میوه و تره‌بار هفتگی", time(17, 15), "میوه فروشی نوبهار"),
            (13, 450, card_blu.id, cat_health, "داروخانه دکتر راد و ویزیت دندانپزشکی", time(19, 0), "داروخانه راد"),
            (15, 290, card_mellat.id, cat_bills, "پرداخت قبوض برق و گاز", time(14, 10), "قبوض خدماتی"),
            (18, 1_250, card_blu.id, cat_shopping, "خرید لوازم اداری و تجهیزات کاری", time(16, 20), "دیجی‌کالا"),
            (20, 550, card_mellat.id, cat_dining, "شام خانوادگی رستوران سنتی", time(21, 30), "رستوران سنتی"),
            (22, 140, cash_wallet.id, cat_groceries, "خرید نان سنگک و لبنیات محلی", time(7, 45), "نانوایی سنگک"),
            (24, 780, card_mellat.id, cat_transport, "سرویس دوره‌ای خودرو و تعویض روغن", time(15, 0), "تعویض روغنی سهند"),
        ]

        for d_num, amount_kt, card_id, cat, desc, t_val, raw_sub in expense_plan:
            # Map day to valid day in current month
            safe_day = max(1, min(d_num, 29))
            g_date = jalali_to_gregorian(j_year, j_month, safe_day)
            amt_irr = int(amount_kt * 10_000)

            await LedgerEngine.create_quick_expense(
                session=session,
                user_id=user_id,
                amount_irr=amt_irr,
                bank_account_id=card_id,
                category=cat,
                description=desc,
                tx_date=g_date,
                tx_time=t_val,
                source="BANK_SMS",
                raw_sms=f"برداشت: {amt_irr:,} ریال\nکارت: ۱۲۳۴\n{desc}"
            )

        # 7. Add Debts and Loans
        print("Creating realistic debts and loan book entries...")
        due_day = jalali_to_gregorian(j_year, j_month, 28)

        # Loan to Ali (Receivable / Talab) = 10,000 k-Toman
        debt_receivable = await DebtService.create_debt(
            session=session,
            user_id=user_id,
            contact_name="علی محمدی",
            debt_type="RECEIVABLE",
            total_amount_irr=10_000 * 10_000,
            bank_account_id=card_mellat.id,
            due_date=due_day,
            contact_phone="09123456789",
            notes="قرض دوستانه برای خرید تجهیزات"
        )

        # Partial settlement on Ali's debt: settled 4,000 k-Toman
        await DebtService.settle_debt(
            session=session,
            user_id=user_id,
            debt_id=debt_receivable.id,
            settlement_amount_irr=4_000 * 10_000,
            bank_account_id=card_mellat.id,
            settlement_date=jalali_to_gregorian(j_year, j_month, min(16, j_day)),
            notes="دریافت قسط اول قرض"
        )

        # Borrowed from Hossein (Payable / Qarz) = 5,000 k-Toman
        await DebtService.create_debt(
            session=session,
            user_id=user_id,
            contact_name="حسین احمدی",
            debt_type="PAYABLE",
            total_amount_irr=5_000 * 10_000,
            bank_account_id=card_blu.id,
            due_date=due_day,
            contact_phone="09198765432",
            notes="قرض موقت کاری"
        )

        # 8. Set Monthly Budgets across distinct categories
        budget_specs = [
            (cat_groceries, 6_000 * 10_000),
            (cat_dining, 2_000 * 10_000),
            (cat_transport, 2_500 * 10_000),
            (cat_shopping, 3_000 * 10_000),
            (cat_bills, 1_000 * 10_000),
            (cat_health, 1_500 * 10_000),
            (cat_other, 25_000 * 10_000),
        ]
        for c_obj, b_amount in budget_specs:
            if c_obj:
                b_entry = Budget(
                    user_id=user_id,
                    category_id=c_obj.id,
                    amount=b_amount,
                    jalali_year=j_year,
                    jalali_month=j_month
                )
                session.add(b_entry)

        # Commit everything
        await session.commit()
        print("Successfully committed rich demo financial records into database!")

        # Verify Balance Sheet
        bs = await LedgerEngine.compute_balance_sheet(session, user_id)
        print("Balance Sheet Health Check:")
        print(f"  - Total Assets:     {bs['total_assets_ktoman']} k-Toman")
        print(f"  - Total Liabilities:{bs['total_liabilities_ktoman']} k-Toman")
        print(f"  - Total Equity:     {bs['total_equity_ktoman']} k-Toman")
        print(f"  - Net Worth:        {bs['net_worth_ktoman']} k-Toman")
        print(f"  - Balanced:         {bs['is_balanced']}")


if __name__ == "__main__":
    asyncio.run(seed_data())
