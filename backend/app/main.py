import asyncio
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from backend.app.core.config import settings
from backend.app.core.database import engine, Base, AsyncSessionLocal, get_db
from backend.app.api.v1.router import api_router
from backend.app.models import *  # Import all models for declarative registration
from backend.app.services.seed import seed_user_defaults
from backend.app.core.security import get_password_hash
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database tables only for SQLite or explicit test environment.
    # Production PostgreSQL schemas are managed exclusively via Alembic migrations.
    is_sqlite = "sqlite" in settings.DATABASE_URL
    if is_sqlite or settings.ENVIRONMENT == "test":
        async with engine.begin() as conn:
            if "postgresql" in settings.DATABASE_URL:
                from sqlalchemy import text
                await conn.execute(text("CREATE SCHEMA IF NOT EXISTS finflow;"))
                await conn.execute(text("SET search_path TO finflow, public;"))
            await conn.run_sync(Base.metadata.create_all)

    # Seed default demo user and demo data ONLY in non-production when explicitly enabled
    if settings.ENVIRONMENT != "production" and settings.SEED_DEMO_DATA:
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


is_prod = settings.ENVIRONMENT == "production"

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="سیستم مدیریت مالی و حسابداری شخصی دوطرفه FinFlow (مخصوص ایران)",
    version="2.3.0",
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
    lifespan=lifespan
)

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Requested-With"],
    expose_headers=["X-Total-Count"],
)


@app.middleware("http")
async def add_api_no_store_header(request: Request, call_next):
    response = await call_next(request)
    if request.url.path == settings.API_V1_STR or request.url.path.startswith(f"{settings.API_V1_STR}/"):
        response.headers["Cache-Control"] = "no-store"
    return response

app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["system"])
async def health_check():
    return {"status": "healthy", "version": app.version}


@app.get("/readyz", tags=["system"])
async def readiness_check(db: AsyncSession = Depends(get_db)):
    try:
        async with asyncio.timeout(2):
            await db.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception:
        return JSONResponse(status_code=503, content={"status": "not_ready"})


@app.get("/", tags=["system"])
async def root():
    return {
        "message": "به سرویس مدیریت مالی FinFlow خوش آمدید.",
        "docs_url": None if is_prod else "/docs",
        "api_v1": settings.API_V1_STR
    }
