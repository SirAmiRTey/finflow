import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.account import Account


class Debt(Base, TimestampMixin):
    """
    Debt/Credit entity tracking money lent to others ('lent' / They owe me / Receivable)
    or money borrowed from others ('borrowed' / I owe them / Payable).
    Amounts are stored in k-Toman (NUMERIC(14, 2)).
    """
    __tablename__ = "debts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    account_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("accounts.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    transaction_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("transactions.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    person_name: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
        index=True
    )
    type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        index=True  # 'lent' (Receivable - They owe me) or 'borrowed' (Payable - I owe them)
    )
    amount: Mapped[Decimal] = mapped_column(
        Numeric(precision=14, scale=2),
        nullable=False
    )
    remaining_amount: Mapped[Decimal] = mapped_column(
        Numeric(precision=14, scale=2),
        nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        nullable=False,
        index=True  # 'pending', 'partially_paid', 'settled'
    )
    description: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True
    )
    contact_info: Mapped[Optional[str]] = mapped_column(
        String(120),
        nullable=True
    )

    issue_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=func.now()
    )
    j_issue_date: Mapped[str] = mapped_column(
        String(20),
        nullable=False
    )

    due_date: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        index=True
    )
    j_due_date: Mapped[Optional[str]] = mapped_column(
        String(20),
        nullable=True
    )

    # Relationships
    user: Mapped["User"] = relationship(
        "User",
        back_populates="debts"
    )
    account: Mapped[Optional["Account"]] = relationship(
        "Account"
    )
    payments: Mapped[List["DebtPayment"]] = relationship(
        "DebtPayment",
        back_populates="debt",
        cascade="all, delete-orphan",
        order_by="desc(DebtPayment.payment_date)"
    )

    def __repr__(self) -> str:
        return (
            f"<Debt id={self.id} person='{self.person_name}' type='{self.type}' "
            f"amount={self.amount} remaining={self.remaining_amount} status='{self.status}'>"
        )


class DebtPayment(Base):
    """
    Partial or full settlement payment record for a debt entry.
    """
    __tablename__ = "debt_payments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    debt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("debts.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    account_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("accounts.id", ondelete="SET NULL"),
        nullable=True
    )
    transaction_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("transactions.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    amount: Mapped[Decimal] = mapped_column(
        Numeric(precision=14, scale=2),
        nullable=False
    )
    type: Mapped[str] = mapped_column(
        String(20),
        default="repayment",
        nullable=False
    )  # 'repayment' (decreases balance) or 'loan_increase' (increases principal & balance)
    payment_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=func.now()
    )
    j_payment_date: Mapped[str] = mapped_column(
        String(20),
        nullable=False
    )
    notes: Mapped[Optional[str]] = mapped_column(
        Text,
        nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # Relationships
    debt: Mapped["Debt"] = relationship(
        "Debt",
        back_populates="payments"
    )
    account: Mapped[Optional["Account"]] = relationship(
        "Account"
    )

    def __repr__(self) -> str:
        return f"<DebtPayment id={self.id} debt_id={self.debt_id} amount={self.amount} date={self.j_payment_date}>"
