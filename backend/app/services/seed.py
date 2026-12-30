import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.category import Category
from backend.app.models.account import Account
from backend.app.models.user import User

DEFAULT_CATEGORIES = [
    {"name": "Groceries & Supermarket", "slug": "groceries", "type": "EXPENSE", "icon": "shopping-cart", "color": "#6366F1"},
    {"name": "Dining & Cafes", "slug": "dining", "type": "EXPENSE", "icon": "utensils", "color": "#F97316"},
    {"name": "Transport & Commute", "slug": "transport", "type": "EXPENSE", "icon": "car", "color": "#06B6D4"},
    {"name": "Housing & Rent", "slug": "housing", "type": "EXPENSE", "icon": "home", "color": "#8B5CF6"},
    {"name": "Bills & Utilities", "slug": "bills", "type": "EXPENSE", "icon": "receipt", "color": "#3B82F6"},
    {"name": "Healthcare & Medical", "slug": "health", "type": "EXPENSE", "icon": "heart-pulse", "color": "#EC4899"},
    {"name": "Shopping & Fashion", "slug": "shopping", "type": "EXPENSE", "icon": "shopping-bag", "color": "#F43F5E"},
    {"name": "Salary & Wages", "slug": "salary", "type": "INCOME", "icon": "briefcase", "color": "#10B981"},
    {"name": "Freelance & Consulting", "slug": "freelance", "type": "INCOME", "icon": "laptop", "color": "#10B981"},
    {"name": "Investments & Returns", "slug": "investment", "type": "INCOME", "icon": "trending-up", "color": "#06B6D4"},
    {"name": "Bank Fees & Charges", "slug": "bank_fee", "type": "EXPENSE", "icon": "landmark", "color": "#64748B"},
    {"name": "General & Other", "slug": "other", "type": "EXPENSE", "icon": "layers", "color": "#94A3B8"},
]


async def seed_user_defaults(
    db: AsyncSession,
    user: User,
    include_demo_accounts: bool = True,
):
    """Seeds default categories (and optionally demo accounts) for a user."""
    # Check and sync user categories
    cat_res = await db.execute(select(Category).where(Category.user_id == user.id))
    existing_cats = {c.slug: c for c in cat_res.scalars().all()}
    for cat_def in DEFAULT_CATEGORIES:
        if cat_def["slug"] in existing_cats:
            cat = existing_cats[cat_def["slug"]]
            cat.name = cat_def["name"]
            cat.icon = cat_def["icon"]
            cat.color = cat_def["color"]
            cat.is_system = False
        else:
            cat = Category(
                user_id=user.id,
                name=cat_def["name"],
                slug=cat_def["slug"],
                type=cat_def["type"],
                icon=cat_def["icon"],
                color=cat_def["color"],
                is_system=False
            )
            db.add(cat)

    if include_demo_accounts:
        # Check if user has primary bank account
        acc_res = await db.execute(select(Account).where(Account.user_id == user.id))
        if not acc_res.scalars().first():
            # 1. Primary Bank Account
            main_bank = Account(
                user_id=user.id,
                name="کارت اصلی (بانک پاسارگاد)",
                account_type="ASSET",
                subtype="BANK",
                bank_name="PASARGAD",
                card_number_masked="502229******1234",
                card_last_4="1234",
                balance_cached=50_000_000,  # 5,000 k-Toman (50M IRR)
                color="#0F172A",
                icon="credit-card"
            )
            db.add(main_bank)

            # 2. Blu Bank Account
            blu_bank = Account(
                user_id=user.id,
                name="بلو بانک",
                account_type="ASSET",
                subtype="BANK",
                bank_name="SAMAN",
                card_number_masked="621986******5678",
                card_last_4="5678",
                balance_cached=25_000_000,  # 2,500 k-Toman
                color="#1E293B",
                icon="credit-card"
            )
            db.add(blu_bank)

            # 3. Cash wallet
            cash = Account(
                user_id=user.id,
                name="کیف پول نقد",
                account_type="ASSET",
                subtype="CASH",
                balance_cached=5_000_000,  # 500 k-Toman
                color="#22C55E",
                icon="wallet"
            )
            db.add(cash)

            # 4. Opening Balance Equity Account
            opening_equity = Account(
                user_id=user.id,
                name="موجودی اولیه (سرمایه)",
                account_type="EQUITY",
                subtype="opening_balance",
                balance_cached=80_000_000,  # 8,000 k-Toman
                color="#A855F7",
                icon="pie-chart"
            )
            db.add(opening_equity)

    await db.flush()
