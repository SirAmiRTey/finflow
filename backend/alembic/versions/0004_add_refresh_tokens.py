"""Add refresh_tokens table for revocable rotating cookie sessions

Revision ID: 0004_add_refresh_tokens
Revises: 0003_fk_and_index_hygiene
Create Date: 2026-12-30 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0004_add_refresh_tokens"
down_revision: Union[str, Sequence[str], None] = "0003_fk_and_index_hygiene"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create refresh_tokens table and indexes."""
    bind = op.get_bind()
    schema = "finflow" if bind.dialect.name == "postgresql" else None
    users_ref = f"{schema}.users.id" if schema else "users.id"
    self_ref = f"{schema}.refresh_tokens.id" if schema else "refresh_tokens.id"

    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("family_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replaced_by_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("user_agent", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], [users_ref], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["replaced_by_id"], [self_ref], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        schema=schema,
    )
    op.create_index(
        "ix_refresh_tokens_user_id",
        "refresh_tokens",
        ["user_id"],
        unique=False,
        schema=schema,
    )
    op.create_index(
        "ix_refresh_tokens_family_id",
        "refresh_tokens",
        ["family_id"],
        unique=False,
        schema=schema,
    )
    op.create_index(
        "ix_refresh_tokens_token_hash",
        "refresh_tokens",
        ["token_hash"],
        unique=True,
        schema=schema,
    )


def downgrade() -> None:
    """Drop refresh_tokens indexes and table."""
    bind = op.get_bind()
    schema = "finflow" if bind.dialect.name == "postgresql" else None

    op.drop_index("ix_refresh_tokens_token_hash", table_name="refresh_tokens", schema=schema)
    op.drop_index("ix_refresh_tokens_family_id", table_name="refresh_tokens", schema=schema)
    op.drop_index("ix_refresh_tokens_user_id", table_name="refresh_tokens", schema=schema)
    op.drop_table("refresh_tokens", schema=schema)
