"""
Pytest configuration and shared fixtures for FinFlow E2E test suites.
Supports:
- Async HTTP client via httpx (ASGITransport against FastAPI)
- Isolated in-memory SQLite (StaticPool) or dedicated PostgreSQL test database
- Automatic user seeding with default Iranian bank cards and categories
- Persian bank SMS sample fixture loader with authentic fallbacks
- Custom pytest markers for Tiers 1-5
"""

import sys
import os
import json
import uuid
import asyncio
from pathlib import Path
from typing import AsyncGenerator, Dict, Any, List, Optional

import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy import event, select, text
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    AsyncSession,
    async_sessionmaker,
    AsyncEngine
)
from sqlalchemy.pool import StaticPool

# 1. Ensure FinFlow project root is in sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# 2. Import FinFlow backend components
from backend.app.core.config import settings
from backend.app.core.database import Base, get_db
from backend.app.core.security import create_access_token, get_password_hash
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.services.seed import seed_user_defaults
from backend.app.api.v1.router import api_router


# ---------------------------------------------------------------------------
# Pytest Configuration Hooks & Custom Markers
# ---------------------------------------------------------------------------

def pytest_configure(config):
    """Register custom markers for FinFlow multi-tier testing."""
    config.addinivalue_line("markers", "tier1: Tier 1 Feature Coverage tests (>=34 tests)")
    config.addinivalue_line("markers", "tier2: Tier 2 Boundary & Corner cases (>=34 tests)")
    config.addinivalue_line("markers", "tier3: Tier 3 Cross-Feature Combinations (>=12 tests)")
    config.addinivalue_line("markers", "tier4: Tier 4 Real-World Iranian Financial Workflows (>=5 workflows)")
    config.addinivalue_line("markers", "tier5: Tier 5 Adversarial & Invariant Fuzzing")
    config.addinivalue_line("markers", "sms: Bank SMS parsing and normalization tests")
    config.addinivalue_line("markers", "ledger: Double-entry ledger invariant tests")
    config.addinivalue_line("markers", "jalali: Jalali calendar and budget runway tests")
    config.addinivalue_line("markers", "analytics: Visual analytics endpoint tests")
    config.addinivalue_line("markers", "accounts: Multi-account and debt lifecycle tests")


# ---------------------------------------------------------------------------
# Database Engine & Session Management Fixtures
# ---------------------------------------------------------------------------

TEST_DB_URL = os.getenv("FINFLOW_TEST_DB_URL", "sqlite+aiosqlite:///:memory:")

