from datetime import datetime
import re
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.schemas.auth import OptionalText, RequiredText
from app.schemas.event import EventResponse

_HEX_COLOR_RE = re.compile(r"^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$")

AllowedTemplate = Literal["default"]
AllowedFont = Literal[
    "Inter",
    "Roboto",
    "Poppins",
    "Open Sans",
    "Lato",
    "Montserrat",
    "Plus Jakarta Sans",
    "System",
]
SectionType = Literal[
    "about",
    "schedule",
    "speakers",
    "sponsors",
    "venue",
    "faqs",
    "contact",
    "image",
]


def _validate_hex_color(value: object) -> object:
    if not isinstance(value, str):
        raise ValueError("Color must be a hex string.")
    cleaned = value.strip()
    if not _HEX_COLOR_RE.match(cleaned):
        raise ValueError("Color must be a valid hex color such as #2563EB or #FFF.")
    if len(cleaned) == 4:
        cleaned = "#" + "".join(ch * 2 for ch in cleaned[1:])
    return cleaned.upper()


def _normalize_lower_str(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


HexColor = Annotated[str, BeforeValidator(_validate_hex_color)]
NormalizedSectionType = Annotated[
    SectionType, BeforeValidator(_normalize_lower_str)
]
NormalizedTemplate = Annotated[
    AllowedTemplate, BeforeValidator(_normalize_lower_str)
]


class ThemeConfig(BaseModel):
    """Theme configuration stored in landing_pages.theme_json."""

    primary_color: HexColor = "#2563EB"
    background_color: HexColor = "#FFFFFF"
    text_color: HexColor = "#111827"
    font_family: AllowedFont = "Inter"


class ThemeUpdate(BaseModel):
    """Partial theme update schema merged against existing theme settings."""

    primary_color: HexColor | None = None
    background_color: HexColor | None = None
    text_color: HexColor | None = None
    font_family: AllowedFont | None = None

    @model_validator(mode="after")
    def reject_explicit_nulls(self) -> "ThemeUpdate":
        for field_name in self.model_fields_set:
            if getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null.")
        return self


class LandingPageCreate(BaseModel):
    """Input schema for initializing an event's landing page."""

    template_name: NormalizedTemplate = "default"
    page_title: RequiredText | None = Field(default=None, min_length=1, max_length=200)
    tagline: OptionalText = Field(default=None, max_length=300)
    theme_json: ThemeConfig = Field(default_factory=ThemeConfig)


class LandingPageUpdate(BaseModel):
    """Partial update schema for landing page metadata and theme."""

    template_name: NormalizedTemplate | None = None
    page_title: RequiredText | None = Field(default=None, min_length=1, max_length=200)
    tagline: OptionalText = Field(default=None, max_length=300)
    theme_json: ThemeUpdate | None = None

    @model_validator(mode="after")
    def validate_non_null_fields(self) -> "LandingPageUpdate":
        for field_name in ("template_name", "page_title", "theme_json"):
            if (
                field_name in self.model_fields_set
                and getattr(self, field_name) is None
            ):
                raise ValueError(f"{field_name} cannot be null.")
        return self


class LandingSectionCreate(BaseModel):
    """Input schema for adding a configurable section to a landing page."""

    section_type: NormalizedSectionType
    title: OptionalText = Field(default=None, max_length=200)
    content_json: dict[str, Any] = Field(default_factory=dict)
    is_visible: bool = True


class LandingSectionUpdate(BaseModel):
    """Partial update schema for modifying an existing landing section."""

    title: OptionalText = Field(default=None, max_length=200)
    content_json: dict[str, Any] | None = None
    is_visible: bool | None = None

    @model_validator(mode="after")
    def validate_non_null_fields(self) -> "LandingSectionUpdate":
        for field_name in ("content_json", "is_visible"):
            if (
                field_name in self.model_fields_set
                and getattr(self, field_name) is None
            ):
                raise ValueError(f"{field_name} cannot be null.")
        return self


class LandingSectionResponse(BaseModel):
    """Serialized landing page section."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    page_id: int
    section_type: SectionType
    title: str | None = None
    content_json: dict[str, Any]
    sort_order: int
    is_visible: bool
    created_at: datetime


class LandingSectionReorder(BaseModel):
    """Ordered list of section IDs belonging to the target landing page."""

    section_ids: list[int] = Field(..., min_length=1)

    @field_validator("section_ids")
    @classmethod
    def validate_unique_positive_ids(cls, value: list[int]) -> list[int]:
        if any(section_id <= 0 for section_id in value):
            raise ValueError("All section IDs must be positive integers.")
        if len(set(value)) != len(value):
            raise ValueError("section_ids must not contain duplicate IDs.")
        return value


class LandingPageInfo(BaseModel):
    """Landing page metadata without nested sections."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: int
    template_name: str
    page_title: str
    tagline: str | None = None
    theme_json: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class LandingPageResponse(LandingPageInfo):
    """Serialized landing page including ordered sections."""

    sections: list[LandingSectionResponse] = Field(default_factory=list)


class LandingPagePreviewResponse(BaseModel):
    """Private preview payload combining event, page, theme, and visible sections."""

    event: EventResponse
    landing_page: LandingPageInfo
    theme: ThemeConfig
    sections: list[LandingSectionResponse]


class LandingSectionDeleteResponse(BaseModel):
    """Confirmation response after deleting a landing page section."""

    message: str
    deleted_section_id: int
