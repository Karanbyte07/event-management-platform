from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, ConfigDict, EmailStr, Field


def _normalize_email(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


def _strip_required_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


def _strip_optional_text(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


NormalizedEmail = Annotated[EmailStr, BeforeValidator(_normalize_email)]
RequiredText = Annotated[str, BeforeValidator(_strip_required_text)]
OptionalText = Annotated[str | None, BeforeValidator(_strip_optional_text)]


class OrganizationSignup(BaseModel):
    """Input schema for registering a new organization."""

    name: RequiredText = Field(..., min_length=1, max_length=150)
    email: NormalizedEmail = Field(..., max_length=255)
    phone: RequiredText = Field(..., min_length=1, max_length=30)
    password: str = Field(..., min_length=8, max_length=128)
    logo_url: OptionalText = Field(default=None, max_length=500)
    description: OptionalText = Field(default=None)


class OrganizationLogin(BaseModel):
    """Input schema for authenticating an organization."""

    email: NormalizedEmail = Field(..., max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class OrganizationResponse(BaseModel):
    """Public organization representation excluding password credentials."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    phone: str
    logo_url: str | None = None
    description: str | None = None
    created_at: datetime


class TokenResponse(BaseModel):
    """Authentication bearer token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(..., gt=0)
