from fastapi import APIRouter, Body, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.dependencies.auth import get_current_organization
from app.models.landing_page import LandingPage, LandingSection
from app.models.organization import Organization
from app.schemas.landing_page import (
    LandingPageCreate,
    LandingPagePreviewResponse,
    LandingPageResponse,
    LandingPageUpdate,
    LandingSectionCreate,
    LandingSectionDeleteResponse,
    LandingSectionReorder,
    LandingSectionResponse,
    LandingSectionUpdate,
)
from app.services.landing_page_service import (
    add_section,
    create_landing_page,
    delete_section,
    get_landing_page,
    get_landing_page_preview,
    reorder_sections,
    update_landing_page,
    update_section,
)

router = APIRouter(
    prefix="/api/events/{event_id}/landing-page",
    tags=["Landing Pages"],
)


@router.post(
    "",
    response_model=LandingPageResponse,
    status_code=status.HTTP_201_CREATED,
)
def initialize_landing_page_endpoint(
    event_id: int,
    payload: LandingPageCreate = Body(default_factory=LandingPageCreate),
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingPage:
    """Initialize a landing page using the default template for an owned event."""
    return create_landing_page(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.get(
    "",
    response_model=LandingPageResponse,
    status_code=status.HTTP_200_OK,
)
def get_landing_page_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingPage:
    """Retrieve the landing page and its ordered sections for an owned event."""
    return get_landing_page(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.patch(
    "",
    response_model=LandingPageResponse,
    status_code=status.HTTP_200_OK,
)
def update_landing_page_endpoint(
    event_id: int,
    payload: LandingPageUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingPage:
    """Update landing page title, tagline, template, and theme settings."""
    return update_landing_page(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.get(
    "/preview",
    response_model=LandingPagePreviewResponse,
    status_code=status.HTTP_200_OK,
)
def preview_landing_page_endpoint(
    event_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingPagePreviewResponse:
    """Return a private preview of the landing page for draft or published events."""
    return get_landing_page_preview(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
    )


@router.post(
    "/sections",
    response_model=LandingSectionResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_landing_section_endpoint(
    event_id: int,
    payload: LandingSectionCreate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingSection:
    """Add a new configurable section to the event's landing page."""
    return add_section(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.put(
    "/sections/reorder",
    response_model=list[LandingSectionResponse],
    status_code=status.HTTP_200_OK,
)
def reorder_landing_sections_endpoint(
    event_id: int,
    payload: LandingSectionReorder,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> list[LandingSection]:
    """Reorder all sections on the event's landing page atomically."""
    return reorder_sections(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        payload=payload,
    )


@router.patch(
    "/sections/{section_id}",
    response_model=LandingSectionResponse,
    status_code=status.HTTP_200_OK,
)
def update_landing_section_endpoint(
    event_id: int,
    section_id: int,
    payload: LandingSectionUpdate,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingSection:
    """Update an existing landing page section."""
    return update_section(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        section_id=section_id,
        payload=payload,
    )


@router.delete(
    "/sections/{section_id}",
    response_model=LandingSectionDeleteResponse,
    status_code=status.HTTP_200_OK,
)
def delete_landing_section_endpoint(
    event_id: int,
    section_id: int,
    current_organization: Organization = Depends(get_current_organization),
    db: Session = Depends(get_db),
) -> LandingSectionDeleteResponse:
    """Delete a section from the event's landing page."""
    return delete_section(
        db=db,
        event_id=event_id,
        organization_id=current_organization.id,
        section_id=section_id,
    )
