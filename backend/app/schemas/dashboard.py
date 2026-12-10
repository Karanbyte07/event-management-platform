from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DashboardStats(BaseModel):
    """Aggregate summary counts for the authenticated organization."""

    total_events: int
    active_events: int
    total_registrations: int


class DashboardPastEventItem(BaseModel):
    """Summary representation of a past event owned by the organization."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    start_at: datetime
    end_at: datetime
    status: str


class DashboardEventItem(DashboardPastEventItem):
    """Summary representation of an upcoming event owned by the organization."""

    category: str
    venue: str
    banner_url: str | None = None


class DashboardRegistrationItem(BaseModel):
    """Recent registration joined with event and ticket category details."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    registration_code: str
    full_name: str
    email: str
    phone: str | None = None
    created_at: datetime
    event_id: int
    event_name: str
    ticket_category_id: int
    ticket_category_name: str


class DashboardSummaryResponse(BaseModel):
    """Complete organization dashboard payload."""

    stats: DashboardStats
    upcoming_events: list[DashboardEventItem]
    past_events: list[DashboardPastEventItem]
    recent_registrations: list[DashboardRegistrationItem]
