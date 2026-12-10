
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.landing_page import LandingPage
    from app.models.organization import Organization
    from app.models.registration import Registration
    from app.models.registration_form import RegistrationForm
    from app.models.ticket_category import TicketCategory


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint("end_at > start_at", name="ck_events_end_after_start"),
        CheckConstraint("mode IN ('online', 'offline')", name="ck_events_valid_mode"),
        CheckConstraint(
            "status IN ('draft', 'published', 'cancelled')",
            name="ck_events_valid_status",
        ),
        CheckConstraint(
            "max_registrations IS NULL OR max_registrations > 0",
            name="ck_events_positive_max_registrations",
        ),
        CheckConstraint(
            "registration_start_at IS NULL OR registration_end_at IS NULL OR registration_end_at >= registration_start_at",
            name="ck_events_valid_registration_window",
        ),
        Index("ix_events_org_status", "organization_id", "status"),
        Index("ix_events_org_created_at", "organization_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(
        String(220), unique=True, index=True, nullable=False
    )
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    start_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    end_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    venue: Mapped[str] = mapped_column(String(300), nullable=False)
    mode: Mapped[str] = mapped_column(
        String(20), default="offline", server_default="offline", nullable=False
    )
    organizer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    contact_email: Mapped[str] = mapped_column(String(255), nullable=False)
    contact_phone: Mapped[str] = mapped_column(String(30), nullable=False)
    banner_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(
        String(20), default="draft", server_default="draft", nullable=False
    )
    registration_open: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true"), nullable=False
    )
    max_registrations: Mapped[int | None] = mapped_column(Integer, nullable=True)
    registration_start_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    registration_end_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    organization: Mapped["Organization"] = relationship(
        back_populates="events"
    )
    landing_page: Mapped["LandingPage | None"] = relationship(
        back_populates="event",
        uselist=False,
        cascade="all, delete-orphan",
    )
    registration_form: Mapped["RegistrationForm | None"] = relationship(
        back_populates="event",
        uselist=False,
        cascade="all, delete-orphan",
    )
    ticket_categories: Mapped[list["TicketCategory"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
    )
    registrations: Mapped[list["Registration"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
    )
