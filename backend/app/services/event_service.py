from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.landing_page import LandingPage
from app.models.registration import Registration
from app.models.registration_form import RegistrationForm
from app.models.ticket_category import TicketCategory
from app.schemas.event import (
    EventCreate,
    EventDeleteResponse,
    EventListResponse,
    EventPublishResponse,
    EventResponse,
    EventStatus,
    EventUpdate,
    validate_event_schedule,
)
from app.schemas.registration_form import (
    RESERVED_PARTICIPANT_KEYS,
    RegistrationFieldDefinition,
)
from app.utils.slug import generate_unique_slug

_MAX_SLUG_RETRIES = 5
NON_COUNTING_REGISTRATION_STATUS = "cancelled"


def count_valid_event_registrations(db: Session, event_id: int) -> int:
    """Count registrations that consume event capacity (all except cancelled)."""
    return (
        db.scalar(
            select(func.count(Registration.id)).where(
                Registration.event_id == event_id,
                Registration.status != NON_COUNTING_REGISTRATION_STATUS,
            )
        )
        or 0
    )


def create_event(
    db: Session,
    organization_id: int,
    payload: EventCreate,
) -> Event:
    """Create a new draft event for the authenticated organization with a unique slug."""
    for attempt in range(_MAX_SLUG_RETRIES):
        slug = generate_unique_slug(db, payload.name)
        event = Event(
            organization_id=organization_id,
            name=payload.name,
            slug=slug,
            description=payload.description,
            category=payload.category,
            start_at=payload.start_at,
            end_at=payload.end_at,
            venue=payload.venue,
            mode=payload.mode,
            organizer_name=payload.organizer_name,
            contact_email=payload.contact_email,
            contact_phone=payload.contact_phone,
            banner_url=payload.banner_url,
            logo_url=payload.logo_url,
            status="draft",
            registration_open=True,
            max_registrations=payload.max_registrations,
            registration_start_at=payload.registration_start_at,
            registration_end_at=payload.registration_end_at,
        )
        db.add(event)
        try:
            db.commit()
            db.refresh(event)
            return event
        except IntegrityError as exc:
            db.rollback()
            err_msg = str(exc.orig).lower() if exc.orig else ""
            is_slug_conflict = "slug" in err_msg or "ix_events_slug" in err_msg
            if is_slug_conflict and attempt < _MAX_SLUG_RETRIES - 1:
                continue
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Could not create event due to a database constraint conflict.",
            )

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Could not allocate a unique event slug.",
    )


def list_organization_events(
    db: Session,
    organization_id: int,
    *,
    skip: int = 0,
    limit: int = 10,
    status_filter: EventStatus | None = None,
    category: str | None = None,
) -> EventListResponse:
    """List paginated events owned by the authenticated organization, newest first."""
    filters = [Event.organization_id == organization_id]
    if status_filter is not None:
        filters.append(Event.status == status_filter)
    if category is not None and category.strip():
        filters.append(func.lower(Event.category) == category.strip().lower())

    total = db.scalar(select(func.count(Event.id)).where(*filters)) or 0

    events = list(
        db.scalars(
            select(Event)
            .where(*filters)
            .order_by(Event.created_at.desc(), Event.id.desc())
            .offset(skip)
            .limit(limit)
        ).all()
    )

    return EventListResponse(
        items=[EventResponse.model_validate(event) for event in events],
        total=total,
        skip=skip,
        limit=limit,
    )


def get_organization_event(
    db: Session,
    event_id: int,
    organization_id: int,
) -> Event:
    """Retrieve a single event verifying ownership by the authenticated organization."""
    event = db.scalar(
        select(Event).where(
            Event.id == event_id,
            Event.organization_id == organization_id,
        )
    )
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found.",
        )
    return event


