import re
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


AlertSeverity = Literal["CRITICAL", "WARNING", "INFO"]
AlertType = Literal[
    "BUDGET_WARNING",
    "BUDGET_EXCEEDED",
    "DEBT_DUE_SOON",
    "DEBT_OVERDUE",
    "OUTLIER",
]
AlertReadState = Literal["UNREAD", "READ", "DISMISSED"]
AlertPersistedState = Literal["READ", "DISMISSED"]
AlertTargetTab = Literal["budgets", "debts", "analytics"]

_UUID_RE = r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
ALERT_KEY_PATTERN = (
    r"^(?:"
    rf"budget:{_UUID_RE}:\d{{4}}-(?:0[1-9]|1[0-2]):(?:warning|exceeded)"
    rf"|debt:{_UUID_RE}:\d{{4}}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]):(?:due_soon|overdue)"
    rf"|outlier:{_UUID_RE}"
    r")$"
)
ALERT_KEY_RE = re.compile(ALERT_KEY_PATTERN)


class AlertItem(BaseModel):
    alert_key: str
    type: AlertType
    severity: AlertSeverity
    state: AlertReadState
    target_tab: AlertTargetTab
    entity_id: str
    title: str
    message: str
    amount_irr: Optional[int] = None
    amount_ktoman: Optional[float] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class AlertsResponse(BaseModel):
    unread_count: int
    total_count: int
    alerts: List[AlertItem]


class AlertStateUpdateRequest(BaseModel):
    alert_key: str = Field(..., min_length=1, max_length=120, pattern=ALERT_KEY_PATTERN)
    state: AlertPersistedState


class AlertStateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    alert_key: str
    state: AlertPersistedState
    updated_at: datetime


class MarkAllReadResponse(BaseModel):
    marked_count: int
    unread_count: int
