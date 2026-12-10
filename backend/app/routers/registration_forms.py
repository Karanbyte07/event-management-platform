from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.organization import Organization
from app.models.registration_form import RegistrationForm
from app.schemas.registration_form import (
    RegistrationFormCreate,
    RegistrationFormResponse,
    RegistrationFormStatusUpdate,
    RegistrationFormUpdate,
)
from app.services.registration_form_service import (
    create_registration_form,
    get_registration_form,
    update_registration_form,
    update_registration_form_status,
)

router = APIRouter(
    prefix="/api/events/{event_id}/registration-form",
    tags=["Registration Forms"],
)


@router.post(
    "",
    response_model=RegistrationFormResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_registration_form_endpoint(
    event_id: int,
    payload: RegistrationFormCreate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> RegistrationForm:
    """Create the dynamic registration form for an organization-owned event."""
    return create_registration_form(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.get(
    "",
    response_model=RegistrationFormResponse,
    status_code=status.HTTP_200_OK,
)
def get_registration_form_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> RegistrationForm:
    """Retrieve the registration form configuration for an organization-owned event."""
    return get_registration_form(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.put(
    "",
    response_model=RegistrationFormResponse,
    status_code=status.HTTP_200_OK,
)
def update_registration_form_endpoint(
    event_id: int,
    payload: RegistrationFormUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> RegistrationForm:
    """Replace the registration form title and field list atomically."""
    return update_registration_form(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.patch(
    "/status",
    response_model=RegistrationFormResponse,
    status_code=status.HTTP_200_OK,
)
def update_registration_form_status_endpoint(
    event_id: int,
    payload: RegistrationFormStatusUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> RegistrationForm:
    """Activate or deactivate the event's registration form."""
    return update_registration_form_status(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )
