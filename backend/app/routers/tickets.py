from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.organization import Organization
from app.schemas.ticket import (
    EventCapacityResponse,
    TicketCategoryCreate,
    TicketCategoryDeleteResponse,
    TicketCategoryListResponse,
    TicketCategoryResponse,
    TicketCategoryStatusUpdate,
    TicketCategoryUpdate,
)
from app.services.ticket_service import (
    create_ticket_category,
    delete_ticket_category,
    get_event_ticket_availability,
    get_ticket_category,
    list_ticket_categories,
    update_ticket_category,
    update_ticket_category_status,
)

router = APIRouter(
    prefix="/api/events/{event_id}/tickets",
    tags=["Tickets & Capacity"],
)


@router.post(
    "",
    response_model=TicketCategoryResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_ticket_category_endpoint(
    event_id: int,
    payload: TicketCategoryCreate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> TicketCategoryResponse:
    """Create a free ticket category for an organization-owned event."""
    return create_ticket_category(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.get(
    "",
    response_model=TicketCategoryListResponse,
    status_code=status.HTTP_200_OK,
)
def list_ticket_categories_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> TicketCategoryListResponse:
    """List all ticket categories with dynamically computed availability."""
    return list_ticket_categories(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.get(
    "/availability",
    response_model=EventCapacityResponse,
    status_code=status.HTTP_200_OK,
)
def get_event_ticket_availability_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> EventCapacityResponse:
    """Return event capacity and per-category availability for the owning organization."""
    return get_event_ticket_availability(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.get(
    "/{ticket_id}",
    response_model=TicketCategoryResponse,
    status_code=status.HTTP_200_OK,
)
def get_ticket_category_endpoint(
    event_id: int,
    ticket_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> TicketCategoryResponse:
    """Retrieve a single ticket category owned by the authenticated organization."""
    return get_ticket_category(
        db=db,
        event_id=event_id,
        ticket_id=ticket_id,
        organization_id=current_organization.id,
    )


@router.patch(
    "/{ticket_id}",
    response_model=TicketCategoryResponse,
    status_code=status.HTTP_200_OK,
)
def update_ticket_category_endpoint(
    event_id: int,
    ticket_id: int,
    payload: TicketCategoryUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> TicketCategoryResponse:
    """Partially update a ticket category while preserving existing registrations."""
    return update_ticket_category(
        db=db,
        event_id=event_id,
        ticket_id=ticket_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.delete(
    "/{ticket_id}",
    response_model=TicketCategoryDeleteResponse,
    status_code=status.HTTP_200_OK,
)
def delete_ticket_category_endpoint(
    event_id: int,
    ticket_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> TicketCategoryDeleteResponse:
    """Delete a ticket category only when no registrations reference it."""
    return delete_ticket_category(
        db=db,
        event_id=event_id,
        ticket_id=ticket_id,
        organization_id=current_organization.id,
    )


@router.patch(
    "/{ticket_id}/status",
    response_model=TicketCategoryResponse,
    status_code=status.HTTP_200_OK,
)
def update_ticket_category_status_endpoint(
    event_id: int,
    ticket_id: int,
    payload: TicketCategoryStatusUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> TicketCategoryResponse:
    """Activate or deactivate a ticket category."""
    return update_ticket_category_status(
        db=db,
        event_id=event_id,
        ticket_id=ticket_id,
        organization_id=current_organization.id,
        payload=payload,
    )
