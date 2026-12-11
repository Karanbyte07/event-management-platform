from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.registration import (
    ParticipantRegistrationCreate,
    PublicEventDetailResponse,
    RegistrationConfirmationResponse,
)
from app.services.email_service import send_registration_confirmation_email
from app.services.registration_service import (
    get_public_event_by_slug,
    register_participant,
)

router = APIRouter(prefix="/api/public/events", tags=["Public Events"])


@router.get(
    "/{slug}",
    response_model=PublicEventDetailResponse,
    status_code=status.HTTP_200_OK,
)
def get_public_event_endpoint(
    slug: str,
    db: Session = Depends(get_db),
) -> PublicEventDetailResponse:
    """Retrieve a published event's public landing page, form, and live ticket availability."""
    return get_public_event_by_slug(db=db, slug=slug)


@router.post(
    "/{slug}/register",
    response_model=RegistrationConfirmationResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_for_public_event_endpoint(
    slug: str,
    payload: ParticipantRegistrationCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> RegistrationConfirmationResponse:
    """Register a participant for a published event and schedule confirmation email."""
    result = register_participant(db=db, slug=slug, payload=payload)
    confirmation = result.confirmation

    background_tasks.add_task(
        send_registration_confirmation_email,
        to_email=confirmation.participant_email,
        participant_name=confirmation.participant_name,
        event_name=confirmation.event_name,
        registration_id=result.registration_id,
        registration_code=confirmation.registration_code,
        ticket_category_name=confirmation.ticket_category_name,
        event_start_at=result.event_start_at,
        event_venue=result.event_venue,
    )
    return confirmation
