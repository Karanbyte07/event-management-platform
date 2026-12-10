from datetime import datetime, timezone

from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.registration import Registration
from app.models.ticket_category import TicketCategory
from app.services.event_service import NON_COUNTING_REGISTRATION_STATUS
from app.schemas.dashboard import (
    DashboardEventItem,
    DashboardPastEventItem,
    DashboardRegistrationItem,
    DashboardStats,
    DashboardSummaryResponse,
)


def _get_dashboard_stats(
    db: Session,
    organization_id: int,
    now: datetime,
) -> DashboardStats:
    event_counts = db.execute(
        select(
            func.count(Event.id).label("total_events"),
            func.count(
                case(
                    (and_(Event.status == "published", Event.end_at >= now), Event.id),
                )
            ).label("active_events"),
        ).where(Event.organization_id == organization_id)
    ).one()

    total_registrations = (
        db.scalar(
            select(func.count(Registration.id))
            .join(Event, Registration.event_id == Event.id)
            .where(
                Event.organization_id == organization_id,
                Registration.status != NON_COUNTING_REGISTRATION_STATUS,
            )
        )
        or 0
    )

    return DashboardStats(
        total_events=event_counts.total_events or 0,
        active_events=event_counts.active_events or 0,
        total_registrations=total_registrations,
    )


def _get_upcoming_events(
    db: Session,
    organization_id: int,
    now: datetime,
    limit: int,
) -> list[DashboardEventItem]:
    rows = db.execute(
        select(
            Event.id,
            Event.name,
            Event.slug,
            Event.category,
            Event.start_at,
            Event.end_at,
            Event.venue,
            Event.status,
            Event.banner_url,
        )
        .where(
            Event.organization_id == organization_id,
            Event.start_at > now,
            Event.status != "cancelled",
        )
        .order_by(Event.start_at.asc(), Event.id.asc())
        .limit(limit)
    ).all()
    return [DashboardEventItem.model_validate(row) for row in rows]


def _get_past_events(
    db: Session,
    organization_id: int,
    now: datetime,
    limit: int,
) -> list[DashboardPastEventItem]:
    rows = db.execute(
        select(
            Event.id,
            Event.name,
            Event.slug,
            Event.start_at,
            Event.end_at,
            Event.status,
        )
        .where(
            Event.organization_id == organization_id,
            Event.end_at < now,
        )
        .order_by(Event.end_at.desc(), Event.id.desc())
        .limit(limit)
    ).all()
    return [DashboardPastEventItem.model_validate(row) for row in rows]


def _get_recent_registrations(
    db: Session,
    organization_id: int,
    limit: int,
) -> list[DashboardRegistrationItem]:
    rows = db.execute(
        select(
            Registration.id,
            Registration.registration_code,
            Registration.full_name,
            Registration.email,
            Registration.phone,
            Registration.created_at,
            Event.id.label("event_id"),
            Event.name.label("event_name"),
            TicketCategory.id.label("ticket_category_id"),
            TicketCategory.name.label("ticket_category_name"),
        )
        .join(Event, Registration.event_id == Event.id)
        .join(TicketCategory, Registration.ticket_category_id == TicketCategory.id)
        .where(Event.organization_id == organization_id)
        .order_by(Registration.created_at.desc(), Registration.id.desc())
        .limit(limit)
    ).all()
    return [DashboardRegistrationItem.model_validate(row) for row in rows]


def get_dashboard_summary(
    db: Session,
    organization_id: int,
    *,
    upcoming_limit: int = 5,
    past_limit: int = 5,
    registrations_limit: int = 5,
) -> DashboardSummaryResponse:
    """Compute organization-scoped dashboard stats, events, and recent registrations."""
    now = datetime.now(timezone.utc)
    return DashboardSummaryResponse(
        stats=_get_dashboard_stats(db, organization_id, now),
        upcoming_events=_get_upcoming_events(db, organization_id, now, upcoming_limit),
        past_events=_get_past_events(db, organization_id, now, past_limit),
        recent_registrations=_get_recent_registrations(
            db, organization_id, registrations_limit
        ),
    )
