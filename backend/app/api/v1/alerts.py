from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.api.v1.deps import get_current_user
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.schemas.alert import (
    AlertStateResponse,
    AlertStateUpdateRequest,
    AlertsResponse,
    MarkAllReadResponse,
)
from backend.app.services.alert_service import AlertService

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("/", response_model=AlertsResponse, status_code=status.HTTP_200_OK)
async def get_alerts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await AlertService.get_alerts(session=db, user_id=current_user.id)


@router.post("/state", response_model=AlertStateResponse, status_code=status.HTTP_200_OK)
async def update_alert_state(
    payload: AlertStateUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    row = await AlertService.set_alert_state(
        session=db,
        user_id=current_user.id,
        alert_key=payload.alert_key,
        state=payload.state,
    )
    await db.commit()
    return AlertStateResponse.model_validate(row)


@router.post("/mark-all-read", response_model=MarkAllReadResponse, status_code=status.HTTP_200_OK)
async def mark_all_alerts_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await AlertService.mark_all_read(session=db, user_id=current_user.id)
    await db.commit()
    return MarkAllReadResponse(**result)
