from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator

from app.schemas.auth import OptionalText, RequiredText
from app.schemas.event import AwareDatetime, EventStatus

UnavailableReason = Literal[
    "event_not_published",
    "registrations_manually_closed",
    "registration_not_started",
    "registration_deadline_passed",
    "ticket_category_inactive",
    "ticket_category_sold_out",
    "event_capacity_reached",
]

EventUnavailableReason = Literal[
    "event_not_published",
    "registrations_manually_closed",
    "registration_not_started",
    "registration_deadline_passed",
    "event_capacity_reached",
]


class TicketCategoryCreate(BaseModel):
    """Input schema for creating a free ticket category on an event."""

    name: RequiredText = Field(..., min_length=1, max_length=120)
    description: OptionalText = Field(default=None)
    quantity: int = Field(..., gt=0)
    is_active: StrictBool = True


class TicketCategoryUpdate(BaseModel):
    """Partial update schema for an existing ticket category."""

    name: RequiredText | None = Field(default=None, min_length=1, max_length=120)
    description: OptionalText = Field(default=None)
    quantity: int | None = Field(default=None, gt=0)
    is_active: StrictBool | None = None

    @model_validator(mode="after")
    def validate_non_null_fields(self) -> "TicketCategoryUpdate":
        for field_name in ("name", "quantity", "is_active"):
            if (
                field_name in self.model_fields_set
                and getattr(self, field_name) is None
            ):
                raise ValueError(f"{field_name} cannot be null.")
        return self


class TicketCategoryStatusUpdate(BaseModel):
    """Input schema for activating or deactivating a ticket category."""

    is_active: StrictBool


class TicketCategoryResponse(BaseModel):
    """Ticket category representation with dynamically computed seat counts."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: int
    name: str
    description: str | None = None
    quantity: int
    is_active: bool
    registered_count: int
    remaining_seats: int
    created_at: datetime


class TicketCategoryListResponse(BaseModel):
    """List response for an event's ticket categories."""

    items: list[TicketCategoryResponse]
    total: int


class TicketAvailabilityResponse(BaseModel):
    """Availability breakdown for a single ticket category."""

    ticket_category_id: int
    name: str
    description: str | None = None
    quantity: int
    is_active: bool
    registered_count: int
    category_remaining: int
    effective_remaining: int
    is_available: bool
    unavailable_reason: UnavailableReason | None = None


class EventCapacityResponse(BaseModel):
    """Overall event capacity and ticket-level availability summary."""

    event_id: int
    status: EventStatus
    registration_open: bool
    registration_start_at: datetime | None = None
    registration_end_at: datetime | None = None
    max_registrations: int | None = None
    total_registered: int
    event_remaining: int | None = None
    is_registration_open: bool
    unavailable_reason: EventUnavailableReason | None = None
    tickets: list[TicketAvailabilityResponse]


class EventRegistrationSettingsUpdate(BaseModel):
    """Partial update schema for event capacity and registration window settings."""

    max_registrations: int | None = Field(default=None, gt=0)
    registration_start_at: AwareDatetime | None = None
    registration_end_at: AwareDatetime | None = None
    registration_open: StrictBool | None = None

    @model_validator(mode="after")
    def validate_non_null_fields(self) -> "EventRegistrationSettingsUpdate":
        if "registration_open" in self.model_fields_set and self.registration_open is None:
            raise ValueError("registration_open cannot be null.")
        return self


class TicketCategoryDeleteResponse(BaseModel):
    """Confirmation response after deleting an unused ticket category."""

    message: str
    deleted_ticket_category_id: int
