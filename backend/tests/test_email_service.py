from datetime import datetime, timezone
import os
import unittest
from unittest.mock import patch

from pydantic import SecretStr

from app.core.config import Settings
from app.services.email_service import send_registration_confirmation_email


class TestRegistrationConfirmationEmail(unittest.TestCase):
    def test_configured_smtp_sends_registration_details_and_authenticates(self) -> None:
        with (
            patch("app.services.email_service.smtplib.SMTP") as smtp_client,
            patch("app.services.email_service.settings.SMTP_HOST", "smtp.test.invalid"),
            patch("app.services.email_service.settings.SMTP_PORT", 2525),
            patch("app.services.email_service.settings.SMTP_USERNAME", "qa-user"),
            patch(
                "app.services.email_service.settings.SMTP_PASSWORD",
                SecretStr("qa-only-password"),
            ),
            patch("app.services.email_service.settings.SMTP_FROM_EMAIL", "events@example.test"),
            patch("app.services.email_service.settings.SMTP_USE_TLS", True),
        ):
            result = send_registration_confirmation_email(
                to_email="attendee@example.test",
                participant_name="QA Attendee",
                event_name="QA Event",
                registration_id=123,
                registration_code="REG-QA123",
                ticket_category_name="General",
                event_start_at=datetime(2027, 3, 15, 10, 0, tzinfo=timezone.utc),
                event_venue="QA Hall",
            )

        client = smtp_client.return_value.__enter__.return_value
        self.assertTrue(result.sent)
        self.assertEqual(result.status, "sent")
        smtp_client.assert_called_once_with("smtp.test.invalid", 2525, timeout=10)
        client.starttls.assert_called_once_with()
        client.login.assert_called_once_with("qa-user", "qa-only-password")
        client.send_message.assert_called_once()
        message = client.send_message.call_args.args[0]
        self.assertEqual(message["To"], "attendee@example.test")
        self.assertIn("QA Event", message["Subject"])
        for expected in (
            "QA Attendee",
            "123",
            "REG-QA123",
            "General",
            "2027-03-15T10:00:00+00:00",
            "QA Hall",
        ):
            self.assertIn(expected, message.get_content())

    def test_smtp_failure_is_reported_without_raising(self) -> None:
        with (
            patch("app.services.email_service.settings.SMTP_HOST", "smtp.test.invalid"),
            patch("app.services.email_service.settings.SMTP_FROM_EMAIL", "events@example.test"),
            patch(
                "app.services.email_service.smtplib.SMTP",
                side_effect=OSError("test transport unavailable"),
            ),
        ):
            result = send_registration_confirmation_email(
                to_email="attendee@example.test",
                participant_name="QA Attendee",
                event_name="QA Event",
                registration_id=123,
                registration_code="REG-QA123",
                ticket_category_name="General",
                event_start_at=datetime.now(timezone.utc),
                event_venue="QA Hall",
            )

        self.assertFalse(result.sent)
        self.assertEqual(result.status, "failed")

    def test_unconfigured_smtp_does_not_attempt_delivery(self) -> None:
        with (
            patch("app.services.email_service.settings.SMTP_HOST", ""),
            patch("app.services.email_service.settings.SMTP_FROM_EMAIL", ""),
            patch("app.services.email_service.smtplib.SMTP") as smtp_client,
        ):
            result = send_registration_confirmation_email(
                to_email="attendee@example.test",
                participant_name="QA Attendee",
                event_name="QA Event",
                registration_id=123,
                registration_code="REG-QA123",
                ticket_category_name="General",
                event_start_at=datetime.now(timezone.utc),
                event_venue="QA Hall",
            )

        self.assertFalse(result.sent)
        self.assertEqual(result.status, "not_configured")
        smtp_client.assert_not_called()

    def test_smtp_settings_are_loaded_from_environment_fields(self) -> None:
        smtp_environment = {
            "SMTP_HOST": "smtp.test.invalid",
            "SMTP_PORT": "2525",
            "SMTP_USERNAME": "qa-user",
            "SMTP_PASSWORD": "qa-only-password",
            "SMTP_FROM_EMAIL": "events@example.test",
            "SMTP_USE_TLS": "true",
        }
        with patch.dict(os.environ, smtp_environment):
            settings = Settings(
                _env_file=None,
                DATABASE_URL="postgresql+psycopg://localhost/event_platform_test",
                JWT_SECRET="test-jwt-secret-key-minimum-32-characters",
            )
        self.assertEqual(settings.SMTP_HOST, "smtp.test.invalid")
        self.assertEqual(settings.SMTP_PORT, 2525)
        self.assertEqual(settings.SMTP_USERNAME, "qa-user")
        self.assertEqual(settings.SMTP_PASSWORD.get_secret_value(), "qa-only-password")
        self.assertEqual(settings.SMTP_FROM_EMAIL, "events@example.test")
        self.assertTrue(settings.SMTP_USE_TLS)


if __name__ == "__main__":
    unittest.main()
