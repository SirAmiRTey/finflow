import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Boolean, DateTime, Uuid, BigInteger, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.core.database import Base


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    account_type: Mapped[str] = mapped_column(String(30), nullable=False)  # ASSET, LIABILITY, EQUITY, INCOME, EXPENSE
    subtype: Mapped[str | None] = mapped_column(String(30), nullable=True)  # BANK, CASH, SAVINGS, INVESTMENT, LOAN_RECEIVABLE, LOAN_PAYABLE
    bank_name: Mapped[str | None] = mapped_column(String(50), nullable=True)  # MELLAT, MELLI, PASARGAD, TEJARAT, SAMAN, RESALAT, BLU
    card_number_masked: Mapped[str | None] = mapped_column(String(30), nullable=True)  # e.g. "610433******1234"
    card_last_4: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)
    account_number: Mapped[str | None] = mapped_column(String(50), nullable=True)
    balance_cached: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)  # Stored in IRR (Rials)
    currency: Mapped[str] = mapped_column(String(10), default="IRR", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    color: Mapped[str | None] = mapped_column(String(20), nullable=True)
    icon: Mapped[str | None] = mapped_column(String(50), nullable=True)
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
    user = relationship("User", back_populates="accounts")
    ledger_entries = relationship("LedgerEntry", back_populates="account")
    debts = relationship("DebtLoan", back_populates="account")

    __table_args__ = (
        Index("idx_accounts_user_active", "user_id", "is_active"),
    )
