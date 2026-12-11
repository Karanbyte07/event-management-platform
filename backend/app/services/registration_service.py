import csv
from dataclasses import dataclass
from datetime import date, datetime
import io
import math
import re
import secrets
from typing import Any

from email_validator import EmailNotValidError, validate_email
from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.event import Event
from app.models.landing_page import LandingPage
from app.models.registration import Registration
from app.models.registration_answer import RegistrationAnswer
from app.models.registration_form import RegistrationForm
from app.models.ticket_category import TicketCategory
from app.schemas.landing_page import ThemeConfig
from app.schemas.registration import (
    ParticipantAnswerItem,
    ParticipantDetailResponse,
    ParticipantListItem,
    ParticipantListResponse,
    ParticipantRegistrationCreate,
    PublicEventDetailResponse,
    PublicEventInfo,
    PublicLandingPage,
    PublicLandingSection,
    PublicRegistrationForm,
    PublicRegistrationStatus,
    PublicTicketCategory,
    RegistrationConfirmationResponse,
)
from app.schemas.registration_form import (
    RESERVED_PARTICIPANT_KEYS,
    RegistrationFieldDefinition,
)
from app.services.event_service import get_organization_event
from app.services.ticket_service import (
    compute_event_availability,
    lock_and_validate_registration_capacity,
)

_PHONE_PATTERN = re.compile(r"^\+?[0-9\s\-().]{7,30}$")
_MAX_CODE_GENERATION_ATTEMPTS = 5


@dataclass(frozen=True)
class ValidatedRegistrationAnswers:
    """Validated participant identity fields and custom form answers."""

    full_name: str
    email: str
    phone: str | None
    custom_answers: list[tuple[RegistrationFieldDefinition, Any]]


@dataclass(frozen=True)
class RegistrationSubmissionResult:
    """Committed registration confirmation plus metadata needed for email delivery."""

    confirmation: RegistrationConfirmationResponse
    event_start_at: datetime
    event_venue: str
    registration_id: int


def _validation_error(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail=detail,
    )


