from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import time
from typing import Any
import unittest
from unittest.mock import patch
import uuid

import anyio
from pydantic import SecretStr
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.security import create_access_token, hash_password
from app.db.session import SessionLocal, engine, get_db
from app.main import app
from app.models.event import Event
from app.models.landing_page import LandingPage, LandingSection
from app.models.organization import Organization
from app.models.registration import Registration
from app.models.registration_answer import RegistrationAnswer
from app.models.registration_form import RegistrationForm
from app.models.ticket_category import TicketCategory
from app.services.email_service import send_registration_confirmation_email


class ASGIResponse:
    """Minimal HTTP response container for in-process ASGI calls."""

    def __init__(self, status_code: int, headers: dict[str, str], body: bytes) -> None:
        self.status_code = status_code
        self.headers = headers
        self.body = body

    def json(self) -> Any:
        return json.loads(self.body.decode("utf-8"))


def _asgi_request(
    method: str,
    path: str,
    *,
    json_body: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> ASGIResponse:
    body_bytes = (
        json.dumps(json_body).encode("utf-8") if json_body is not None else b""
    )
    raw_headers: list[tuple[bytes, bytes]] = []
    if json_body is not None:
        raw_headers.append((b"content-type", b"application/json"))
    if headers:
        for key, value in headers.items():
            raw_headers.append((key.lower().encode("latin-1"), value.encode("latin-1")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": raw_headers,
        "client": ("127.0.0.1", 50000),
        "server": ("testserver", 80),
    }

    async def _call() -> ASGIResponse:
        sent_messages: list[dict[str, Any]] = []
        request_sent = False

        async def receive() -> dict[str, Any]:
            nonlocal request_sent
            if not request_sent:
                request_sent = True
                return {"type": "http.request", "body": body_bytes, "more_body": False}
            return {"type": "http.disconnect"}

        async def send(message: dict[str, Any]) -> None:
            sent_messages.append(message)

        await app(scope, receive, send)

        start = next(m for m in sent_messages if m["type"] == "http.response.start")
        resp_body = b"".join(
            m.get("body", b"")
            for m in sent_messages
            if m["type"] == "http.response.body"
        )
        resp_headers = {
            k.decode("latin-1").lower(): v.decode("latin-1")
            for k, v in start.get("headers", [])
        }
        return ASGIResponse(start["status"], resp_headers, resp_body)

    return anyio.run(_call)


def _sample_form_fields() -> list[dict[str, Any]]:
    return [
        {
            "key": "college",
            "label": "College Name",
            "type": "short_text",
            "required": True,
        },
        {
            "key": "bio",
            "label": "Bio",
            "type": "long_text",
            "required": False,
        },
        {
            "key": "alt_email",
            "label": "Alternate Email",
            "type": "email",
            "required": False,
        },
        {
            "key": "alt_phone",
            "label": "Alternate Phone",
            "type": "phone",
            "required": False,
        },
        {
            "key": "age",
            "label": "Age",
            "type": "number",
            "required": False,
        },
        {
            "key": "year",
            "label": "Year of Study",
            "type": "dropdown",
            "required": True,
            "options": ["First", "Second", "Third", "Fourth"],
        },
        {
            "key": "meal",
            "label": "Meal Preference",
            "type": "radio",
            "required": True,
            "options": ["Veg", "Non-Veg"],
        },
        {
            "key": "tracks",
            "label": "Tracks",
            "type": "checkbox",
            "required": False,
            "options": ["AI", "Cloud", "Web"],
        },
        {
            "key": "arrival_date",
            "label": "Arrival Date",
            "type": "date",
            "required": False,
        },
    ]


class TestPublishPublicAndRegistrationAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.connection = engine.connect()
        self.transaction = self.connection.begin()
        self.db = Session(
            bind=self.connection,
            join_transaction_mode="create_savepoint",
            autoflush=False,
            autocommit=False,
        )

        def override_get_db():
            yield self.db

        app.dependency_overrides[get_db] = override_get_db

        self.org_a = self._create_org(
            "Org A", f"pub.orga.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.org_b = self._create_org(
            "Org B", f"pub.orgb.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.db.commit()

    def tearDown(self) -> None:
        app.dependency_overrides.clear()
        self.db.close()
        self.transaction.rollback()
        self.connection.close()

    def _create_org(self, name: str, email: str) -> Organization:
        org = Organization(
            name=name,
            email=email,
            phone="9876543210",
            password_hash=hash_password("StrongPassword@123"),
        )
        self.db.add(org)
        self.db.flush()
        return org

    def _auth_header(self, org_id: int) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(subject=str(org_id))}"}

    def _create_draft_event(
        self,
        org_id: int,
        *,
        name: str = "TechFest 2027",
        max_registrations: int | None = 50,
        reg_start: datetime | None = None,
        reg_end: datetime | None = None,
        registration_open: bool = True,
        status: str = "draft",
    ) -> Event:
        now = datetime.now(timezone.utc)
        event = Event(
            organization_id=org_id,
            name=name,
            slug=f"pub-{uuid.uuid4().hex[:10]}",
            description="Annual tech festival",
            category="Technology",
            start_at=now + timedelta(days=10),
            end_at=now + timedelta(days=11),
            venue="Main Auditorium",
            mode="offline",
            organizer_name="Tech Club",
            contact_email="club@example.com",
            contact_phone="9876543210",
            status=status,
            registration_open=registration_open,
            max_registrations=max_registrations,
            registration_start_at=reg_start,
            registration_end_at=reg_end,
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _setup_publishable_event(
        self,
        org_id: int,
        *,
        max_registrations: int | None = 50,
        ticket_qty: int = 10,
    ) -> tuple[Event, TicketCategory, TicketCategory]:
        now = datetime.now(timezone.utc)
        event = self._create_draft_event(
            org_id,
            max_registrations=max_registrations,
            reg_start=now - timedelta(days=1),
            reg_end=now + timedelta(days=5),
        )
        page = LandingPage(
            event_id=event.id,
            template_name="default",
            page_title="TechFest 2027",
            tagline="Innovate",
            theme_json={
                "primary_color": "#2563EB",
                "background_color": "#FFFFFF",
                "text_color": "#111827",
                "font_family": "Inter",
            },
        )
        self.db.add(page)
        self.db.flush()
        self.db.add_all(
            [
                LandingSection(
                    page_id=page.id,
                    section_type="about",
                    title="About",
                    content_json={"summary": "Great summit"},
                    sort_order=0,
                    is_visible=True,
                ),
                LandingSection(
                    page_id=page.id,
                    section_type="sponsors",
                    title="Hidden Sponsors",
                    content_json={},
                    sort_order=1,
                    is_visible=False,
                ),
            ]
        )
        form = RegistrationForm(
            event_id=event.id,
            title="Attendee Form",
            fields_json=_sample_form_fields(),
            is_active=True,
        )
        active_ticket = TicketCategory(
            event_id=event.id,
            name="Student Pass",
            description="For students",
            quantity=ticket_qty,
            is_active=True,
        )
        inactive_ticket = TicketCategory(
            event_id=event.id,
            name="Hidden Pass",
            quantity=5,
            is_active=False,
        )
        self.db.add_all([form, active_ticket, inactive_ticket])
        self.db.commit()
        return event, active_ticket, inactive_ticket

    def _valid_answers(self, **overrides: Any) -> dict[str, Any]:
        answers: dict[str, Any] = {
            "full_name": "Aarav Sharma",
            "email": "Aarav@Example.COM",
            "phone": "9876543210",
            "college": "ABC College",
            "year": "Third",
            "meal": "Veg",
            "age": 21,
            "tracks": ["AI", "Web"],
            "arrival_date": "2027-01-10",
        }
        answers.update(overrides)
        return answers

    # --- PUBLISHING & PUBLIC VIEW TESTS (1 - 15) ---

    def test_publish_prerequisites_unpublish_and_public_view(self) -> None:
        headers_a = self._auth_header(self.org_a.id)
        headers_b = self._auth_header(self.org_b.id)

        # 2. Cannot publish without landing page
        bare_event = self._create_draft_event(self.org_a.id)
        self.db.commit()
        r_no_page = _asgi_request(
            "POST", f"/api/events/{bare_event.id}/publish", headers=headers_a
        )
        self.assertEqual(r_no_page.status_code, 422)

        # 3. Cannot publish without active registration form
        self.db.add(LandingPage(event_id=bare_event.id, page_title="Bare"))
        self.db.commit()
        r_no_form = _asgi_request(
            "POST", f"/api/events/{bare_event.id}/publish", headers=headers_a
        )
        self.assertEqual(r_no_form.status_code, 422)

        inactive_form = RegistrationForm(
            event_id=bare_event.id,
            title="Form",
            fields_json=_sample_form_fields(),
            is_active=False,
        )
        self.db.add(inactive_form)
        self.db.commit()
        r_inactive_form = _asgi_request(
            "POST", f"/api/events/{bare_event.id}/publish", headers=headers_a
        )
        self.assertEqual(r_inactive_form.status_code, 422)

        # 4. Cannot publish without active tickets
        inactive_form.is_active = True
        self.db.add(TicketCategory(event_id=bare_event.id, name="Off", quantity=5, is_active=False))
        self.db.commit()
        r_no_ticket = _asgi_request(
            "POST", f"/api/events/{bare_event.id}/publish", headers=headers_a
        )
        self.assertEqual(r_no_ticket.status_code, 422)

        # 5. Cancelled event cannot be published
        cancelled_evt = self._create_draft_event(self.org_a.id, status="cancelled")
        self.db.commit()
        r_cancelled = _asgi_request(
            "POST", f"/api/events/{cancelled_evt.id}/publish", headers=headers_a
        )
        self.assertEqual(r_cancelled.status_code, 409)

        # 10 & 12. Draft & cancelled events return 404 on public endpoint
        self.assertEqual(
            _asgi_request("GET", f"/api/public/events/{bare_event.slug}").status_code, 404
        )
        self.assertEqual(
            _asgi_request("GET", f"/api/public/events/{cancelled_evt.slug}").status_code, 404
        )

        # Full publishable event
        event, active_ticket, inactive_ticket = self._setup_publishable_event(self.org_a.id)

        # 6. Another org cannot publish
        self.assertEqual(
            _asgi_request("POST", f"/api/events/{event.id}/publish", headers=headers_b).status_code,
            404,
        )

        # 1. Org publishes its own valid event
        pub = _asgi_request("POST", f"/api/events/{event.id}/publish", headers=headers_a)
        self.assertEqual(pub.status_code, 200)
        pub_data = pub.json()
        self.assertEqual(pub_data["status"], "published")
        self.assertEqual(pub_data["slug"], event.slug)
        self.assertEqual(pub_data["public_api_url"], f"/api/public/events/{event.slug}")

        # 9, 13, 14, 15. Public event returns visible sections, active tickets, no secrets
        public_resp = _asgi_request("GET", f"/api/public/events/{event.slug}")
        self.assertEqual(public_resp.status_code, 200)
        pdata = public_resp.json()
        self.assertEqual(pdata["event"]["slug"], event.slug)
        self.assertNotIn("password_hash", pdata["event"])
        self.assertEqual(len(pdata["landing_page"]["sections"]), 1)
        self.assertEqual(pdata["landing_page"]["sections"][0]["section_type"], "about")
        self.assertEqual([t["id"] for t in pdata["tickets"]], [active_ticket.id])
        self.assertNotIn(inactive_ticket.id, [t["id"] for t in pdata["tickets"]])
        self.assertTrue(pdata["registration_status"]["can_register"])
        self.assertIsNone(pdata["registration_status"]["unavailable_reason"])

        # Register a participant before unpublishing (test 8)
        with patch("app.routers.public.send_registration_confirmation_email"):
            reg_resp = _asgi_request(
                "POST",
                f"/api/public/events/{event.slug}/register",
                json_body={
                    "ticket_category_id": active_ticket.id,
                    "answers": self._valid_answers(),
                },
            )
        self.assertEqual(reg_resp.status_code, 201)

        # 7 & 8 & 11. Unpublish reverts to draft, preserves slug & registrations, public returns 404
        unpub = _asgi_request(
            "POST", f"/api/events/{event.id}/unpublish", headers=headers_a
        )
        self.assertEqual(unpub.status_code, 200)
        self.assertEqual(unpub.json()["status"], "draft")
        self.assertEqual(unpub.json()["slug"], event.slug)
        self.assertEqual(
            _asgi_request("GET", f"/api/public/events/{event.slug}").status_code, 404
        )
        self.assertEqual(
            self.db.scalar(
                select(func.count(Registration.id)).where(Registration.event_id == event.id)
            ),
            1,
        )

    def test_default_template_content_is_published_in_saved_order(self) -> None:
        headers = self._auth_header(self.org_a.id)
        event, _, _ = self._setup_publishable_event(self.org_a.id)

        self.db.delete(event.landing_page)
        self.db.commit()

        initialized = _asgi_request(
            "POST",
            f"/api/events/{event.id}/landing-page",
            json_body={},
            headers=headers,
        )
        self.assertEqual(initialized.status_code, 201)
        sections = initialized.json()["sections"]
        self.assertEqual(
            [section["section_type"] for section in sections],
            ["about", "schedule", "speakers", "sponsors", "venue", "faqs", "contact"],
        )

        edited_about = _asgi_request(
            "PATCH",
            f"/api/events/{event.id}/landing-page/sections/{sections[0]['id']}",
            json_body={
                "title": "Public Event Overview",
                "content_json": {"summary": "Persisted public event description."},
            },
            headers=headers,
        )
        self.assertEqual(edited_about.status_code, 200)

        ordered_ids = [section["id"] for section in reversed(sections)]
        expected_public_order = [
            section["section_type"] for section in reversed(sections)
        ]
        reordered = _asgi_request(
            "PUT",
            f"/api/events/{event.id}/landing-page/sections/reorder",
            json_body={"section_ids": ordered_ids},
            headers=headers,
        )
        self.assertEqual(reordered.status_code, 200)

        published = _asgi_request(
            "POST", f"/api/events/{event.id}/publish", headers=headers
        )
        self.assertEqual(published.status_code, 200)
        public_page = _asgi_request(
            "GET", f"/api/public/events/{event.slug}"
        )
        self.assertEqual(public_page.status_code, 200)
        public_sections = public_page.json()["landing_page"]["sections"]
        self.assertEqual(
            [section["section_type"] for section in public_sections],
            expected_public_order,
        )
        self.assertEqual(
            public_sections[-1]["title"],
            "Public Event Overview",
        )
        self.assertEqual(
            public_sections[-1]["content_json"]["summary"],
            "Persisted public event description.",
        )

    # --- REGISTRATION VALIDATION, WINDOWS & CAPACITY TESTS (16 - 36, 40 - 42) ---

    def test_registration_validation_storage_capacity_and_email_handling(self) -> None:
        headers_a = self._auth_header(self.org_a.id)
        event, active_ticket, inactive_ticket = self._setup_publishable_event(
            self.org_a.id, max_registrations=3, ticket_qty=2
        )
        other_event, other_ticket, _ = self._setup_publishable_event(self.org_a.id)

        # 36. Draft event rejects public registration
        draft_reg = _asgi_request(
            "POST",
            f"/api/public/events/{event.slug}/register",
            json_body={
                "ticket_category_id": active_ticket.id,
                "answers": self._valid_answers(),
            },
        )
        self.assertEqual(draft_reg.status_code, 404)

        # Publish both events
        self.assertEqual(
            _asgi_request("POST", f"/api/events/{event.id}/publish", headers=headers_a).status_code,
            200,
        )
        self.assertEqual(
            _asgi_request("POST", f"/api/events/{other_event.id}/publish", headers=headers_a).status_code,
            200,
        )

        # 16, 17, 18, 19, 40, 41: Valid registration with missing SMTP -> 201, email scheduled after commit
        with patch(
            "app.routers.public.send_registration_confirmation_email",
            wraps=send_registration_confirmation_email,
        ) as email_spy:
            r1 = _asgi_request(
                "POST",
                f"/api/public/events/{event.slug}/register",
                json_body={
                    "ticket_category_id": active_ticket.id,
                    "answers": self._valid_answers(),
                },
            )
            self.assertEqual(r1.status_code, 201)
            c1 = r1.json()
            self.assertTrue(c1["registration_code"].startswith("REG-"))
            self.assertEqual(c1["event_name"], event.name)
            self.assertEqual(c1["ticket_category_name"], active_ticket.name)
            self.assertEqual(c1["participant_name"], "Aarav Sharma")
            self.assertEqual(c1["participant_email"], "aarav@example.com")
            email_registration_id = email_spy.call_args.kwargs["registration_id"]
            self.assertEqual(email_spy.call_count, 1)

        # Verify Registration + RegistrationAnswer rows (no duplicate standard keys!)
        reg_row = self.db.scalar(
            select(Registration).where(Registration.registration_code == c1["registration_code"])
        )
        self.assertIsNotNone(reg_row)
        self.assertEqual(email_registration_id, reg_row.id)
        self.assertEqual(reg_row.full_name, "Aarav Sharma")
        self.assertEqual(reg_row.email, "aarav@example.com")
        self.assertEqual(reg_row.phone, "9876543210")

        ans_rows = list(
            self.db.scalars(
                select(RegistrationAnswer).where(
                    RegistrationAnswer.registration_id == reg_row.id
                )
            ).all()
        )
        ans_keys = {a.field_key: a.answer_json for a in ans_rows}
        self.assertNotIn("full_name", ans_keys)
        self.assertNotIn("email", ans_keys)
        self.assertNotIn("phone", ans_keys)
        self.assertEqual(ans_keys["college"], "ABC College")
        self.assertEqual(ans_keys["year"], "Third")
        self.assertEqual(ans_keys["tracks"], ["AI", "Web"])

        # 42: Email SMTP exception must NOT roll back registration
        with (
            patch("app.services.email_service.settings.SMTP_HOST", "smtp.example.com"),
            patch("app.services.email_service.settings.SMTP_FROM_EMAIL", "noreply@example.com"),
            patch("app.services.email_service.settings.SMTP_USERNAME", "user"),
            patch("app.services.email_service.settings.SMTP_PASSWORD", SecretStr("supersecret")),
            patch(
                "app.services.email_service.smtplib.SMTP",
                side_effect=OSError("SMTP unreachable"),
            ) as smtp_spy,
        ):
            r2 = _asgi_request(
                "POST",
                f"/api/public/events/{event.slug}/register",
                json_body={
                    "ticket_category_id": active_ticket.id,
                    "answers": self._valid_answers(
                        full_name="Priya Verma",
                        email="priya@example.com",
                        phone=None,
                    ),
                },
            )
            self.assertEqual(r2.status_code, 201)
            c2 = r2.json()
            # 20. Unique registration code
            self.assertNotEqual(c1["registration_code"], c2["registration_code"])
            smtp_spy.assert_called_once()

        # A failed notification leaves exactly one committed registration for this request.
        self.assertEqual(
            self.db.scalar(
                select(func.count(Registration.id)).where(
                    Registration.event_id == event.id
                )
            ),
            2,
        )
        self.assertIsNotNone(
            self.db.scalar(
                select(Registration.id).where(
                    Registration.registration_code == c2["registration_code"]
                )
            )
        )

        # 34. Category now sold out (2/2) -> rejects 3rd registration with 409 & does NOT call email
        with patch("app.routers.public.send_registration_confirmation_email") as email_spy:
            r_sold_out = _asgi_request(
                "POST",
                f"/api/public/events/{event.slug}/register",
                json_body={
                    "ticket_category_id": active_ticket.id,
                    "answers": self._valid_answers(email="third@example.com"),
                },
            )
            self.assertEqual(r_sold_out.status_code, 409)
            self.assertEqual(r_sold_out.json()["detail"], "ticket_category_sold_out")
            self.assertEqual(email_spy.call_count, 0)

        # Public view still accessible when sold out with can_register=False
        pub_sold = _asgi_request("GET", f"/api/public/events/{event.slug}").json()
        self.assertFalse(pub_sold["registration_status"]["can_register"])
        self.assertEqual(
            pub_sold["registration_status"]["unavailable_reason"],
            "ticket_category_sold_out",
        )

        # 35. Add another active category (qty=5) on event with max_registrations=3 (already 2 used -> 1 left)
        second_cat = TicketCategory(
            event_id=event.id, name="General", quantity=5, is_active=True
        )
        self.db.add(second_cat)
        self.db.commit()

        with patch("app.routers.public.send_registration_confirmation_email"):
            r3 = _asgi_request(
                "POST",
                f"/api/public/events/{event.slug}/register",
                json_body={
                    "ticket_category_id": second_cat.id,
                    "answers": self._valid_answers(email="third.ok@example.com"),
                },
            )
            self.assertEqual(r3.status_code, 201)

        r_evt_full = _asgi_request(
            "POST",
            f"/api/public/events/{event.slug}/register",
            json_body={
                "ticket_category_id": second_cat.id,
                "answers": self._valid_answers(email="fourth@example.com"),
            },
        )
        self.assertEqual(r_evt_full.status_code, 409)
        self.assertEqual(r_evt_full.json()["detail"], "event_capacity_reached")

        # 21, 22, 23: Invalid ticket, cross-event ticket, inactive ticket
        self.assertEqual(
            _asgi_request(
                "POST",
                f"/api/public/events/{other_event.slug}/register",
                json_body={"ticket_category_id": 999999, "answers": self._valid_answers()},
            ).status_code,
            404,
        )
        self.assertEqual(
            _asgi_request(
                "POST",
                f"/api/public/events/{other_event.slug}/register",
                json_body={
                    "ticket_category_id": active_ticket.id,
                    "answers": self._valid_answers(),
                },
            ).status_code,
            404,
        )
        self.assertEqual(
            _asgi_request(
                "POST",
                f"/api/public/events/{event.slug}/register",
                json_body={
                    "ticket_category_id": inactive_ticket.id,
                    "answers": self._valid_answers(),
                },
            ).status_code,
            409,
        )

        # 24 - 30: Answer & schema validation failures (against other_event)
        invalid_bodies: list[tuple[str, dict[str, Any]]] = [
            ("bad_email", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(email="not-an-email")}),
            ("missing_full_name", {"ticket_category_id": other_ticket.id, "answers": {k: v for k, v in self._valid_answers().items() if k != "full_name"}}),
            ("empty_required_college", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(college="   ")}),
            ("unknown_field", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(hacked_field="oops")}),
            ("bad_dropdown", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(year="Fifth")}),
            ("bad_radio", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(meal="Keto")}),
            ("bad_checkbox_option", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(tracks=["AI", "InvalidTrack"])}),
            ("bad_checkbox_type", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(tracks="AI")}),
            ("bad_date", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(arrival_date="2027-02-30")}),
            ("bool_as_number", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(age=True)}),
            ("bad_phone", {"ticket_category_id": other_ticket.id, "answers": self._valid_answers(phone="abc")}),
            ("forbidden_extra_event_id", {"ticket_category_id": other_ticket.id, "event_id": 1, "answers": self._valid_answers()}),
        ]
        for label, body in invalid_bodies:
            resp = _asgi_request(
                "POST",
                f"/api/public/events/{other_event.slug}/register",
                json_body=body,
            )
            self.assertEqual(
                resp.status_code, 422, f"Expected 422 for {label}, got {resp.status_code}: {resp.json()}"
            )

        # 31, 32, 33: Registration window & manual closure on other_event
        now = datetime.now(timezone.utc)
        other_event.registration_start_at = now + timedelta(days=1)
        self.db.commit()
        r_before = _asgi_request(
            "POST",
            f"/api/public/events/{other_event.slug}/register",
            json_body={"ticket_category_id": other_ticket.id, "answers": self._valid_answers()},
        )
        self.assertEqual(r_before.status_code, 409)
        self.assertEqual(r_before.json()["detail"], "registration_not_started")

        other_event.registration_start_at = now - timedelta(days=5)
        other_event.registration_end_at = now - timedelta(hours=1)
        self.db.commit()
        r_after = _asgi_request(
            "POST",
            f"/api/public/events/{other_event.slug}/register",
            json_body={"ticket_category_id": other_ticket.id, "answers": self._valid_answers()},
        )
        self.assertEqual(r_after.status_code, 409)
        self.assertEqual(r_after.json()["detail"], "registration_deadline_passed")

        other_event.registration_end_at = now + timedelta(days=5)
        other_event.registration_open = False
        self.db.commit()
        r_closed = _asgi_request(
            "POST",
            f"/api/public/events/{other_event.slug}/register",
            json_body={"ticket_category_id": other_ticket.id, "answers": self._valid_answers()},
        )
        self.assertEqual(r_closed.status_code, 409)
        self.assertEqual(r_closed.json()["detail"], "registrations_manually_closed")

    # --- ROLLBACK ATOMICITY (39) & LIVE POSTGRESQL CONCURRENCY TESTS (37, 38) ---

    def test_rollback_when_answer_insert_fails(self) -> None:
        headers_a = self._auth_header(self.org_a.id)
        event, active_ticket, _ = self._setup_publishable_event(self.org_a.id)
        self.assertEqual(
            _asgi_request("POST", f"/api/events/{event.id}/publish", headers=headers_a).status_code,
            200,
        )

        with patch(
            "app.services.registration_service.RegistrationAnswer",
            side_effect=RuntimeError("Simulated answer failure"),
        ):
            with self.assertRaises(RuntimeError):
                _asgi_request(
                    "POST",
                    f"/api/public/events/{event.slug}/register",
                    json_body={
                        "ticket_category_id": active_ticket.id,
                        "answers": self._valid_answers(),
                    },
                )

        # Neither Registration nor RegistrationAnswer persisted
        self.assertEqual(
            self.db.scalar(
                select(func.count(Registration.id)).where(Registration.event_id == event.id)
            ),
            0,
        )

    def _run_concurrent_booking_race(
        self,
        *,
        max_registrations: int | None,
        ticket_quantities: list[int],
    ) -> tuple[list[tuple[int, str]], int]:
        now = datetime.now(timezone.utc)
        seed_db = SessionLocal()
        org_id: int | None = None
        slug = f"conc-{uuid.uuid4().hex[:10]}"
        ticket_ids: list[int] = []

        try:
            org = Organization(
                name="Concurrency Org",
                email=f"conc.{uuid.uuid4().hex[:8]}@example.com",
                phone="9876543210",
                password_hash=hash_password("StrongPassword@123"),
            )
            seed_db.add(org)
            seed_db.flush()
            org_id = org.id

            event = Event(
                organization_id=org.id,
                name="Concurrent Registration Event",
                slug=slug,
                description="Concurrency lock check",
                category="Technology",
                start_at=now + timedelta(days=10),
                end_at=now + timedelta(days=11),
                venue="Room 1",
                mode="offline",
                organizer_name="Host",
                contact_email="host@example.com",
                contact_phone="9876543210",
                status="published",
                registration_open=True,
                max_registrations=max_registrations,
            )
            seed_db.add(event)
            seed_db.flush()
            event_id = event.id

            seed_db.add(LandingPage(event_id=event_id, page_title="Race Page"))
            seed_db.add(
                RegistrationForm(
                    event_id=event_id,
                    title="Race Form",
                    fields_json=[
                        {
                            "key": "college",
                            "label": "College",
                            "type": "short_text",
                            "required": True,
                        }
                    ],
                    is_active=True,
                )
            )
            for idx, qty in enumerate(ticket_quantities):
                t = TicketCategory(
                    event_id=event_id,
                    name=f"Category-{idx + 1}",
                    quantity=qty,
                    is_active=True,
                )
                seed_db.add(t)
                seed_db.flush()
                ticket_ids.append(t.id)

            seed_db.commit()
        finally:
            seed_db.close()

        from app.services.registration_service import register_participant
        from app.schemas.registration import ParticipantRegistrationCreate

        def worker(idx: int, ticket_id: int) -> tuple[int, str]:
            worker_db = SessionLocal()
            try:
                res = register_participant(
                    worker_db,
                    slug=slug,
                    payload=ParticipantRegistrationCreate(
                        ticket_category_id=ticket_id,
                        answers={
                            "full_name": f"Racer {idx}",
                            "email": f"racer{idx}@example.com",
                            "college": "IIT",
                        },
                    ),
                )
                return 201, res.confirmation.registration_code
            except Exception as exc:
                status_code = getattr(exc, "status_code", 500)
                detail = str(getattr(exc, "detail", exc))
                return status_code, detail
            finally:
                worker_db.close()

        try:
            with ThreadPoolExecutor(max_workers=2) as pool:
                if len(ticket_ids) == 1:
                    futures = [
                        pool.submit(worker, 1, ticket_ids[0]),
                        pool.submit(worker, 2, ticket_ids[0]),
                    ]
                else:
                    futures = [
                        pool.submit(worker, 1, ticket_ids[0]),
                        pool.submit(worker, 2, ticket_ids[1]),
                    ]
                results = [f.result() for f in futures]

            check_db = SessionLocal()
            try:
                count = (
                    check_db.scalar(
                        select(func.count(Registration.id)).where(
                            Registration.event_id == event_id
                        )
                    )
                    or 0
                )
            finally:
                check_db.close()

            return results, count
        finally:
            if org_id is not None:
                cleanup_db = SessionLocal()
                try:
                    row = cleanup_db.get(Organization, org_id)
                    if row is not None:
                        cleanup_db.delete(row)
                        cleanup_db.commit()
                finally:
                    cleanup_db.close()

    def test_concurrent_final_category_seat_race(self) -> None:
        # 37. Two simultaneous requests for final ticket seat (qty=1, unlimited event cap)
        results, db_count = self._run_concurrent_booking_race(
            max_registrations=None,
            ticket_quantities=[1],
        )
        statuses = sorted(status for status, _ in results)
        self.assertEqual(statuses, [201, 409], f"Unexpected race: {results}")
        self.assertEqual(db_count, 1)

    def test_concurrent_event_level_capacity_across_categories(self) -> None:
        # 38. Two simultaneous requests across 2 categories (each qty=5) when event max_registrations=1
        results, db_count = self._run_concurrent_booking_race(
            max_registrations=1,
            ticket_quantities=[5, 5],
        )
        statuses = sorted(status for status, _ in results)
        self.assertEqual(statuses, [201, 409], f"Unexpected race: {results}")
        rejected_details = [d for s, d in results if s == 409]
        self.assertEqual(rejected_details, ["event_capacity_reached"])
        self.assertEqual(db_count, 1)


if __name__ == "__main__":
    unittest.main()
