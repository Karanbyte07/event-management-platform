from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.event import Event
from app.models.organization import Organization
from app.schemas.event import (
    EventCreate,
    EventDeleteResponse,
    EventListResponse,
    EventPublishResponse,
    EventResponse,
    EventStatus,
    EventUpdate,
)
from app.services.event_service import (
    cancel_organization_event,
    create_event,
    delete_organization_event,
    get_organization_event,
    list_organization_events,
    publish_organization_event,
    unpublish_organization_event,
    update_organization_event,
)

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.post(
    "",
    response_model=EventResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_organization_event_endpoint(
    payload: EventCreate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> Event:
    """Create a new draft event owned by the authenticated organization."""
    return create_event(
        db=db,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.get(
    "",
    response_model=EventListResponse,
    status_code=status.HTTP_200_OK,
)
def list_organization_events_endpoint(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=10, ge=1, le=100),
    status_filter: EventStatus | None = Query(default=None, alias="status"),
    category: str | None = Query(default=None),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> EventListResponse:
    """List paginated events belonging to the authenticated organization."""
    return list_organization_events(
        db=db,
        organization_id=current_organization.id,
        skip=skip,
        limit=limit,
        status_filter=status_filter,
        category=category,
    )


@router.get(
    "/{event_id}",
    response_model=EventResponse,
    status_code=status.HTTP_200_OK,
)
def get_organization_event_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> Event:
    """Retrieve a single event owned by the authenticated organization."""
    return get_organization_event(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.patch(
    "/{event_id}",
    response_model=EventResponse,
    status_code=status.HTTP_200_OK,
)
def update_organization_event_endpoint(
    event_id: int,
    payload: EventUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> Event:
    """Partially update an event owned by the authenticated organization."""
    return update_organization_event(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.post(
    "/{event_id}/publish",
    response_model=EventPublishResponse,
    status_code=status.HTTP_200_OK,
)
def publish_organization_event_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> EventPublishResponse:
    """Validate publishing prerequisites and publish the organization-owned event."""
    return publish_organization_event(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.post(
    "/{event_id}/unpublish",
    response_model=EventResponse,
    status_code=status.HTTP_200_OK,
)
def unpublish_organization_event_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> Event:
    """Revert a published event back to draft while preserving slug and data."""
    return unpublish_organization_event(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.post(
    "/{event_id}/cancel",
    response_model=EventResponse,
    status_code=status.HTTP_200_OK,
)
def cancel_organization_event_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> Event:
    """Cancel an event and close registrations while preserving participant records."""
    return cancel_organization_event(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.delete(
    "/{event_id}",
    response_model=EventDeleteResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete an event (destructive cascade)",
    description=(
        "Permanently deletes an event owned by the authenticated organization. "
        "Because database relationships use cascading deletion, all dependent records "
        "(landing page, landing sections, registration form, ticket categories, "
        "registrations, and registration answers) are also permanently deleted."
    ),
)
def delete_organization_event_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> EventDeleteResponse:
    """Permanently delete an organization-owned event and its cascading records."""
    return delete_organization_event(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )
