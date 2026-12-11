from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models.event import Event
from app.models.landing_page import LandingPage, LandingSection
from app.schemas.event import EventResponse
from app.schemas.landing_page import (
    LandingPageCreate,
    LandingPageInfo,
    LandingPagePreviewResponse,
    LandingPageUpdate,
    LandingSectionCreate,
    LandingSectionDeleteResponse,
    LandingSectionReorder,
    LandingSectionResponse,
    LandingSectionUpdate,
    ThemeConfig,
)
from app.services.event_service import get_organization_event


def _default_template_sections(event: Event) -> list[LandingSection]:
    """Build editable starter sections from the event's saved information."""
    starts_at = event.start_at.strftime("%b %d, %I:%M %p")
    ends_at = event.end_at.strftime("%b %d, %I:%M %p")
    return [
        LandingSection(
            section_type="about",
            title="About the Event",
            content_json={"summary": event.description, "highlights": []},
            sort_order=0,
            is_visible=True,
        ),
        LandingSection(
            section_type="schedule",
            title="Event Schedule",
            content_json={
                "items": [
                    {"time": starts_at, "title": "Event begins", "description": ""},
                    {"time": ends_at, "title": "Event concludes", "description": ""},
                ]
            },
            sort_order=1,
            is_visible=True,
        ),
        LandingSection(
            section_type="speakers",
            title="Speakers",
            content_json={
                "items": [
                    {
                        "name": "Speaker to be announced",
                        "role": "",
                        "bio": "Speaker details will be shared soon.",
                        "photo_url": "",
                    }
                ]
            },
            sort_order=2,
            is_visible=True,
        ),
        LandingSection(
            section_type="sponsors",
            title="Sponsors",
            content_json={
                "items": [{"name": "Sponsor announcements coming soon."}]
            },
            sort_order=3,
            is_visible=True,
        ),
        LandingSection(
            section_type="venue",
            title="Venue",
            content_json={
                "venue_name": event.venue,
                "address": event.venue,
                "details": f"Event mode: {event.mode}.",
                "map_url": "",
            },
            sort_order=4,
            is_visible=True,
        ),
        LandingSection(
            section_type="faqs",
            title="Frequently Asked Questions",
            content_json={
                "items": [
                    {
                        "question": "How do I register?",
                        "answer": (
                            "Use the registration form on this page. "
                            "Registration depends on ticket availability."
                        ),
                    }
                ]
            },
            sort_order=5,
            is_visible=True,
        ),
        LandingSection(
            section_type="contact",
            title="Contact the Organizers",
            content_json={
                "heading": "Questions about this event?",
                "email": event.contact_email,
                "phone": event.contact_phone,
                "additional_info": "",
            },
            sort_order=6,
            is_visible=True,
        ),
    ]


def _get_page_for_event(db: Session, event_id: int) -> LandingPage:
    page = db.scalar(
        select(LandingPage)
        .options(selectinload(LandingPage.sections))
        .where(LandingPage.event_id == event_id)
    )
    if page is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Landing page not found for this event.",
        )
    return page


def _get_ordered_sections(db: Session, page_id: int) -> list[LandingSection]:
    return list(
        db.scalars(
            select(LandingSection)
            .where(LandingSection.page_id == page_id)
            .order_by(LandingSection.sort_order.asc(), LandingSection.id.asc())
        ).all()
    )


def _get_section_for_page(
    db: Session,
    page_id: int,
    section_id: int,
) -> LandingSection:
    section = db.scalar(
        select(LandingSection).where(
            LandingSection.id == section_id,
            LandingSection.page_id == page_id,
        )
    )
    if section is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Landing section not found for this event's landing page.",
        )
    return section


def create_landing_page(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: LandingPageCreate,
) -> LandingPage:
    """Initialize a single landing page for an organization-owned event."""
    event: Event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )

    existing = db.scalar(
        select(LandingPage.id).where(LandingPage.event_id == event.id)
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Landing page already exists for this event.",
        )

    page = LandingPage(
        event_id=event.id,
        template_name=payload.template_name,
        page_title=payload.page_title or event.name,
        tagline=payload.tagline,
        theme_json=payload.theme_json.model_dump(),
    )
    page.sections = _default_template_sections(event)
    db.add(page)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Landing page already exists for this event.",
        )

    return _get_page_for_event(db, event.id)


