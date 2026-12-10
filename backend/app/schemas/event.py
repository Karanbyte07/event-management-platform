from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StrictBool,
    model_validator,
)

from app.schemas.auth import NormalizedEmail, OptionalText, RequiredText


def _require_timezone_aware(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("Datetime must include timezone information.")
    return value


AwareDatetime = Annotated[datetime, AfterValidator(_require_timezone_aware)]
EventMode = Literal["online", "offline"]
EventStatus = Literal["draft", "published", "cancelled"]

_NON_NULLABLE_UPDATE_FIELDS = (
    "name",
    "description",
    "category",
    "start_at",
    "end_at",
    "venue",
    "mode",
    "organizer_name",
    "contact_email",
    "contact_phone",
    "registration_open",
)


def validate_event_schedule(
    *,
    start_at: datetime,
    end_at: datetime,
    registration_start_at: datetime | None,
    registration_end_at: datetime | None,
) -> None:
    """Validate event and registration datetime relationships."""
    if end_at <= start_at:
        raise ValueError("end_at must be later than start_at.")

    if (
        registration_start_at is not None
        and registration_end_at is not None
        and registration_end_at <= registration_start_at
    ):
        raise ValueError(
            "registration_end_at must be later than registration_start_at."
        )

    if registration_start_at is not None and registration_start_at > start_at:
        raise ValueError(
            "registration_start_at cannot be later than event start_at."
        )

    if registration_end_at is not None and registration_end_at > end_at:
        raise ValueError(
            "registration_end_at cannot be later than event end_at."
        )


class EventCreate(BaseModel):
    """Input schema for creating a new organization event."""

    name: RequiredText = Field(..., min_length=1, max_length=200)
    description: RequiredText = Field(..., min_length=1)
    category: RequiredText = Field(..., min_length=1, max_length=100)
    start_at: AwareDatetime
    end_at: AwareDatetime
    venue: RequiredText = Field(..., min_length=1, max_length=300)
    mode: EventMode = "offline"
    organizer_name: RequiredText = Field(..., min_length=1, max_length=150)
    contact_email: NormalizedEmail = Field(..., max_length=255)
    contact_phone: RequiredText = Field(..., min_length=1, max_length=30)
    banner_url: OptionalText = Field(default=None, max_length=500)
    logo_url: OptionalText = Field(default=None, max_length=500)
    max_registrations: int | None = Field(default=None, gt=0)
    registration_start_at: AwareDatetime | None = None
    registration_end_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def validate_dates(self) -> "EventCreate":
        validate_event_schedule(
            start_at=self.start_at,
            end_at=self.end_at,
            registration_start_at=self.registration_start_at,
            registration_end_at=self.registration_end_at,
        )
        return self


class EventUpdate(BaseModel):
    """Input schema for partial updates to an existing event via PATCH."""

    name: RequiredText | None = Field(default=None, min_length=1, max_length=200)
    description: RequiredText | None = Field(default=None, min_length=1)
    category: RequiredText | None = Field(default=None, min_length=1, max_length=100)
    start_at: AwareDatetime | None = None
    end_at: AwareDatetime | None = None
    venue: RequiredText | None = Field(default=None, min_length=1, max_length=300)
    mode: EventMode | None = None
    organizer_name: RequiredText | None = Field(
        default=None, min_length=1, max_length=150
    )
    contact_email: NormalizedEmail | None = Field(default=None, max_length=255)
    contact_phone: RequiredText | None = Field(
        default=None, min_length=1, max_length=30
    )
    banner_url: OptionalText = Field(default=None, max_length=500)
    logo_url: OptionalText = Field(default=None, max_length=500)
    max_registrations: int | None = Field(default=None, gt=0)
    registration_start_at: AwareDatetime | None = None
    registration_end_at: AwareDatetime | None = None
    registration_open: StrictBool | None = None

    @model_validator(mode="after")
    def validate_non_null_fields(self) -> "EventUpdate":
        for field_name in _NON_NULLABLE_UPDATE_FIELDS:
            if (
                field_name in self.model_fields_set
                and getattr(self, field_name) is None
            ):
                raise ValueError(f"{field_name} cannot be null.")
        return self


class EventResponse(BaseModel):
    """Serialized event details returned to the authenticated organization."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    organization_id: int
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
    status: EventStatus
    registration_open: bool
    max_registrations: int | None = None
    registration_start_at: datetime | None = None
    registration_end_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class EventListResponse(BaseModel):
    """Paginated event list response."""

    items: list[EventResponse]
    total: int
    skip: int
    limit: int


class EventDeleteResponse(BaseModel):
    """Confirmation response after deleting an event."""

    message: str
    deleted_event_id: int


class EventPublishResponse(BaseModel):
    """Response returned after publishing an event with its public URL."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    status: EventStatus
    slug: str
    public_url: str
    public_api_url: str
