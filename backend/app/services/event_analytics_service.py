from sqlalchemy.orm import Session

from app.schemas.event_analytics import (
    EventAnalyticsResponse,
    TicketCategoryAnalytics,
)
from app.services.event_service import get_organization_event
from app.services.ticket_service import compute_event_availability


def get_event_analytics(
    db: Session,
    event_id: int,
    organization_id: int,
) -> EventAnalyticsResponse:
    """Compute organization-scoped event analytics reusing ticket capacity logic."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    availability = compute_event_availability(db, event=event)

    category_items = [
        TicketCategoryAnalytics(
            ticket_category_id=ticket.ticket_category_id,
            category_name=ticket.name,
            quantity=ticket.quantity,
            registered_count=ticket.registered_count,
            remaining_seats=ticket.effective_remaining,
            is_active=ticket.is_active,
        )
        for ticket in availability.tickets
    ]
    total_allocated_seats = sum(item.quantity for item in category_items)

    return EventAnalyticsResponse(
        event_id=event.id,
        event_name=event.name,
        total_registrations=availability.total_registered,
        total_ticket_categories=len(category_items),
        total_allocated_seats=total_allocated_seats,
        event_capacity=availability.max_registrations,
        event_remaining_seats=availability.event_remaining,
        registration_open=event.registration_open,
        ticket_categories=category_items,
    )
