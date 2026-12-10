from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.organization import Organization
from app.schemas.event_analytics import EventAnalyticsResponse
from app.services.event_analytics_service import get_event_analytics

router = APIRouter(
    prefix="/api/events/{event_id}/analytics",
    tags=["Event Analytics"],
)


@router.get(
    "",
    response_model=EventAnalyticsResponse,
    status_code=status.HTTP_200_OK,
)
def get_event_analytics_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> EventAnalyticsResponse:
    """Return event and ticket category analytics for the owning organization."""
    return get_event_analytics(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )
