"""Ticket category management, capacity calculation, and concurrency protection.

Concurrency design for participant registration (next milestone):
1. Call ``lock_and_validate_registration_capacity(db, event_id=..., ticket_category_id=...)``
   inside the active database transaction before inserting a ``Registration``.
2. It locks the target ``Event`` row and ``TicketCategory`` row with PostgreSQL
   ``SELECT ... FOR UPDATE`` in consistent parent-then-child order to avoid
   deadlocks and prevent two concurrent requests from claiming the last seat.
3. Within that same locked transaction, recount non-cancelled registrations,
   insert the ``Registration`` and ``RegistrationAnswer`` rows, and commit.
"""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.registration import Registration
from app.models.ticket_category import TicketCategory
from app.schemas.event import EventStatus, EventUpdate
from app.schemas.ticket import (
    EventCapacityResponse,
    EventRegistrationSettingsUpdate,
    EventUnavailableReason,
    TicketAvailabilityResponse,
    TicketCategoryCreate,
    TicketCategoryDeleteResponse,
    TicketCategoryListResponse,
    TicketCategoryResponse,
    TicketCategoryStatusUpdate,
    TicketCategoryUpdate,
    UnavailableReason,
)
from app.services.event_service import (
    NON_COUNTING_REGISTRATION_STATUS,
    count_valid_event_registrations,
    get_organization_event,
    update_organization_event,
)


def count_valid_category_registrations(
    db: Session,
    ticket_category_id: int,
) -> int:
    """Count capacity-consuming registrations for a single ticket category."""
    return (
        db.scalar(
            select(func.count(Registration.id)).where(
                Registration.ticket_category_id == ticket_category_id,
                Registration.status != NON_COUNTING_REGISTRATION_STATUS,
            )
        )
        or 0
    )


def _count_registrations_by_category(
    db: Session,
    event_id: int,
) -> dict[int, int]:
    rows = db.execute(
        select(
            Registration.ticket_category_id,
            func.count(Registration.id).label("cnt"),
        )
        .where(
            Registration.event_id == event_id,
            Registration.status != NON_COUNTING_REGISTRATION_STATUS,
        )
        .group_by(Registration.ticket_category_id)
    ).all()
    return {row.ticket_category_id: int(row.cnt) for row in rows}


def calculate_capacity(
    *,
    ticket_quantity: int,
    valid_category_registrations: int,
    max_registrations: int | None,
    valid_event_registrations: int,
) -> tuple[int, int | None, int]:
    """Return ``(category_remaining, event_remaining, effective_remaining)``."""
    category_remaining = max(0, ticket_quantity - valid_category_registrations)
    if max_registrations is None:
        return category_remaining, None, category_remaining

    event_remaining = max(0, max_registrations - valid_event_registrations)
    effective_remaining = max(0, min(category_remaining, event_remaining))
    return category_remaining, event_remaining, effective_remaining


def evaluate_event_registration_status(
    *,
    event: Event,
    event_remaining: int | None,
    now: datetime | None = None,
) -> EventUnavailableReason | None:
    """Evaluate event-level registration eligibility using UTC-aware timestamps."""
    current_time = now or datetime.now(timezone.utc)
    if event.status != "published":
        return "event_not_published"
    if not event.registration_open:
        return "registrations_manually_closed"
    if event.registration_start_at is not None and current_time < event.registration_start_at:
        return "registration_not_started"
    if event.registration_end_at is not None and current_time > event.registration_end_at:
        return "registration_deadline_passed"
    if event_remaining is not None and event_remaining <= 0:
        return "event_capacity_reached"
    return None


def evaluate_ticket_availability(
    *,
    event: Event,
    ticket: TicketCategory,
    valid_category_registrations: int,
    valid_event_registrations: int,
    now: datetime | None = None,
) -> TicketAvailabilityResponse:
    """Compute remaining capacity and availability status for a ticket category."""
    category_remaining, event_remaining, effective_remaining = calculate_capacity(
        ticket_quantity=ticket.quantity,
        valid_category_registrations=valid_category_registrations,
        max_registrations=event.max_registrations,
        valid_event_registrations=valid_event_registrations,
    )

    current_time = now or datetime.now(timezone.utc)
    reason: UnavailableReason | None = None
    if event.status != "published":
        reason = "event_not_published"
    elif not event.registration_open:
        reason = "registrations_manually_closed"
    elif event.registration_start_at is not None and current_time < event.registration_start_at:
        reason = "registration_not_started"
    elif event.registration_end_at is not None and current_time > event.registration_end_at:
        reason = "registration_deadline_passed"
    elif not ticket.is_active:
        reason = "ticket_category_inactive"
    elif category_remaining <= 0:
        reason = "ticket_category_sold_out"
    elif event_remaining is not None and event_remaining <= 0:
        reason = "event_capacity_reached"

    return TicketAvailabilityResponse(
        ticket_category_id=ticket.id,
        name=ticket.name,
        description=ticket.description,
        quantity=ticket.quantity,
        is_active=ticket.is_active,
        registered_count=valid_category_registrations,
        category_remaining=category_remaining,
        effective_remaining=effective_remaining,
        is_available=reason is None,
        unavailable_reason=reason,
    )


def _to_ticket_response(
    ticket: TicketCategory,
    registered_count: int,
) -> TicketCategoryResponse:
    remaining = max(0, ticket.quantity - registered_count)
    return TicketCategoryResponse(
        id=ticket.id,
        event_id=ticket.event_id,
        name=ticket.name,
        description=ticket.description,
        quantity=ticket.quantity,
        is_active=ticket.is_active,
        registered_count=registered_count,
        remaining_seats=remaining,
        created_at=ticket.created_at,
    )


def _get_event_ticket_or_404(
    db: Session,
    event_id: int,
    ticket_id: int,
) -> TicketCategory:
    ticket = db.scalar(
        select(TicketCategory).where(
            TicketCategory.id == ticket_id,
            TicketCategory.event_id == event_id,
        )
    )
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket category not found for this event.",
        )
    return ticket


def _ensure_unique_ticket_name(
    db: Session,
    *,
    event_id: int,
    name: str,
    exclude_ticket_id: int | None = None,
) -> None:
    filters = [
        TicketCategory.event_id == event_id,
        func.lower(TicketCategory.name) == name.lower(),
    ]
    if exclude_ticket_id is not None:
        filters.append(TicketCategory.id != exclude_ticket_id)

    duplicate = db.scalar(select(TicketCategory.id).where(*filters))
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A ticket category with this name already exists for this event.",
        )


def create_ticket_category(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: TicketCategoryCreate,
) -> TicketCategoryResponse:
    """Create a free ticket category for an organization-owned event."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    _ensure_unique_ticket_name(db, event_id=event.id, name=payload.name)

    ticket = TicketCategory(
        event_id=event.id,
        name=payload.name,
        description=payload.description,
        quantity=payload.quantity,
        is_active=payload.is_active,
    )
    db.add(ticket)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A ticket category with this name already exists for this event.",
        )

    db.refresh(ticket)
    return _to_ticket_response(ticket, registered_count=0)


def list_ticket_categories(
    db: Session,
    event_id: int,
    organization_id: int,
) -> TicketCategoryListResponse:
    """List all ticket categories for an owned event with dynamic seat counts."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    tickets = list(
        db.scalars(
            select(TicketCategory)
            .where(TicketCategory.event_id == event.id)
            .order_by(TicketCategory.created_at.asc(), TicketCategory.id.asc())
        ).all()
    )
    counts_by_ticket = _count_registrations_by_category(db, event.id)
    items = [
        _to_ticket_response(t, registered_count=counts_by_ticket.get(t.id, 0))
        for t in tickets
    ]
    return TicketCategoryListResponse(items=items, total=len(items))


def get_ticket_category(
    db: Session,
    event_id: int,
    ticket_id: int,
    organization_id: int,
) -> TicketCategoryResponse:
    """Retrieve a single ticket category verifying event and category ownership."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    ticket = _get_event_ticket_or_404(db, event_id=event.id, ticket_id=ticket_id)
    registered_count = count_valid_category_registrations(db, ticket.id)
    return _to_ticket_response(ticket, registered_count=registered_count)


def update_ticket_category(
    db: Session,
    event_id: int,
    ticket_id: int,
    organization_id: int,
    payload: TicketCategoryUpdate,
) -> TicketCategoryResponse:
    """Partially update a ticket category while protecting existing registrations."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    ticket = _get_event_ticket_or_404(db, event_id=event.id, ticket_id=ticket_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates:
        _ensure_unique_ticket_name(
            db,
            event_id=event.id,
            name=updates["name"],
            exclude_ticket_id=ticket.id,
        )

    registered_count = count_valid_category_registrations(db, ticket.id)
    if "quantity" in updates and updates["quantity"] < registered_count:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Quantity cannot be lower than existing valid registrations "
                f"({registered_count})."
            ),
        )

    for field_name, value in updates.items():
        setattr(ticket, field_name, value)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A ticket category with this name already exists for this event.",
        )

    db.refresh(ticket)
    return _to_ticket_response(ticket, registered_count=registered_count)


def update_ticket_category_status(
    db: Session,
    event_id: int,
    ticket_id: int,
    organization_id: int,
    payload: TicketCategoryStatusUpdate,
) -> TicketCategoryResponse:
    """Activate or deactivate a ticket category."""
    return update_ticket_category(
        db=db,
        event_id=event_id,
        ticket_id=ticket_id,
        organization_id=organization_id,
        payload=TicketCategoryUpdate(is_active=payload.is_active),
    )


def delete_ticket_category(
    db: Session,
    event_id: int,
    ticket_id: int,
    organization_id: int,
) -> TicketCategoryDeleteResponse:
    """Delete an unused ticket category; reject with 409 if registrations exist."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    ticket = _get_event_ticket_or_404(db, event_id=event.id, ticket_id=ticket_id)

    any_registration_count = (
        db.scalar(
            select(func.count(Registration.id)).where(
                Registration.ticket_category_id == ticket.id
            )
        )
        or 0
    )
    if any_registration_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Cannot delete a ticket category that has existing registrations. "
                "Deactivate it instead."
            ),
        )

    db.delete(ticket)
    db.commit()
    return TicketCategoryDeleteResponse(
        message="Ticket category deleted successfully.",
        deleted_ticket_category_id=ticket_id,
    )


def compute_event_availability(
    db: Session,
    *,
    event: Event,
    now: datetime | None = None,
) -> EventCapacityResponse:
    """Reusable availability computation for both authenticated and public event services."""
    current_time = now or datetime.now(timezone.utc)
    tickets = list(
        db.scalars(
            select(TicketCategory)
            .where(TicketCategory.event_id == event.id)
            .order_by(TicketCategory.created_at.asc(), TicketCategory.id.asc())
        ).all()
    )
    counts_by_ticket = _count_registrations_by_category(db, event.id)
    total_registered = sum(counts_by_ticket.values())

    event_remaining = (
        max(0, event.max_registrations - total_registered)
        if event.max_registrations is not None
        else None
    )
    event_reason = evaluate_event_registration_status(
        event=event,
        event_remaining=event_remaining,
        now=current_time,
    )

    ticket_items = [
        evaluate_ticket_availability(
            event=event,
            ticket=ticket,
            valid_category_registrations=counts_by_ticket.get(ticket.id, 0),
            valid_event_registrations=total_registered,
            now=current_time,
        )
        for ticket in tickets
    ]

    event_status: EventStatus = event.status  # type: ignore[assignment]
    return EventCapacityResponse(
        event_id=event.id,
        status=event_status,
        registration_open=event.registration_open,
        registration_start_at=event.registration_start_at,
        registration_end_at=event.registration_end_at,
        max_registrations=event.max_registrations,
        total_registered=total_registered,
        event_remaining=event_remaining,
        is_registration_open=event_reason is None,
        unavailable_reason=event_reason,
        tickets=ticket_items,
    )


def get_event_ticket_availability(
    db: Session,
    event_id: int,
    organization_id: int,
) -> EventCapacityResponse:
    """Return event capacity and ticket-level availability for the owning organization."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    return compute_event_availability(db, event=event)


def update_event_registration_settings(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: EventRegistrationSettingsUpdate,
) -> Event:
    """Update capacity and registration window settings via the shared event service."""
    update_data = payload.model_dump(exclude_unset=True)
    return update_organization_event(
        db=db,
        event_id=event_id,
        organization_id=organization_id,
        payload=EventUpdate.model_validate(update_data),
    )


def lock_and_validate_registration_capacity(
    db: Session,
    *,
    event_id: int,
    ticket_category_id: int,
    now: datetime | None = None,
) -> tuple[Event, TicketCategory]:
    """Lock Event and TicketCategory rows and validate capacity inside a transaction."""
    event = db.scalar(
        select(Event).where(Event.id == event_id).with_for_update()
    )
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found.",
        )

    ticket = db.scalar(
        select(TicketCategory)
        .where(
            TicketCategory.id == ticket_category_id,
            TicketCategory.event_id == event.id,
        )
        .with_for_update()
    )
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket category not found for this event.",
        )

    valid_event_registrations = count_valid_event_registrations(db, event.id)
    valid_category_registrations = count_valid_category_registrations(db, ticket.id)
    availability = evaluate_ticket_availability(
        event=event,
        ticket=ticket,
        valid_category_registrations=valid_category_registrations,
        valid_event_registrations=valid_event_registrations,
        now=now,
    )
    if not availability.is_available:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=availability.unavailable_reason,
        )

    return event, ticket