def _validate_email_value(value: Any, field_name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise _validation_error(f"Field '{field_name}' must be a valid email address.")
    cleaned = value.strip()
    if len(cleaned) > 255:
        raise _validation_error(f"Field '{field_name}' exceeds maximum length of 255.")
    try:
        info = validate_email(cleaned, check_deliverability=False)
    except EmailNotValidError as exc:
        raise _validation_error(f"Field '{field_name}' is not a valid email: {exc}")
    return info.normalized.lower()


def _validate_phone_value(value: Any, field_name: str) -> str:
    if not isinstance(value, str):
        raise _validation_error(f"Field '{field_name}' must be a valid phone string.")
    cleaned = value.strip()
    digit_count = sum(ch.isdigit() for ch in cleaned)
    if (
        not cleaned
        or len(cleaned) > 30
        or not _PHONE_PATTERN.fullmatch(cleaned)
        or not (7 <= digit_count <= 20)
    ):
        raise _validation_error(
            f"Field '{field_name}' must be a valid phone number (7-20 digits)."
        )
    return cleaned


def _validate_custom_field_value(
    field: RegistrationFieldDefinition,
    raw_value: Any,
) -> Any:
    if field.type == "short_text":
        if not isinstance(raw_value, str):
            raise _validation_error(f"Field '{field.key}' must be a text string.")
        cleaned = raw_value.strip()
        if len(cleaned) > 500:
            raise _validation_error(
                f"Field '{field.key}' exceeds maximum length of 500 characters."
            )
        return cleaned

    if field.type == "long_text":
        if not isinstance(raw_value, str):
            raise _validation_error(f"Field '{field.key}' must be a text string.")
        return raw_value.strip()

    if field.type == "email":
        return _validate_email_value(raw_value, field.key)

    if field.type == "phone":
        return _validate_phone_value(raw_value, field.key)

    if field.type == "number":
        if (
            isinstance(raw_value, bool)
            or not isinstance(raw_value, (int, float))
            or not math.isfinite(raw_value)
        ):
            raise _validation_error(f"Field '{field.key}' must be a valid number.")
        return raw_value

    if field.type in ("dropdown", "radio"):
        if not isinstance(raw_value, str):
            raise _validation_error(
                f"Field '{field.key}' must be a string matching one of the allowed options."
            )
        cleaned = raw_value.strip()
        allowed = field.options or []
        if cleaned not in allowed:
            raise _validation_error(
                f"Invalid option '{cleaned}' for field '{field.key}'. Allowed options: {allowed}."
            )
        return cleaned

    if field.type == "checkbox":
        if not isinstance(raw_value, list):
            raise _validation_error(
                f"Field '{field.key}' must be a list of allowed options."
            )
        allowed_set = set(field.options or [])
        cleaned_list: list[str] = []
        seen: set[str] = set()
        for item in raw_value:
            if not isinstance(item, str):
                raise _validation_error(
                    f"Each selection in '{field.key}' must be a string."
                )
            option = item.strip()
            if option not in allowed_set:
                raise _validation_error(
                    f"Invalid checkbox option '{option}' for field '{field.key}'."
                )
            if option not in seen:
                seen.add(option)
                cleaned_list.append(option)
        return cleaned_list

    if field.type == "date":
        if not isinstance(raw_value, str):
            raise _validation_error(
                f"Field '{field.key}' must be an ISO-8601 date string (YYYY-MM-DD)."
            )
        cleaned = raw_value.strip()
        try:
            parsed = date.fromisoformat(cleaned)
        except ValueError:
            raise _validation_error(
                f"Field '{field.key}' must be a valid ISO date (YYYY-MM-DD)."
            )
        return parsed.isoformat()

    raise _validation_error(f"Unsupported field type '{field.type}'.")


def validate_registration_answers(
    form_fields_json: list[dict[str, Any]],
    answers: dict[str, Any],
) -> ValidatedRegistrationAnswers:
    """Validate participant standard fields and custom form answers against fields_json."""
    if not isinstance(answers, dict):
        raise _validation_error("answers must be a JSON object.")

    if not isinstance(form_fields_json, list):
        raise _validation_error("Registration form schema is invalid.")

    try:
        field_defs = [
            RegistrationFieldDefinition.model_validate(item)
            for item in form_fields_json
        ]
    except ValidationError as exc:
        raise _validation_error(
            f"Registration form schema mismatch: {exc.errors()[0]['msg']}"
        )

    if any(field.key in RESERVED_PARTICIPANT_KEYS for field in field_defs):
        raise _validation_error(
            "Registration form schema mismatch: reserved keys cannot appear in fields_json."
        )

    # Validate reserved standard participant identity fields mapped to Registration columns
    raw_full_name = answers.get("full_name")
    if not isinstance(raw_full_name, str) or not raw_full_name.strip():
        raise _validation_error("Field 'full_name' is required and cannot be empty.")
    full_name = raw_full_name.strip()
    if len(full_name) > 150:
        raise _validation_error("Field 'full_name' exceeds maximum length of 150.")

    if "email" not in answers or answers.get("email") is None:
        raise _validation_error("Field 'email' is required.")
    email = _validate_email_value(answers.get("email"), "email")

    raw_phone = answers.get("phone")
    if raw_phone is None or (isinstance(raw_phone, str) and not raw_phone.strip()):
        phone: str | None = None
    else:
        phone = _validate_phone_value(raw_phone, "phone")

    allowed_keys = RESERVED_PARTICIPANT_KEYS | {field.key for field in field_defs}
    unknown_keys = sorted(set(answers.keys()) - allowed_keys)
    if unknown_keys:
        raise _validation_error(
            f"Unknown form field(s) submitted: {', '.join(unknown_keys)}."
        )

    custom_answers: list[tuple[RegistrationFieldDefinition, Any]] = []
    for field in field_defs:
        raw_value = answers.get(field.key)
        is_empty = (
            raw_value is None
            or (isinstance(raw_value, str) and not raw_value.strip())
            or (
                field.type == "checkbox"
                and isinstance(raw_value, list)
                and len(raw_value) == 0
            )
        )
        if is_empty:
            if field.required:
                raise _validation_error(
                    f"Required field '{field.key}' ({field.label}) cannot be empty."
                )
            continue

        validated_value = _validate_custom_field_value(field, raw_value)
        custom_answers.append((field, validated_value))

    return ValidatedRegistrationAnswers(
        full_name=full_name,
        email=email,
        phone=phone,
        custom_answers=custom_answers,
    )


def _generate_registration_code() -> str:
    return f"REG-{secrets.token_hex(5).upper()}"


def get_public_event_by_slug(
    db: Session,
    slug: str,
) -> PublicEventDetailResponse:
    """Retrieve a published event, visible landing page, active form, and ticket availability."""
    event = db.scalar(
        select(Event).where(Event.slug == slug, Event.status == "published")
    )
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found.",
        )

    page = db.scalar(
        select(LandingPage)
        .options(selectinload(LandingPage.sections))
        .where(LandingPage.event_id == event.id)
    )
    if page is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event landing page not found.",
        )

    visible_sections = [
        PublicLandingSection.model_validate(section)
        for section in sorted(page.sections, key=lambda s: (s.sort_order, s.id))
        if section.is_visible
    ]
    theme = ThemeConfig.model_validate(
        {**ThemeConfig().model_dump(), **(page.theme_json or {})}
    )
    public_page = PublicLandingPage(
        template_name=page.template_name,
        page_title=page.page_title,
        tagline=page.tagline,
        theme_json=theme,
        sections=visible_sections,
    )

    form = db.scalar(
        select(RegistrationForm).where(RegistrationForm.event_id == event.id)
    )
    public_form = (
        PublicRegistrationForm.model_validate(form)
        if form is not None and form.is_active
        else None
    )

    availability = compute_event_availability(db, event=event)
    active_tickets = [
        PublicTicketCategory(
            id=ticket.ticket_category_id,
            name=ticket.name,
            description=ticket.description,
            quantity=ticket.quantity,
            registered_count=ticket.registered_count,
            remaining_seats=ticket.effective_remaining,
            is_available=ticket.is_available,
        )
        for ticket in availability.tickets
        if ticket.is_active
    ]

    can_register = True
    unavailable_reason: str | None = availability.unavailable_reason
    if public_form is None:
        can_register = False
        unavailable_reason = unavailable_reason or "registration_form_unavailable"
    elif not active_tickets:
        can_register = False
        unavailable_reason = unavailable_reason or "no_active_tickets"
    elif not availability.is_registration_open:
        can_register = False
    elif not any(ticket.is_available for ticket in active_tickets):
        can_register = False
        unavailable_reason = "ticket_category_sold_out"

    return PublicEventDetailResponse(
        event=PublicEventInfo.model_validate(event),
        landing_page=public_page,
        registration_form=public_form,
        tickets=active_tickets,
        registration_status=PublicRegistrationStatus(
            can_register=can_register,
            unavailable_reason=unavailable_reason,
            event_remaining=availability.event_remaining,
        ),
    )


