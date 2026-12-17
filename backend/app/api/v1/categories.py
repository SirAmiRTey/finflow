import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.category import Category
from backend.app.schemas.category import CategoryCreate, CategoryRead
from backend.app.api.v1.deps import get_current_user
from backend.app.services.category_utils import accessible_category_clause, get_accessible_category

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("/", response_model=List[CategoryRead])
async def list_categories(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = select(Category).where(
        accessible_category_clause(current_user.id)
    ).order_by(Category.created_at.asc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
async def create_category(
    cat_in: CategoryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if cat_in.parent_id:
        parent = await get_accessible_category(db, current_user.id, cat_in.parent_id)
        if not parent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی والد یافت نشد.")

    category = Category(
        user_id=current_user.id,
        name=cat_in.name,
        slug=cat_in.slug,
        type=cat_in.type.upper(),
        parent_id=cat_in.parent_id,
        icon=cat_in.icon or "tag",
        color=cat_in.color or "#22C55E",
        is_system=False
    )
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return category
