from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.core.database import engine, Base, AsyncSessionLocal
from backend.app.api.v1.router import api_router
from backend.app.models import *  # Import all models for declarative registration
from backend.app.services.seed import seed_user_defaults
from backend.app.core.security import get_password_hash
from sqlalchemy import select


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database tables
    async with engine.begin() as conn:
        if "postgresql" in settings.DATABASE_URL:
            from sqlalchemy import text
            await conn.execute(text("CREATE SCHEMA IF NOT EXISTS finflow;"))
            await conn.execute(text("SET search_path TO finflow;"))
            await conn.execute(text("ALTER TABLE debts_loans ADD COLUMN IF NOT EXISTS origin_type VARCHAR(30) DEFAULT 'CASH_OUTFLOW' NOT NULL;"))
            await conn.execute(text("ALTER TABLE debts_loans ADD COLUMN IF NOT EXISTS income_category_id UUID REFERENCES categories(id) ON DELETE SET NULL;"))
        await conn.run_sync(Base.metadata.create_all)

    # Seed default user and demo data if database is empty
    async with AsyncSessionLocal() as session:
        user_res = await session.execute(select(User))
        demo_user = user_res.scalars().first()
        if not demo_user:
            demo_user = User(
                username="demo",
                email="demo@finflow.ir",
                hashed_password=get_password_hash("finflow123"),
                full_name="کاربر نمونه FinFlow",
                currency_preference="k-toman"
            )
            session.add(demo_user)
            await session.flush()
            await seed_user_defaults(session, demo_user)
            await session.commit()
        else:
            await seed_user_defaults(session, demo_user)
            await session.commit()

    yield
    await engine.dispose()


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="سیستم مدیریت مالی و حسابداری شخصی دوطرفه FinFlow (مخصوص ایران)",
    version="1.0.0",
    lifespan=lifespan
)

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["system"])
async def health_check():
    return {"status": "healthy"}


@app.get("/", tags=["system"])
async def root():
    return {
        "message": "به سرویس مدیریت مالی FinFlow خوش آمدید.",
        "docs_url": "/docs",
        "api_v1": settings.API_V1_STR
    }
