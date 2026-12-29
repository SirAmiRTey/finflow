"""Enforce RESTRICT on debt_settlements.transaction_id and add missing FK indexes

Revision ID: 0003_fk_and_index_hygiene
Revises: 0002_add_alert_states
Create Date: 2026-12-29 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0003_fk_and_index_hygiene"
down_revision: Union[str, Sequence[str], None] = "0002_add_alert_states"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_FK_NAME = "fk_debt_settlements_transaction_id_transactions"


def _find_transaction_fk_name(bind: sa.Connection, schema: str | None) -> str | None:
    inspector = sa.inspect(bind)
    for fk in inspector.get_foreign_keys("debt_settlements", schema=schema):
        if fk.get("constrained_columns") == ["transaction_id"]:
            return fk.get("name")
    return None


def _replace_debt_settlement_tx_fk(ondelete: str) -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"
    schema = "finflow" if is_pg else None

    if is_pg:
        existing_fk = _find_transaction_fk_name(bind, schema=schema)
        if existing_fk:
            op.drop_constraint(existing_fk, "debt_settlements", type_="foreignkey", schema=schema)
        op.create_foreign_key(
            _FK_NAME,
            "debt_settlements",
            "transactions",
            ["transaction_id"],
            ["id"],
            source_schema=schema,
            referent_schema=schema,
            ondelete=ondelete,
        )
    else:
        existing_fk = _find_transaction_fk_name(bind, schema=None)
        if existing_fk:
            with op.batch_alter_table("debt_settlements", recreate="always") as batch_op:
                batch_op.drop_constraint(existing_fk, type_="foreignkey")
                batch_op.create_foreign_key(
                    _FK_NAME,
                    "transactions",
                    ["transaction_id"],
                    ["id"],
                    ondelete=ondelete,
                )
        else:
            # SQLite tables created without explicit FK names require explicit metadata
            # reconstruction so the old unnamed CASCADE FK is dropped rather than duplicated.
            old_meta = sa.MetaData()
            old_table = sa.Table("debt_settlements", old_meta, autoload_with=bind)
            columns = [c.copy() for c in old_table.columns]
            constraints = []
            for c in old_table.constraints:
                if isinstance(c, sa.ForeignKeyConstraint):
                    col_names = [col.name for col in c.columns]
                    if col_names == ["transaction_id"]:
                        continue
                    ref_col = next(iter(c.elements)).target_fullname
                    constraints.append(
                        sa.ForeignKeyConstraint(
                            col_names,
                            [ref_col],
                            name=c.name,
                            ondelete=c.ondelete,
                        )
                    )
                elif isinstance(c, sa.PrimaryKeyConstraint):
                    constraints.append(
                        sa.PrimaryKeyConstraint(*[col.name for col in c.columns], name=c.name)
                    )
                elif isinstance(c, sa.CheckConstraint):
                    constraints.append(sa.CheckConstraint(str(c.sqltext), name=c.name))

            constraints.append(
                sa.ForeignKeyConstraint(
                    ["transaction_id"],
                    ["transactions.id"],
                    name=_FK_NAME,
                    ondelete=ondelete,
                )
            )
            indexes = [
                (idx.name, [col.name for col in idx.columns], idx.unique)
                for idx in old_table.indexes
            ]

            new_meta = sa.MetaData()
            sa.Table("transactions", new_meta, sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True))
            sa.Table("debts_loans", new_meta, sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True))
            new_table = sa.Table("_alembic_tmp_debt_settlements", new_meta, *columns, *constraints)

            new_table.create(bind)
            col_list = ", ".join(f'"{c.name}"' for c in old_table.columns)
            bind.execute(
                sa.text(
                    f'INSERT INTO "_alembic_tmp_debt_settlements" ({col_list}) '
                    f'SELECT {col_list} FROM "debt_settlements"'
                )
            )
            op.drop_table("debt_settlements")
            op.rename_table("_alembic_tmp_debt_settlements", "debt_settlements")
            for idx_name, idx_cols, idx_unique in indexes:
                op.create_index(
                    idx_name,
                    "debt_settlements",
                    idx_cols,
                    unique=idx_unique,
                )


def upgrade() -> None:
    """Switch debt_settlements.transaction_id FK to RESTRICT and add missing FK indexes."""
    bind = op.get_bind()
    schema = "finflow" if bind.dialect.name == "postgresql" else None

    _replace_debt_settlement_tx_fk(ondelete="RESTRICT")

    op.create_index(
        "ix_debt_settlements_transaction_id",
        "debt_settlements",
        ["transaction_id"],
        unique=False,
        schema=schema,
    )
    op.create_index(
        "ix_transactions_category_id",
        "transactions",
        ["category_id"],
        unique=False,
        schema=schema,
    )
    op.create_index(
        "ix_debts_loans_account_id",
        "debts_loans",
        ["account_id"],
        unique=False,
        schema=schema,
    )


def downgrade() -> None:
    """Drop added FK indexes and restore CASCADE on debt_settlements.transaction_id FK."""
    bind = op.get_bind()
    schema = "finflow" if bind.dialect.name == "postgresql" else None

    op.drop_index("ix_debts_loans_account_id", table_name="debts_loans", schema=schema)
    op.drop_index("ix_transactions_category_id", table_name="transactions", schema=schema)
    op.drop_index("ix_debt_settlements_transaction_id", table_name="debt_settlements", schema=schema)

    _replace_debt_settlement_tx_fk(ondelete="CASCADE")
