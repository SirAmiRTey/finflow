import uuid
from datetime import datetime, date, timezone
from sqlalchemy import String, DateTime, Date, BigInteger, Uuid, ForeignKey, Index, CheckConstraint, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.core.database import Base


class DebtLoan(Base):
    __tablename__ = "debts_loans"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    contact_name: Mapped[str] = mapped_column(String(100), nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    type: Mapped[str] = mapped_column(String(20), nullable=False)  # RECEIVABLE (Talab), PAYABLE (Qarz)
    total_amount: Mapped[int] = mapped_column(BigInteger, nullable=False)  # in IRR
    remaining_amount: Mapped[int] = mapped_column(BigInteger, nullable=False)  # in IRR
    account_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False, index=True)
    origin_type: Mapped[str] = mapped_column(String(30), default="CASH_OUTFLOW", nullable=False)  # CASH_OUTFLOW, SERVICE_INCOME
    income_category_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    jalali_due_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)  # ACTIVE, SETTLED, OVERDUE
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Relationships
    user = relationship("User", back_populates="debts")
    account = relationship("Account", back_populates="debts")
    settlements = relationship("DebtSettlement", back_populates="debt", cascade="all, delete-orphan")
    income_category = relationship("Category")

    __table_args__ = (
        CheckConstraint("total_amount > 0", name="chk_debt_total_positive"),
        CheckConstraint("remaining_amount >= 0", name="chk_debt_remaining_non_negative"),
        Index("idx_debts_user_status", "user_id", "status"),
    )


class DebtSettlement(Base):
    __tablename__ = "debt_settlements"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    debt_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("debts_loans.id", ondelete="CASCADE"), nullable=False, index=True)
    transaction_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("transactions.id", ondelete="RESTRICT"), nullable=False, index=True)
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    settlement_date: Mapped[date] = mapped_column(Date, nullable=False)
    jalali_settlement_date: Mapped[str] = mapped_column(String(10), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    # Relationships
    debt = relationship("DebtLoan", back_populates="settlements")
    transaction = relationship("Transaction", back_populates="settlements")

    __table_args__ = (
        CheckConstraint("amount > 0", name="chk_settlement_amount_positive"),
    )
