"""Add idempotency_keys table and partial unique index for transaction reference_number

Revision ID: 0005_add_idempotency_and_sms_unique
Revises: 0004_add_refresh_tokens
Create Date: 2026-12-30 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0005_add_idempotency_and_sms_unique"
down_revision: Union[str, Sequence[str], None] = "0004_add_refresh_tokens"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create idempotency_keys table, normalize blank refs, and add partial unique index."""
    bind = op.get_bind()
    schema = "finflow" if bind.dialect.name == "postgresql" else None
    users_ref = f"{schema}.users.id" if schema else "users.id"
    tx_table = f"{schema}.transactions" if schema else "transactions"

    op.create_table(
        "idempotency_keys",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("endpoint", sa.String(length=120), nullable=False),
        sa.Column("key", sa.String(length=128), nullable=False),
        sa.Column("request_hash", sa.String(length=64), nullable=False),
        sa.Column("status_code", sa.Integer(), nullable=True),
        sa.Column("response_body", sa.JSON(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], [users_ref], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "user_id",
            "endpoint",
            "key",
            name="uq_idempotency_keys_user_endpoint_key",
        ),
        schema=schema,
    )
    op.create_index(
        "ix_idempotency_keys_expires_at",
        "idempotency_keys",
        ["expires_at"],
        unique=False,
        schema=schema,
    )

    op.execute(
        sa.text(
            f"UPDATE {tx_table} SET reference_number = NULL "
            "WHERE reference_number IS NOT NULL AND TRIM(reference_number) = ''"
        )
    )

    predicate = sa.text("reference_number IS NOT NULL AND reference_number <> ''")
    op.create_index(
        "uq_transactions_user_source_ref",
        "transactions",
        ["user_id", "source", "reference_number"],
        unique=True,
        schema=schema,
        postgresql_where=predicate,
        sqlite_where=predicate,
    )


def downgrade() -> None:
    """Drop partial unique index, expires_at index, and idempotency_keys table."""
    bind = op.get_bind()
    schema = "finflow" if bind.dialect.name == "postgresql" else None

    op.drop_index(
        "uq_transactions_user_source_ref",
        table_name="transactions",
        schema=schema,
    )
    op.drop_index(
        "ix_idempotency_keys_expires_at",
        table_name="idempotency_keys",
        schema=schema,
    )
    op.drop_table("idempotency_keys", schema=schema)
