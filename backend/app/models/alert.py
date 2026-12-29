import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Uuid, ForeignKey, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.core.database import Base


class AlertState(Base):
    __tablename__ = "alert_states"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    alert_key: Mapped[str] = mapped_column(String(120), nullable=False)
    state: Mapped[str] = mapped_column(String(16), nullable=False)  # READ, DISMISSED
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Relationships
    user = relationship("User", back_populates="alert_states")

    __table_args__ = (
        UniqueConstraint("user_id", "alert_key", name="uq_alert_state_user_key"),
        CheckConstraint("state IN ('READ', 'DISMISSED')", name="chk_alert_state_value"),
    )