def get_landing_page(
    db: Session,
    event_id: int,
    organization_id: int,
) -> LandingPage:
    """Retrieve the landing page and ordered sections for an owned event."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    return _get_page_for_event(db, event.id)


def update_landing_page(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: LandingPageUpdate,
) -> LandingPage:
    """Partially update landing page metadata and theme configuration."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    page = _get_page_for_event(db, event.id)

    updates = payload.model_dump(exclude_unset=True)
    if "theme_json" in updates:
        theme_updates = payload.theme_json.model_dump(exclude_unset=True)  # type: ignore[union-attr]
        merged_theme = {
            **ThemeConfig().model_dump(),
            **(page.theme_json or {}),
            **theme_updates,
        }
        page.theme_json = ThemeConfig.model_validate(merged_theme).model_dump()
        updates.pop("theme_json")

    for field_name, value in updates.items():
        setattr(page, field_name, value)

    db.commit()
    return _get_page_for_event(db, event.id)


def add_section(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: LandingSectionCreate,
) -> LandingSection:
    """Append a new configurable section to an event's landing page."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    page = _get_page_for_event(db, event.id)

    max_order = db.scalar(
        select(func.coalesce(func.max(LandingSection.sort_order), -1)).where(
            LandingSection.page_id == page.id
        )
    )
    next_order = (max_order if max_order is not None else -1) + 1

    section = LandingSection(
        page_id=page.id,
        section_type=payload.section_type,
        title=payload.title,
        content_json=payload.content_json,
        sort_order=next_order,
        is_visible=payload.is_visible,
    )
    db.add(section)
    db.commit()
    db.refresh(section)
    return section


def update_section(
    db: Session,
    event_id: int,
    organization_id: int,
    section_id: int,
    payload: LandingSectionUpdate,
) -> LandingSection:
    """Partially update an existing section belonging to the event's landing page."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    page = _get_page_for_event(db, event.id)
    section = _get_section_for_page(db, page_id=page.id, section_id=section_id)

    updates = payload.model_dump(exclude_unset=True)
    for field_name, value in updates.items():
        setattr(section, field_name, value)

    db.commit()
    db.refresh(section)
    return section


def delete_section(
    db: Session,
    event_id: int,
    organization_id: int,
    section_id: int,
) -> LandingSectionDeleteResponse:
    """Delete a landing section and compact remaining sort orders atomically."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    page = _get_page_for_event(db, event.id)
    section = _get_section_for_page(db, page_id=page.id, section_id=section_id)

    db.delete(section)
    db.flush()

    remaining = _get_ordered_sections(db, page.id)
    for index, item in enumerate(remaining):
        item.sort_order = index

    db.commit()
    return LandingSectionDeleteResponse(
        message="Landing section deleted successfully.",
        deleted_section_id=section_id,
    )


def reorder_sections(
    db: Session,
    event_id: int,
    organization_id: int,
    payload: LandingSectionReorder,
) -> list[LandingSection]:
    """Atomically reorder all sections of an event's landing page."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    page = _get_page_for_event(db, event.id)
    existing_sections = _get_ordered_sections(db, page.id)
    sections_by_id = {section.id: section for section in existing_sections}

    requested_ids = payload.section_ids
    foreign_or_missing = [
        section_id
        for section_id in requested_ids
        if section_id not in sections_by_id
    ]
    if foreign_or_missing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more section IDs do not belong to this event's landing page.",
        )

    if len(requested_ids) != len(sections_by_id):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="section_ids must include every section on this landing page.",
        )

    for index, section_id in enumerate(requested_ids):
        sections_by_id[section_id].sort_order = index

    db.commit()
    return _get_ordered_sections(db, page.id)


def get_landing_page_preview(
    db: Session,
    event_id: int,
    organization_id: int,
) -> LandingPagePreviewResponse:
    """Return private preview for an organization-owned event (including draft events)."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    page = _get_page_for_event(db, event.id)
    visible_sections = [
        LandingSectionResponse.model_validate(section)
        for section in sorted(page.sections, key=lambda s: (s.sort_order, s.id))
        if section.is_visible
    ]
    theme = ThemeConfig.model_validate(
        {**ThemeConfig().model_dump(), **(page.theme_json or {})}
    )

    return LandingPagePreviewResponse(
        event=EventResponse.model_validate(event),
        landing_page=LandingPageInfo.model_validate(page),
        theme=theme,
        sections=visible_sections,
    )
