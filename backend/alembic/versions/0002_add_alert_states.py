"""Add alert_states table for in-app Alert Center

Revision ID: 0002_add_alert_states
Revises: 0001_initial_v2_schema
Create Date: 2026-12-29 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0002_add_alert_states"
down_revision: Union[str, Sequence[str], None] = "0001_initial_v2_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create alert_states table, constraints, and index."""
    op.create_table(
        "alert_states",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("alert_key", sa.String(length=120), nullable=False),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("state IN ('READ', 'DISMISSED')", name="chk_alert_state_value"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "alert_key", name="uq_alert_state_user_key"),
    )
    op.create_index("ix_alert_states_user_id", "alert_states", ["user_id"], unique=False)


def downgrade() -> None:
    """Drop alert_states index and table."""
    op.drop_index("ix_alert_states_user_id", table_name="alert_states")
    op.drop_table("alert_states")
