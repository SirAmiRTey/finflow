import uuid
from datetime import datetime, date, time, timezone
from sqlalchemy import String, DateTime, Date, Time, SmallInteger, Text, Uuid, ForeignKey, Index, text
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates
from backend.app.core.database import Base


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    transaction_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    jalali_date: Mapped[str] = mapped_column(String(10), nullable=False)  # e.g. "1403/08/25"
    jalali_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    jalali_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    jalali_day: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    reference_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="MANUAL", nullable=False)  # MANUAL, SMS_PARSER, QUICK_ENTRY
    raw_sms: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="POSTED", nullable=False)  # POSTED, VOIDED
    category_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True, index=True)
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
    user = relationship("User", back_populates="transactions")
    category = relationship("Category", back_populates="transactions")
    ledger_entries = relationship("LedgerEntry", back_populates="transaction", cascade="all, delete-orphan")
    settlements = relationship("DebtSettlement", back_populates="transaction")

    @validates("reference_number")
    def _normalize_reference_number(self, _key: str, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    __table_args__ = (
        Index("idx_transactions_user_date", "user_id", "transaction_date"),
        Index("idx_transactions_jalali", "user_id", "jalali_year", "jalali_month"),
        Index(
            "uq_transactions_user_source_ref",
            "user_id",
            "source",
            "reference_number",
            unique=True,
            postgresql_where=text("reference_number IS NOT NULL AND reference_number <> ''"),
            sqlite_where=text("reference_number IS NOT NULL AND reference_number <> ''"),
        ),
    )
