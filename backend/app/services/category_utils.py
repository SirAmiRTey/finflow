import uuid
from typing import Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.models.category import Category


def accessible_category_clause(user_id: uuid.UUID):
    """Returns SQLAlchemy filter matching user's own categories or global system categories."""
    return (Category.user_id == user_id) | ((Category.is_system == True) & (Category.user_id.is_(None)))


async def get_accessible_category(
    session: AsyncSession,
    user_id: uuid.UUID,
    category_id: uuid.UUID,
) -> Optional[Category]:
    """Fetches a category by ID only if owned by user_id or a global system category."""
    res = await session.execute(
        select(Category).where(
            Category.id == category_id,
            accessible_category_clause(user_id),
        )
    )
    return res.scalar_one_or_none()


async def get_or_create_fallback_category(
    session: AsyncSession,
    user_id: uuid.UUID,
    slug: str,
    cat_type: str,
    fallback_name: str,
) -> Category:
    """Finds an accessible category by slug (preferring user-owned) or creates a user-scoped fallback."""
    res = await session.execute(
        select(Category)
        .where(accessible_category_clause(user_id), Category.slug == slug)
        .order_by(Category.user_id.is_(None).asc())
    )
    cat = res.scalars().first()
    if cat:
        return cat

    cat = Category(
        user_id=user_id,
        name=fallback_name,
        slug=slug,
        type=cat_type.upper(),
        is_system=False,
    )
    session.add(cat)
    await session.flush()
    return cat
