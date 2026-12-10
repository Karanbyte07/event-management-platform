from pydantic import BaseModel


class TicketCategoryAnalytics(BaseModel):
    """Per-category registration and capacity analytics."""

    ticket_category_id: int
    category_name: str
    quantity: int
    registered_count: int
    remaining_seats: int
    is_active: bool


class EventAnalyticsResponse(BaseModel):
    """Comprehensive analytics summary for an organization-owned event."""

    event_id: int
    event_name: str
    total_registrations: int
    total_ticket_categories: int
    total_allocated_seats: int
    event_capacity: int | None = None
    event_remaining_seats: int | None = None
    registration_open: bool
    ticket_categories: list[TicketCategoryAnalytics]
