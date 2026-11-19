import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.category import Category
from backend.app.models.account import Account
from backend.app.models.user import User

DEFAULT_CATEGORIES = [
    {"name": "خوراکی و سوپرمارکت", "slug": "groceries", "type": "EXPENSE", "icon": "shopping-cart", "color": "#22C55E"},
    {"name": "رستوران و کافه", "slug": "dining", "type": "EXPENSE", "icon": "utensils", "color": "#F97316"},
    {"name": "حمل و نقل", "slug": "transport", "type": "EXPENSE", "icon": "car", "color": "#38BDF8"},
    {"name": "قبوض و اینترنت", "slug": "bills", "type": "EXPENSE", "icon": "receipt", "color": "#A855F7"},
    {"name": "سلامت و درمان", "slug": "health", "type": "EXPENSE", "icon": "heart-pulse", "color": "#EF4444"},
    {"name": "خرید و پوشاک", "slug": "shopping", "type": "EXPENSE", "icon": "bag", "color": "#EC4899"},
    {"name": "حقوق و دستمزد", "slug": "salary", "type": "INCOME", "icon": "briefcase", "color": "#10B981"},
    {"name": "سود سرمایه‌گذاری", "slug": "investment", "type": "INCOME", "icon": "trending-up", "color": "#06B6D4"},
    {"name": "کارمزد بانکی", "slug": "bank_fee", "type": "EXPENSE", "icon": "landmark", "color": "#64748B"},
    {"name": "متفرقه", "slug": "other", "type": "EXPENSE", "icon": "more-horizontal", "color": "#94A3B8"},
]


async def seed_user_defaults(db: AsyncSession, user: User):
    """Seeds default categories and accounts for a user if they don't already exist."""
    # Check if user has categories
    cat_res = await db.execute(select(Category).where(Category.user_id == user.id))
    if not cat_res.scalars().first():
        for cat_def in DEFAULT_CATEGORIES:
            cat = Category(
                user_id=user.id,
                name=cat_def["name"],
                slug=cat_def["slug"],
                type=cat_def["type"],
                icon=cat_def["icon"],
                color=cat_def["color"],
                is_system=True
            )
            db.add(cat)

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