def register_participant(
    db: Session,
    slug: str,
    payload: ParticipantRegistrationCreate,
) -> RegistrationSubmissionResult:
    """Atomically validate, lock rows, verify capacity, and save participant registration."""
    event = db.scalar(
        select(Event).where(Event.slug == slug).with_for_update()
    )
    if event is None or event.status != "published":
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published event not found.",
        )

    form = db.scalar(
        select(RegistrationForm).where(RegistrationForm.event_id == event.id)
    )
    if form is None or not form.is_active:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Registration form is not active for this event.",
        )

    try:
        validated = validate_registration_answers(form.fields_json, payload.answers)
        locked_event, locked_ticket = lock_and_validate_registration_capacity(
            db,
            event_id=event.id,
            ticket_category_id=payload.ticket_category_id,
        )

        registration: Registration | None = None
        for attempt in range(_MAX_CODE_GENERATION_ATTEMPTS):
            code = _generate_registration_code()
            candidate = Registration(
                event_id=locked_event.id,
                ticket_category_id=locked_ticket.id,
                registration_code=code,
                full_name=validated.full_name,
                email=validated.email,
                phone=validated.phone,
                status="confirmed",
            )
            try:
                with db.begin_nested():
                    db.add(candidate)
                    db.flush()
                registration = candidate
                break
            except IntegrityError as exc:
                err_msg = str(exc.orig).lower() if exc.orig else ""
                is_code_collision = "registration_code" in err_msg
                if is_code_collision and attempt < _MAX_CODE_GENERATION_ATTEMPTS - 1:
                    continue
                raise

        if registration is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Could not generate a unique registration code.",
            )

        for field_def, cleaned_value in validated.custom_answers:
            db.add(
                RegistrationAnswer(
                    registration_id=registration.id,
                    field_key=field_def.key,
                    field_label=field_def.label,
                    answer_json=cleaned_value,
                )
            )

        db.commit()
        db.refresh(registration)
    except Exception:
        db.rollback()
        raise

    confirmation = RegistrationConfirmationResponse(
        registration_code=registration.registration_code,
        event_name=locked_event.name,
        ticket_category_name=locked_ticket.name,
        participant_name=registration.full_name,
        participant_email=registration.email,
        registered_at=registration.created_at,
    )
    return RegistrationSubmissionResult(
        confirmation=confirmation,
        event_start_at=locked_event.start_at,
        event_venue=locked_event.venue,
        registration_id=registration.id,
    )


