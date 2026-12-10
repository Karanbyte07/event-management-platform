from typing import TYPE_CHECKING, Any

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.registration import Registration


class RegistrationAnswer(Base):
    __tablename__ = "registration_answers"
    __table_args__ = (
        UniqueConstraint(
            "registration_id",
            "field_key",
            name="uq_registration_answers_registration_id_field_key",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    registration_id: Mapped[int] = mapped_column(
        ForeignKey("registrations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    field_key: Mapped[str] = mapped_column(String(100), nullable=False)
    field_label: Mapped[str] = mapped_column(String(200), nullable=False)
    answer_json: Mapped[Any] = mapped_column(JSONB, nullable=False)

    registration: Mapped["Registration"] = relationship(back_populates="answers")
