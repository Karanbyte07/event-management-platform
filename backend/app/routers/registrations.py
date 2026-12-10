from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.organization import Organization
from app.schemas.event import AwareDatetime
from app.schemas.registration import (
    EventRegistrationStatusResponse,
    EventRegistrationStatusUpdateRequest,
    ParticipantDetailResponse,
    ParticipantListResponse,
)
from app.schemas.ticket import EventRegistrationSettingsUpdate
from app.services.registration_service import (
    export_event_registrations_csv,
    get_event_registration_detail,
    list_event_registrations,
)
from app.services.ticket_service import update_event_registration_settings

router = APIRouter(
    prefix="/api/events/{event_id}",
    tags=["Participant Management"],
)


@router.get(
    "/registrations",
    response_model=ParticipantListResponse,
    status_code=status.HTTP_200_OK,
)
def list_event_registrations_endpoint(
    event_id: int,
    search: str | None = Query(default=None, max_length=255),
    ticket_category_id: int | None = Query(default=None, gt=0),
    registered_from: AwareDatetime | None = Query(default=None),
    registered_to: AwareDatetime | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> ParticipantListResponse:
    """List paginated participant registrations with search and filtering."""
    return list_event_registrations(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        search=search,
        ticket_category_id=ticket_category_id,
        registered_from=registered_from,
        registered_to=registered_to,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/registrations/export",
    status_code=status.HTTP_200_OK,
)
def export_event_registrations_endpoint(
    event_id: int,
    search: str | None = Query(default=None, max_length=255),
    ticket_category_id: int | None = Query(default=None, gt=0),
    registered_from: AwareDatetime | None = Query(default=None),
    registered_to: AwareDatetime | None = Query(default=None),
    limit: int = Query(default=5000, ge=1, le=10000),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Export matching participant registrations and custom answers as CSV."""
    csv_content, filename = export_event_registrations_csv(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        search=search,
        ticket_category_id=ticket_category_id,
        registered_from=registered_from,
        registered_to=registered_to,
        limit=limit,
    )
    return StreamingResponse(
        iter([csv_content]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


@router.get(
    "/registrations/{registration_id}",
    response_model=ParticipantDetailResponse,
    status_code=status.HTTP_200_OK,
)
def get_event_registration_detail_endpoint(
    event_id: int,
    registration_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> ParticipantDetailResponse:
    """Retrieve complete participant details and custom form answers."""
    return get_event_registration_detail(
        db=db,
        event_id=event_id,
        registration_id=registration_id,
        organization_id=current_organization.id,
    )


@router.patch(
    "/registration-status",
    response_model=EventRegistrationStatusResponse,
    status_code=status.HTTP_200_OK,
)
def update_event_registration_status_endpoint(
    event_id: int,
    payload: EventRegistrationStatusUpdateRequest,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> EventRegistrationStatusResponse:
    """Open or close manual registration acceptance for an organization-owned event."""
    event = update_event_registration_settings(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=EventRegistrationSettingsUpdate(
            registration_open=payload.registration_open
        ),
    )
    return EventRegistrationStatusResponse(
        event_id=event.id,
        status=event.status,  # type: ignore[arg-type]
        registration_open=event.registration_open,
    )
