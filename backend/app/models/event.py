
from datetime import datetime, timezone

from sqlalchemy import (
    String, Text, DateTime, ForeignKey,
    Integer, Boolean
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    organization_id: Mapped[int] = mapped_column(
        ForeignKey("organizations.id"),
        nullable=False,
        index=True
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
        String(20), default="offline", nullable=False
    )

    organizer_name: Mapped[str] = mapped_column(
        String(150), nullable=False
    )

    contact_email: Mapped[str] = mapped_column(
        String(255), nullable=False
    )

    contact_phone: Mapped[str] = mapped_column(
        String(30), nullable=False
    )

    banner_url: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )

    logo_url: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(20), default="draft", nullable=False
    )

    registration_open: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False
    )

    max_registrations: Mapped[int | None] = mapped_column(
        Integer, nullable=True
    )

    registration_start_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    registration_end_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc)
    )

    organization: Mapped["Organization"] = relationship(
        back_populates="events"
    )