_FORMULA_TRIGGER_CHARS = ("=", "+", "-", "@", "\t", "\r")


def _escape_like_pattern(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def sanitize_csv_cell(value: Any) -> str:
    """Format a cell value for CSV and neutralize spreadsheet formula injection."""
    if value is None:
        return ""
    if isinstance(value, list):
        text = ", ".join(str(item) for item in value)
    elif isinstance(value, datetime):
        text = value.isoformat()
    else:
        text = str(value)

    stripped = text.lstrip(" \n")
    if text.startswith(_FORMULA_TRIGGER_CHARS) or (
        stripped and stripped[0] in _FORMULA_TRIGGER_CHARS
    ):
        return "'" + text
    return text


def _build_registration_filters(
    *,
    event_id: int,
    search: str | None = None,
    ticket_category_id: int | None = None,
    registered_from: datetime | None = None,
    registered_to: datetime | None = None,
) -> list[Any]:
    if (
        registered_from is not None
        and registered_to is not None
        and registered_from > registered_to
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="registered_from cannot be later than registered_to.",
        )

    filters: list[Any] = [Registration.event_id == event_id]
    if search is not None and search.strip():
        pattern = f"%{_escape_like_pattern(search.strip())}%"
        filters.append(
            or_(
                Registration.full_name.ilike(pattern, escape="\\"),
                Registration.email.ilike(pattern, escape="\\"),
                Registration.phone.ilike(pattern, escape="\\"),
            )
        )
    if ticket_category_id is not None:
        filters.append(Registration.ticket_category_id == ticket_category_id)
    if registered_from is not None:
        filters.append(Registration.created_at >= registered_from)
    if registered_to is not None:
        filters.append(Registration.created_at <= registered_to)
    return filters


def list_event_registrations(
    db: Session,
    event_id: int,
    organization_id: int,
    *,
    search: str | None = None,
    ticket_category_id: int | None = None,
    registered_from: datetime | None = None,
    registered_to: datetime | None = None,
    skip: int = 0,
    limit: int = 20,
) -> ParticipantListResponse:
    """List paginated participant registrations for an owned event with filters."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    filters = _build_registration_filters(
        event_id=event.id,
        search=search,
        ticket_category_id=ticket_category_id,
        registered_from=registered_from,
        registered_to=registered_to,
    )

    total = db.scalar(select(func.count(Registration.id)).where(*filters)) or 0
    rows = db.execute(
        select(
            Registration.id,
            Registration.registration_code,
            Registration.full_name,
            Registration.email,
            Registration.phone,
            Registration.ticket_category_id,
            TicketCategory.name.label("ticket_category_name"),
            Registration.status,
            Registration.created_at,
        )
        .join(TicketCategory, Registration.ticket_category_id == TicketCategory.id)
        .where(*filters)
        .order_by(Registration.created_at.desc(), Registration.id.desc())
        .offset(skip)
        .limit(limit)
    ).all()

    return ParticipantListResponse(
        items=[ParticipantListItem.model_validate(row) for row in rows],
        total=total,
        skip=skip,
        limit=limit,
    )


def get_event_registration_detail(
    db: Session,
    event_id: int,
    registration_id: int,
    organization_id: int,
) -> ParticipantDetailResponse:
    """Return full details and custom answers for an event's participant registration."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    registration = db.scalar(
        select(Registration)
        .options(
            joinedload(Registration.ticket_category),
            selectinload(Registration.answers),
        )
        .where(
            Registration.id == registration_id,
            Registration.event_id == event.id,
        )
    )
    if registration is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registration not found for this event.",
        )

    answers = [
        ParticipantAnswerItem(
            field_key=ans.field_key,
            field_label=ans.field_label,
            answer_value=ans.answer_json,
        )
        for ans in sorted(registration.answers, key=lambda a: a.id)
    ]

    return ParticipantDetailResponse(
        id=registration.id,
        registration_code=registration.registration_code,
        full_name=registration.full_name,
        email=registration.email,
        phone=registration.phone,
        status=registration.status,
        created_at=registration.created_at,
        event=PublicEventInfo.model_validate(event),
        ticket_category_id=registration.ticket_category_id,
        ticket_category_name=registration.ticket_category.name,
        answers=answers,
    )


