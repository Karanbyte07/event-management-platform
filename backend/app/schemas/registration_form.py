"""Pydantic v2 schemas for dynamic event registration forms.

Standard participant identity columns (``full_name``, ``email``, ``phone``)
live directly on the ``Registration`` model and are reserved so custom form
fields never collide with them. Custom field submissions are stored per field
key in ``RegistrationAnswer`` (``registration_answers.answer_json``).
"""

from datetime import datetime
import re
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StrictBool,
    field_validator,
    model_validator,
)

from app.schemas.auth import OptionalText, RequiredText

_SNAKE_CASE_KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,99}$")

RESERVED_PARTICIPANT_KEYS = frozenset({"full_name", "email", "phone"})
OPTION_FIELD_TYPES = frozenset({"dropdown", "radio", "checkbox"})

FieldType = Literal[
    "short_text",
    "long_text",
    "email",
    "phone",
    "number",
    "dropdown",
    "radio",
    "checkbox",
    "date",
]


def _validate_snake_case_key(value: object) -> object:
    if not isinstance(value, str):
        raise ValueError("Field key must be a string.")
    if not _SNAKE_CASE_KEY_RE.match(value):
        raise ValueError(
            "Field key must be lowercase snake_case starting with a letter (a-z, 0-9, _)."
        )
    if value in RESERVED_PARTICIPANT_KEYS:
        raise ValueError(
            f"Field key '{value}' is reserved for standard participant fields (full_name, email, phone)."
        )
    return value


def _normalize_field_type(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


SnakeCaseFieldKey = Annotated[str, BeforeValidator(_validate_snake_case_key)]
NormalizedFieldType = Annotated[FieldType, BeforeValidator(_normalize_field_type)]


class RegistrationFieldDefinition(BaseModel):
    """Configuration for a single custom field in a registration form."""

    key: SnakeCaseFieldKey
    label: RequiredText = Field(..., min_length=1, max_length=200)
    type: NormalizedFieldType
    required: StrictBool = False
    placeholder: OptionalText = Field(default=None, max_length=200)
    options: list[str] | None = None

    @model_validator(mode="after")
    def validate_options_for_type(self) -> "RegistrationFieldDefinition":
        if self.type in OPTION_FIELD_TYPES:
            if not self.options:
                raise ValueError(
                    f"Field '{self.key}' of type '{self.type}' requires a non-empty options list."
                )
            cleaned_options: list[str] = []
            seen: set[str] = set()
            for raw_option in self.options:
                if not isinstance(raw_option, str):
                    raise ValueError("Each option must be a string.")
                option = raw_option.strip()
                if not option:
                    raise ValueError(
                        f"Field '{self.key}' cannot contain empty options."
                    )
                normalized = option.casefold()
                if normalized in seen:
                    raise ValueError(
                        f"Field '{self.key}' contains duplicate option '{option}'."
                    )
                seen.add(normalized)
                cleaned_options.append(option)
            self.options = cleaned_options
        else:
            if self.options is not None:
                raise ValueError(
                    f"Field '{self.key}' of type '{self.type}' must not include options."
                )
        return self


def _ensure_unique_field_keys(
    fields: list[RegistrationFieldDefinition],
) -> list[RegistrationFieldDefinition]:
    seen_keys: set[str] = set()
    for field in fields:
        if field.key in seen_keys:
            raise ValueError(f"Duplicate field key '{field.key}' is not allowed.")
        seen_keys.add(field.key)
    return fields


class RegistrationFormBase(BaseModel):
    """Shared validated form title and field definitions."""

    title: RequiredText = Field(..., min_length=1, max_length=200)
    fields_json: list[RegistrationFieldDefinition] = Field(..., min_length=1)

    @field_validator("fields_json")
    @classmethod
    def validate_unique_keys(
        cls, value: list[RegistrationFieldDefinition]
    ) -> list[RegistrationFieldDefinition]:
        return _ensure_unique_field_keys(value)


class RegistrationFormCreate(RegistrationFormBase):
    """Input schema for creating an event's registration form."""


class RegistrationFormUpdate(RegistrationFormBase):
    """Input schema for replacing an event's registration form configuration."""


class RegistrationFormStatusUpdate(BaseModel):
    """Input schema for activating or deactivating an event registration form."""

    is_active: StrictBool


class RegistrationFormResponse(BaseModel):
    """Serialized event registration form returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: int
    title: str
    fields_json: list[RegistrationFieldDefinition]
    is_active: bool
    created_at: datetime
    updated_at: datetime
