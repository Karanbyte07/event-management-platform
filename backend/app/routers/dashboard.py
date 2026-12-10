from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.organization import Organization
from app.schemas.dashboard import DashboardSummaryResponse
from app.services.dashboard_service import get_dashboard_summary

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def read_dashboard_summary(
    upcoming_limit: int = Query(default=5, ge=1, le=50),
    past_limit: int = Query(default=5, ge=1, le=50),
    registrations_limit: int = Query(default=5, ge=1, le=50),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    """Return dashboard statistics, upcoming/past events, and recent registrations."""
    return get_dashboard_summary(
        db=db,
        organization_id=current_organization.id,
        upcoming_limit=upcoming_limit,
        past_limit=past_limit,
        registrations_limit=registrations_limit,
    )