def export_event_registrations_csv(
    db: Session,
    event_id: int,
    organization_id: int,
    *,
    search: str | None = None,
    ticket_category_id: int | None = None,
    registered_from: datetime | None = None,
    registered_to: datetime | None = None,
    limit: int = 5000,
) -> tuple[str, str]:
    """Generate formula-safe CSV content and filename for matching event registrations."""
    event = get_organization_event(
        db, event_id=event_id, organization_id=organization_id
    )
    filters = _build_registration_filters(
        event_id=event.id,
        search=search,
        ticket_category_id=ticket_category_id,
        registered_from=registered_from,
        registered_to=registered_to,
    )

    registrations = list(
        db.scalars(
            select(Registration)
            .options(
                joinedload(Registration.ticket_category),
                selectinload(Registration.answers),
            )
            .where(*filters)
            .order_by(Registration.created_at.desc(), Registration.id.desc())
            .limit(limit)
        ).all()
    )

    # Preserve current form field order first, then append any historical custom answer keys.
    form = db.scalar(
        select(RegistrationForm).where(RegistrationForm.event_id == event.id)
    )
    custom_labels_by_key: dict[str, str] = {}
    if form is not None and isinstance(form.fields_json, list):
        for item in form.fields_json:
            key = item.get("key")
            label = item.get("label") or key
            if isinstance(key, str) and key not in custom_labels_by_key:
                custom_labels_by_key[key] = str(label)

    historical_labels: dict[str, str] = {}
    for reg in registrations:
        for ans in reg.answers:
            if ans.field_key not in custom_labels_by_key and ans.field_key not in historical_labels:
                historical_labels[ans.field_key] = ans.field_label

    for key in sorted(historical_labels.keys()):
        custom_labels_by_key[key] = historical_labels[key]

    ordered_custom_keys = list(custom_labels_by_key.keys())
    custom_headers = [
        sanitize_csv_cell(f"{custom_labels_by_key[key]} ({key})")
        for key in ordered_custom_keys
    ]

    standard_headers = [
        "Registration ID",
        "Registration Code",
        "Participant Name",
        "Email",
        "Phone",
        "Ticket Category",
        "Registration Status",
        "Registration Date",
    ]

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(standard_headers + custom_headers)

    for reg in registrations:
        answers_map = {ans.field_key: ans.answer_json for ans in reg.answers}
        row = [
            sanitize_csv_cell(reg.id),
            sanitize_csv_cell(reg.registration_code),
            sanitize_csv_cell(reg.full_name),
            sanitize_csv_cell(reg.email),
            sanitize_csv_cell(reg.phone),
            sanitize_csv_cell(reg.ticket_category.name),
            sanitize_csv_cell(reg.status),
            sanitize_csv_cell(reg.created_at),
        ]
        for key in ordered_custom_keys:
            row.append(sanitize_csv_cell(answers_map.get(key)))
        writer.writerow(row)

    filename = f"{event.slug}-registrations.csv"
    return buffer.getvalue(), filename
