from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.registration_form import RegistrationForm
from app.schemas.registration_form import (
    RegistrationFormCreate,
    RegistrationFormStatusUpdate,
    RegistrationFormUpdate,
)
from app.services.event_service import get_organization_event


def create_registration_form(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: RegistrationFormCreate,
) -> RegistrationForm:
    """Create the single dynamic registration form for an organization-owned event."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )

    existing = db.scalar(
        select(RegistrationForm.id).where(RegistrationForm.event_id == event.id)
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Registration form already exists for this event.",
        )

    form = RegistrationForm(
        event_id=event.id,
        title=payload.title,
        fields_json=[field.model_dump() for field in payload.fields_json],
        is_active=True,
    )
    db.add(form)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Registration form already exists for this event.",
        )

    db.refresh(form)
    return form


def get_registration_form(
    db: Session,
    event_id: int,
    organization_id: int,
) -> RegistrationForm:
    """Retrieve the registration form for an organization-owned event."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    form = db.scalar(
        select(RegistrationForm).where(RegistrationForm.event_id == event.id)
    )
    if form is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registration form not found for this event.",
        )
    return form


def update_registration_form(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: RegistrationFormUpdate,
) -> RegistrationForm:
    """Replace the event's registration form title and field definitions atomically."""
    form = get_registration_form(
        db, event_id=event_id, organization_id=organization_id
    )
    form.title = payload.title
    form.fields_json = [field.model_dump() for field in payload.fields_json]
    form.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(form)
    return form


def update_registration_form_status(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: RegistrationFormStatusUpdate,
) -> RegistrationForm:
    """Activate or deactivate an event's registration form."""
    form = get_registration_form(
        db, event_id=event_id, organization_id=organization_id
    )
    form.is_active = payload.is_active
    form.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(form)
    return form