def update_organization_event(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: EventUpdate,
) -> Event:
    """Partially update an organization-owned event after validating combined fields."""
    event = get_organization_event(db, event_id=event_id, organization_id=organization_id)
    updates = payload.model_dump(exclude_unset=True)

    combined_start = updates.get("start_at", event.start_at)
    combined_end = updates.get("end_at", event.end_at)
    combined_reg_start = updates.get(
        "registration_start_at", event.registration_start_at
    )
    combined_reg_end = updates.get(
        "registration_end_at", event.registration_end_at
    )

    try:
        validate_event_schedule(
            start_at=combined_start,
            end_at=combined_end,
            registration_start_at=combined_reg_start,
            registration_end_at=combined_reg_end,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        )

    if event.status == "cancelled" and updates.get("registration_open") is True:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot open registrations for a cancelled event.",
        )

    if "max_registrations" in updates and updates["max_registrations"] is not None:
        existing_registrations = count_valid_event_registrations(db, event.id)
        if updates["max_registrations"] < existing_registrations:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"max_registrations cannot be lower than existing valid "
                    f"registrations ({existing_registrations})."
                ),
            )

    for field_name, value in updates.items():
        setattr(event, field_name, value)

    db.commit()
    db.refresh(event)
    return event


def cancel_organization_event(
    db: Session,
    event_id: int,
    organization_id: int,
) -> Event:
    """Cancel an organization-owned event and close registration while keeping registrations."""
    event = get_organization_event(db, event_id=event_id, organization_id=organization_id)
    if event.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event is already cancelled.",
        )

    event.status = "cancelled"
    event.registration_open = False
    db.commit()
    db.refresh(event)
    return event


def delete_organization_event(
    db: Session,
    event_id: int,
    organization_id: int,
) -> EventDeleteResponse:
    """Delete an organization-owned event and its cascading dependent records."""
    event = get_organization_event(db, event_id=event_id, organization_id=organization_id)
    db.delete(event)
    db.commit()
    return EventDeleteResponse(
        message="Event and all associated records deleted successfully.",
        deleted_event_id=event_id,
    )


def publish_organization_event(
    db: Session,
    event_id: int,
    organization_id: int,
) -> EventPublishResponse:
    """Validate prerequisites and publish an organization-owned event."""
    event = get_organization_event(db, event_id=event_id, organization_id=organization_id)
    if event.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cancelled events cannot be published.",
        )

    try:
        validate_event_schedule(
            start_at=event.start_at,
            end_at=event.end_at,
            registration_start_at=event.registration_start_at,
            registration_end_at=event.registration_end_at,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Event schedule is invalid for publishing: {exc}",
        )

    landing_page_id = db.scalar(
        select(LandingPage.id).where(LandingPage.event_id == event.id)
    )
    if landing_page_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="A landing page must be created before publishing the event.",
        )

    form = db.scalar(
        select(RegistrationForm).where(RegistrationForm.event_id == event.id)
    )
    if form is None or not form.is_active:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="An active registration form is required before publishing the event.",
        )

    if not isinstance(form.fields_json, list) or len(form.fields_json) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Registration form must define at least one custom field before publishing.",
        )

    try:
        parsed_fields = [
            RegistrationFieldDefinition.model_validate(item)
            for item in form.fields_json
        ]
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Registration form configuration is invalid: {exc.errors()[0]['msg']}",
        )

    if any(field.key in RESERVED_PARTICIPANT_KEYS for field in parsed_fields):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Registration form cannot redefine reserved participant fields (full_name, email, phone).",
        )

    active_ticket_count = (
        db.scalar(
            select(func.count(TicketCategory.id)).where(
                TicketCategory.event_id == event.id,
                TicketCategory.is_active.is_(True),
            )
        )
        or 0
    )
    if active_ticket_count == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="At least one active ticket category is required before publishing the event.",
        )

    event.status = "published"
    db.commit()
    db.refresh(event)

    return EventPublishResponse(
        id=event.id,
        status=event.status,  # type: ignore[arg-type]
        slug=event.slug,
        public_url=f"/events/{event.slug}",
        public_api_url=f"/api/public/events/{event.slug}",
    )


def unpublish_organization_event(
    db: Session,
    event_id: int,
    organization_id: int,
) -> Event:
    """Revert a published event back to draft without deleting data or altering slug."""
    event = get_organization_event(db, event_id=event_id, organization_id=organization_id)
    if event.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cancelled events cannot be unpublished into draft status.",
        )

    event.status = "draft"
    db.commit()
    db.refresh(event)
    return event
