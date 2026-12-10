from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StrictBool

from app.schemas.event import EventMode, EventStatus
from app.schemas.landing_page import SectionType, ThemeConfig
from app.schemas.registration_form import RegistrationFieldDefinition


class PublicEventInfo(BaseModel):
    """Publicly safe event metadata exposed without authentication."""

    model_config = ConfigDict(from_attributes=True)

    name: str
    slug: str
    description: str
    category: str
    start_at: datetime
    end_at: datetime
    venue: str
    mode: EventMode
    organizer_name: str
    contact_email: EmailStr
    contact_phone: str
    banner_url: str | None = None
    logo_url: str | None = None


class PublicLandingSection(BaseModel):
    """Visible landing page section returned on the public event page."""

    model_config = ConfigDict(from_attributes=True)

    section_type: SectionType
    title: str | None = None
    content_json: dict[str, Any]
    sort_order: int


class PublicLandingPage(BaseModel):
    """Public landing page configuration with visible ordered sections."""

    template_name: str
    page_title: str
    tagline: str | None = None
    theme_json: ThemeConfig
    sections: list[PublicLandingSection]


class PublicRegistrationForm(BaseModel):
    """Public registration form schema when active for the event."""

    model_config = ConfigDict(from_attributes=True)

    title: str
    fields_json: list[RegistrationFieldDefinition]
    is_active: bool


class PublicTicketCategory(BaseModel):
    """Publicly visible active ticket category with dynamic seat availability."""

    id: int
    name: str
    description: str | None = None
    quantity: int
    registered_count: int
    remaining_seats: int
    is_available: bool


class PublicRegistrationStatus(BaseModel):
    """Overall registration eligibility and reason for the public event page."""

    can_register: bool
    unavailable_reason: str | None = None
    event_remaining: int | None = None


class PublicEventDetailResponse(BaseModel):
    """Complete public event payload returned by GET /api/public/events/{slug}."""

    event: PublicEventInfo
    landing_page: PublicLandingPage
    registration_form: PublicRegistrationForm | None = None
    tickets: list[PublicTicketCategory]
    registration_status: PublicRegistrationStatus


class ParticipantRegistrationCreate(BaseModel):
    """Public registration submission payload."""

    model_config = ConfigDict(extra="forbid")

    ticket_category_id: int = Field(..., gt=0)
    answers: dict[str, Any]


class RegistrationResponse(BaseModel):
    """Serialized Registration ORM record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: int
    ticket_category_id: int
    registration_code: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    status: str
    created_at: datetime


class RegistrationConfirmationResponse(BaseModel):
    """Confirmation payload returned after successful participant registration."""

    registration_code: str
    event_name: str
    ticket_category_name: str
    participant_name: str
    participant_email: EmailStr
    registered_at: datetime


class ParticipantAnswerItem(BaseModel):
    """Single custom answer stored for a participant registration."""

    field_key: str
    field_label: str
    answer_value: Any


class ParticipantListItem(BaseModel):
    """Summary row for an event participant registration."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    registration_code: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    ticket_category_id: int
    ticket_category_name: str
    status: str
    created_at: datetime


class ParticipantListResponse(BaseModel):
    """Paginated participant list for an organization-owned event."""

    items: list[ParticipantListItem]
    total: int
    skip: int
    limit: int


class ParticipantDetailResponse(BaseModel):
    """Full participant registration details including custom form answers."""

    id: int
    registration_code: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    status: str
    created_at: datetime
    event: PublicEventInfo
    ticket_category_id: int
    ticket_category_name: str
    answers: list[ParticipantAnswerItem]


class EventRegistrationStatusUpdateRequest(BaseModel):
    """Request body for toggling manual registration open/closed status."""

    registration_open: StrictBool


class EventRegistrationStatusResponse(BaseModel):
    """Updated event registration toggle status."""

    event_id: int
    status: EventStatus
    registration_open: bool