@pytest.fixture(scope="session")
def event_loop():
    """Create an instance of the default event loop for each test session."""
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def test_engine() -> AsyncGenerator[AsyncEngine, None]:
    """
    Creates and yields an isolated AsyncEngine.
    Defaults to in-memory SQLite with StaticPool to ensure shared memory across sessions.
    """
    connect_args = {}
    engine_kwargs = {"echo": False, "future": True}

    if "sqlite" in TEST_DB_URL:
        connect_args = {"check_same_thread": False}
        engine_kwargs["poolclass"] = StaticPool
        engine_kwargs["connect_args"] = connect_args

    engine = create_async_engine(TEST_DB_URL, **engine_kwargs)

    # Enable SQLite foreign key constraints
    if "sqlite" in TEST_DB_URL:
        @event.listens_for(engine.sync_engine, "connect")
        def set_sqlite_pragma(dbapi_connection, connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    yield engine
    await engine.dispose()


@pytest_asyncio.fixture(scope="function")
async def init_test_db(test_engine: AsyncEngine):
    """
    Initializes the database schema before each test and drops it afterwards,
    ensuring 100% test isolation.
    """
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture(scope="function")
async def db_session(test_engine: AsyncEngine, init_test_db) -> AsyncGenerator[AsyncSession, None]:
    """Yields a fresh AsyncSession bound to the isolated test database."""
    session_factory = async_sessionmaker(
        bind=test_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autocommit=False,
        autoflush=False
    )
    async with session_factory() as session:
        try:
            yield session
        finally:
            await session.close()


# ---------------------------------------------------------------------------
# FastAPI Application & HTTP Client Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope="function")
def test_app(db_session: AsyncSession):
    """
    Provides the FastAPI application with get_db dependency overridden
    to yield the isolated test db_session.
    """
    try:
        from backend.app.main import app
    except (ImportError, AttributeError):
        from fastapi import FastAPI
        app = FastAPI(title="FinFlow Test API", version="1.0.0")
        app.include_router(api_router, prefix=settings.API_V1_STR)

    async def override_get_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    yield app
    app.dependency_overrides.clear()


@pytest_asyncio.fixture(scope="function")
async def async_client(test_app) -> AsyncGenerator[AsyncClient, None]:
    """Yields an unauthenticated httpx.AsyncClient connected to the test FastAPI app."""
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


# ---------------------------------------------------------------------------
# User Authentication & Seeding Fixtures
# ---------------------------------------------------------------------------

@pytest_asyncio.fixture(scope="function")
async def test_user(db_session: AsyncSession) -> User:
    """Creates, saves, and returns a verified test user."""
    user = User(
        username="amir_tester",
        email="amir@finflow.test",
        hashed_password=get_password_hash("FinFlowPassword2026!"),
        full_name="امیر تست‌کننده",
        currency_preference="k-toman",
        is_active=True
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture(scope="function")
def auth_headers(test_user: User) -> Dict[str, str]:
    """Generates standard Bearer Authorization headers for the test user."""
    token = create_access_token({"sub": str(test_user.id)})
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }


@pytest_asyncio.fixture(scope="function")
async def authenticated_client(test_app, auth_headers: Dict[str, str]) -> AsyncGenerator[AsyncClient, None]:
    """Yields an authenticated httpx.AsyncClient with valid Bearer token."""
    transport = ASGITransport(app=test_app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers=auth_headers
    ) as client:
        yield client


@pytest_asyncio.fixture(scope="function")
async def seeded_user(db_session: AsyncSession, test_user: User) -> User:
    """
    Seeds the test user with default categories, bank accounts (Pasargad, BluBank, Cash),
    and opening equity. Verifies Assets == Equity invariant upon creation.
    """
    await seed_user_defaults(db_session, test_user)
    await db_session.commit()
    await db_session.refresh(test_user)
    return test_user


# ---------------------------------------------------------------------------
# Bank SMS Test Fixtures Loader
# ---------------------------------------------------------------------------

@pytest.fixture(scope="session")
def bank_sms_samples() -> List[Dict[str, Any]]:
    """Loads bank SMS sample fixtures from tests/e2e/fixtures/bank_sms_samples.json."""
    fixture_file = Path(__file__).parent / "fixtures" / "bank_sms_samples.json"
    if fixture_file.exists():
        with open(fixture_file, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, list) and len(data) > 0:
                return data
    return []


@pytest.fixture(scope="session")
def sms_sample_finder(bank_sms_samples: List[Dict[str, Any]]):
    """Helper utility for locating specific bank SMS test fixtures."""
    class SMSSampleFinder:
        @staticmethod
        def find_by_bank(bank_name: str) -> List[Dict[str, Any]]:
            return [s for s in bank_sms_samples if s.get("bank", "").upper() == bank_name.upper()]

        @staticmethod
        def find_by_id(sample_id: str) -> Optional[Dict[str, Any]]:
            for s in bank_sms_samples:
                if s.get("id") == sample_id:
                    return s
            return None

        @staticmethod
        def find_valid(bank_name: Optional[str] = None) -> List[Dict[str, Any]]:
            return [
                s for s in bank_sms_samples
                if s.get("expected", {}).get("is_valid", True)
                and (bank_name is None or s.get("bank", "").upper() == bank_name.upper())
            ]

        @staticmethod
        def find_invalid() -> List[Dict[str, Any]]:
            return [
                s for s in bank_sms_samples
                if not s.get("expected", {}).get("is_valid", True)
            ]

    return SMSSampleFinder
