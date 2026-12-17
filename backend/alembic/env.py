import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from backend.app.core.config import settings
from backend.app.models import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _resolve_database_url() -> str:
    """Return explicit sqlalchemy.url override or fall back to settings.DATABASE_URL."""
    configured = (config.get_main_option("sqlalchemy.url") or "").strip()
    url = configured or settings.DATABASE_URL
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://"):]
    return url


def _make_include_object(is_pg: bool, finflow_tables: set[str] | None = None):
    """Exclude Alembic version table and unshadowed public.* v1 tables on PostgreSQL."""

    def _include_object(obj, name, type_, reflected, compare_to):
        if type_ == "table" and name == "alembic_version":
            return False
        if is_pg and reflected and type_ == "table" and finflow_tables is not None:
            if name not in finflow_tables:
                return False
        return True

    return _include_object


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = _resolve_database_url()
    is_pg = "postgresql" in url

    context_kwargs = {
        "url": url,
        "target_metadata": target_metadata,
        "literal_binds": True,
        "dialect_opts": {"paramstyle": "named"},
        "compare_type": True,
        "include_object": _make_include_object(is_pg=False),
    }
    if is_pg:
        context_kwargs["version_table_schema"] = "finflow"

    context.configure(**context_kwargs)

    with context.begin_transaction():
        if is_pg:
            context.execute("CREATE SCHEMA IF NOT EXISTS finflow")
            context.execute("SET search_path TO finflow, public")
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Configure Alembic context and execute migrations against an open sync connection."""
    is_pg = connection.dialect.name == "postgresql"
    finflow_tables: set[str] | None = None
    if is_pg:
        connection.execute(text("CREATE SCHEMA IF NOT EXISTS finflow"))
        connection.execute(text("SET search_path TO finflow, public"))
        finflow_tables = {
            row[0]
            for row in connection.execute(
                text("SELECT tablename FROM pg_tables WHERE schemaname = 'finflow'")
            )
        }

    context_kwargs = {
        "connection": connection,
        "target_metadata": target_metadata,
        "compare_type": True,
        "include_object": _make_include_object(is_pg=is_pg, finflow_tables=finflow_tables),
    }
    if is_pg:
        context_kwargs["version_table_schema"] = "finflow"

    context.configure(**context_kwargs)

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Create async engine and run migrations inside a single committed transaction."""
    url = _resolve_database_url()
    section = config.get_section(config.config_ini_section, {})
    section["sqlalchemy.url"] = url

    connect_args = {}
    if "sqlite" in url:
        connect_args = {"check_same_thread": False}
    elif "postgresql" in url:
        connect_args = {"server_settings": {"search_path": "finflow,public"}}

    connectable = async_engine_from_config(
        section,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )

    try:
        async with connectable.connect() as connection:
            await connection.run_sync(do_run_migrations)
            await connection.commit()
    finally:
        await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
