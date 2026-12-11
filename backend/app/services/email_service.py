from dataclasses import dataclass
from datetime import datetime
from email.message import EmailMessage
import logging
import smtplib

from app.core.config import settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class EmailDeliveryResult:
    """Outcome of a confirmation email delivery attempt."""

    sent: bool
    status: str


def is_smtp_configured() -> bool:
    """Return True only when required SMTP host and sender settings are present."""
    return bool(
        settings.SMTP_HOST
        and settings.SMTP_HOST.strip()
        and settings.SMTP_FROM_EMAIL
        and settings.SMTP_FROM_EMAIL.strip()
    )


def send_registration_confirmation_email(
    *,
    to_email: str,
    participant_name: str,
    event_name: str,
    registration_id: int,
    registration_code: str,
    ticket_category_name: str,
    event_start_at: datetime,
    event_venue: str,
) -> EmailDeliveryResult:
    """Send a participant confirmation email after registration commit.

    Never raises or logs SMTP credentials if SMTP is unconfigured or fails.
    """
    if not is_smtp_configured():
        logger.warning(
            "SMTP is not configured; confirmation email not sent for registration %s.",
            registration_code,
        )
        return EmailDeliveryResult(sent=False, status="not_configured")

    smtp_host = settings.SMTP_HOST.strip()  # type: ignore[union-attr]
    from_email = settings.SMTP_FROM_EMAIL.strip()  # type: ignore[union-attr]

    message = EmailMessage()
    message["Subject"] = (
        f"Registration Confirmed: {event_name} ({registration_code})"
    )
    message["From"] = from_email
    message["To"] = to_email
    message.set_content(
        (
            f"Hello {participant_name},\n\n"
            f"Your registration for {event_name} is confirmed!\n\n"
            f"Registration ID: {registration_id}\n"
            f"Registration Code: {registration_code}\n"
            f"Ticket Category: {ticket_category_name}\n"
            f"Event Date: {event_start_at.isoformat()}\n"
            f"Venue: {event_venue}\n\n"
            "Thank you for registering."
        )
    )

    try:
        with smtplib.SMTP(smtp_host, settings.SMTP_PORT, timeout=10) as client:
            if settings.SMTP_USE_TLS:
                client.starttls()
            if settings.SMTP_USERNAME and settings.SMTP_PASSWORD is not None:
                client.login(
                    settings.SMTP_USERNAME,
                    settings.SMTP_PASSWORD.get_secret_value(),
                )
            client.send_message(message)
        return EmailDeliveryResult(sent=True, status="sent")
    except Exception as exc:
        logger.error(
            "Failed to send confirmation email for registration %s (%s).",
            registration_code,
            type(exc).__name__,
        )
        return EmailDeliveryResult(sent=False, status="failed")
