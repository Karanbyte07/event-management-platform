from datetime import datetime, timedelta, timezone
import json
from typing import Any
import unittest
import uuid

import anyio
from sqlalchemy import select
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.security import create_access_token, hash_password
from app.db.session import engine, get_db
from app.main import app
from app.models.event import Event
from app.models.organization import Organization
from app.models.registration import Registration
from app.models.registration_answer import RegistrationAnswer
from app.models.ticket_category import TicketCategory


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


class TestRegistrationFormBuilderAPI(unittest.TestCase):
    ALL_FIELD_TYPES_PAYLOAD = {
        "title": "Attendee Registration Form",
        "fields_json": [
            {
                "key": "college_name",
                "label": "College / Organization",
                "type": "short_text",
                "required": True,
                "placeholder": "Enter your college",
            },
            {
                "key": "bio",
                "label": "Short Bio",
                "type": "long_text",
                "required": False,
                "placeholder": "Tell us about yourself",
            },
            {
                "key": "work_email",
                "label": "Work Email",
                "type": "email",
                "required": False,
            },
            {
                "key": "emergency_phone",
                "label": "Emergency Contact Phone",
                "type": "phone",
                "required": False,
            },
            {
                "key": "years_experience",
                "label": "Years of Experience",
                "type": "number",
                "required": False,
            },
            {
                "key": "tshirt_size",
                "label": "T-Shirt Size",
                "type": "dropdown",
                "required": True,
                "options": ["S", "M", "L", "XL"],
            },
            {
                "key": "dietary_preference",
                "label": "Dietary Preference",
                "type": "radio",
                "required": True,
                "options": ["Veg", "Non-Veg", "Vegan"],
            },
            {
                "key": "session_tracks",
                "label": "Tracks Interested In",
                "type": "checkbox",
                "required": False,
                "options": ["AI", "Cloud", "Security"],
            },
            {
                "key": "arrival_date",
                "label": "Arrival Date",
                "type": "date",
                "required": False,
            },
        ],
    }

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
            "Org A", f"rf.orga.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.org_b = self._create_org(
            "Org B", f"rf.orgb.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.event_a = self._create_event(self.org_a.id, "Hackathon A")
        self.event_b = self._create_event(self.org_b.id, "Hackathon B")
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

    def _create_event(self, org_id: int, name: str) -> Event:
        now = datetime.now(timezone.utc)
        event = Event(
            organization_id=org_id,
            name=name,
            slug=f"rf-{uuid.uuid4().hex[:10]}",
            description=f"{name} description",
            category="Technology",
            start_at=now + timedelta(days=10),
            end_at=now + timedelta(days=11),
            venue="Auditorium",
            mode="offline",
            organizer_name="Organizer",
            contact_email="org@example.com",
            contact_phone="9876543210",
            status="draft",
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _auth_header(self, org_id: int) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(subject=str(org_id))}"}

    def _base_url(self, event_id: int) -> str:
        return f"/api/events/{event_id}/registration-form"

    # --- CREATE & ALL FIELD TYPES ---

    def test_create_all_field_types_duplicate_409_and_retrieve(self) -> None:
        # Unauthenticated rejected
        self.assertEqual(
            _asgi_request("GET", self._base_url(self.event_a.id)).status_code, 401
        )

        # Missing form returns 404 before creation
        missing_resp = _asgi_request(
            "GET",
            self._base_url(self.event_a.id),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(missing_resp.status_code, 404)

        # Create valid form with all 9 supported field types
        create_resp = _asgi_request(
            "POST",
            self._base_url(self.event_a.id),
            json_body=self.ALL_FIELD_TYPES_PAYLOAD,
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(create_resp.status_code, 201)
        created = create_resp.json()
        self.assertEqual(created["event_id"], self.event_a.id)
        self.assertEqual(created["title"], "Attendee Registration Form")
        self.assertTrue(created["is_active"])
        expected_keys = [
            f["key"] for f in self.ALL_FIELD_TYPES_PAYLOAD["fields_json"]
        ]
        self.assertEqual([f["key"] for f in created["fields_json"]], expected_keys)

        # Duplicate creation returns 409
        dup_resp = _asgi_request(
            "POST",
            self._base_url(self.event_a.id),
            json_body=self.ALL_FIELD_TYPES_PAYLOAD,
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(dup_resp.status_code, 409)

        # Retrieve own form preserves field ordering
        get_resp = _asgi_request(
            "GET",
            self._base_url(self.event_a.id),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(
            [f["key"] for f in get_resp.json()["fields_json"]], expected_keys
        )

        # Another organization cannot retrieve the form
        cross_get = _asgi_request(
            "GET",
            self._base_url(self.event_a.id),
            headers=self._auth_header(self.org_b.id),
        )
        self.assertEqual(cross_get.status_code, 404)

    # --- VALIDATION ---

    def test_form_and_field_validation_rules(self) -> None:
        valid_field = {
            "key": "company",
            "label": "Company",
            "type": "short_text",
            "required": True,
        }

        invalid_payloads: list[tuple[str, dict[str, Any]]] = [
            ("missing_title", {"fields_json": [valid_field]}),
            ("blank_title", {"title": "   ", "fields_json": [valid_field]}),
            ("empty_fields", {"title": "Form", "fields_json": []}),
            (
                "invalid_type",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "resume",
                            "label": "Resume",
                            "type": "file_upload",
                            "required": True,
                        }
                    ],
                },
            ),
            (
                "dropdown_missing_options",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "role",
                            "label": "Role",
                            "type": "dropdown",
                            "required": True,
                        }
                    ],
                },
            ),
            (
                "dropdown_empty_options",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "role",
                            "label": "Role",
                            "type": "dropdown",
                            "required": True,
                            "options": [],
                        }
                    ],
                },
            ),
            (
                "short_text_with_irrelevant_options",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "role",
                            "label": "Role",
                            "type": "short_text",
                            "required": True,
                            "options": ["A", "B"],
                        }
                    ],
                },
            ),
            (
                "duplicate_options",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "size",
                            "label": "Size",
                            "type": "radio",
                            "required": True,
                            "options": ["Large", "large"],
                        }
                    ],
                },
            ),
            (
                "duplicate_field_keys",
                {
                    "title": "Form",
                    "fields_json": [
                        valid_field,
                        {
                            "key": "company",
                            "label": "Company Again",
                            "type": "short_text",
                            "required": False,
                        },
                    ],
                },
            ),
            (
                "empty_field_label",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "company",
                            "label": "   ",
                            "type": "short_text",
                            "required": False,
                        }
                    ],
                },
            ),
            (
                "invalid_key_camel_case",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "CompanyName",
                            "label": "Company Name",
                            "type": "short_text",
                            "required": False,
                        }
                    ],
                },
            ),
            (
                "invalid_key_spaces",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "company name",
                            "label": "Company Name",
                            "type": "short_text",
                            "required": False,
                        }
                    ],
                },
            ),
            (
                "non_boolean_required",
                {
                    "title": "Form",
                    "fields_json": [
                        {
                            "key": "company",
                            "label": "Company",
                            "type": "short_text",
                            "required": "yes",
                        }
                    ],
                },
            ),
        ]

        for reserved_key in ("full_name", "email", "phone"):
            invalid_payloads.append(
                (
                    f"reserved_{reserved_key}",
                    {
                        "title": "Form",
                        "fields_json": [
                            {
                                "key": reserved_key,
                                "label": "Reserved",
                                "type": "short_text",
                                "required": True,
                            }
                        ],
                    },
                )
            )

        for label, payload in invalid_payloads:
            resp = _asgi_request(
                "POST",
                self._base_url(self.event_a.id),
                json_body=payload,
                headers=self._auth_header(self.org_a.id),
            )
            self.assertEqual(
                resp.status_code,
                422,
                f"Expected 422 for {label}, got {resp.status_code}: {resp.json()}",
            )

    # --- UPDATE, PRESERVE ANSWERS, AND STATUS ---

    def test_update_form_preserves_answers_and_status_toggle(self) -> None:
        create_resp = _asgi_request(
            "POST",
            self._base_url(self.event_a.id),
            json_body={
                "title": "Initial Form",
                "fields_json": [
                    {
                        "key": "college",
                        "label": "College",
                        "type": "short_text",
                        "required": True,
                    },
                    {
                        "key": "track",
                        "label": "Track",
                        "type": "dropdown",
                        "required": True,
                        "options": ["AI", "Web"],
                    },
                    {
                        "key": "notes",
                        "label": "Notes",
                        "type": "long_text",
                        "required": False,
                    },
                ],
            },
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(create_resp.status_code, 201)
        created = create_resp.json()

        # Simulate an existing registration + custom answer referring to 'college'
        ticket = TicketCategory(event_id=self.event_a.id, name="General", quantity=50)
        self.db.add(ticket)
        self.db.flush()
        reg = Registration(
            event_id=self.event_a.id,
            ticket_category_id=ticket.id,
            registration_code=f"FRM-{uuid.uuid4().hex[:8]}",
            full_name="Alice Participant",
            email="alice@example.com",
        )
        self.db.add(reg)
        self.db.flush()
        ans = RegistrationAnswer(
            registration_id=reg.id,
            field_key="college",
            field_label="College",
            answer_json="NIT",
        )
        self.db.add(ans)
        self.db.commit()

        # Update: reorder ('track' first), edit label/options/required, remove 'notes', add 'github_url'
        update_payload = {
            "title": "Updated Form",
            "fields_json": [
                {
                    "key": "track",
                    "label": "Preferred Track",
                    "type": "dropdown",
                    "required": False,
                    "options": ["AI", "Cloud", "Systems"],
                },
                {
                    "key": "college",
                    "label": "Institution Name",
                    "type": "short_text",
                    "required": True,
                    "placeholder": "Your university",
                },
                {
                    "key": "github_url",
                    "label": "GitHub Profile",
                    "type": "short_text",
                    "required": False,
                },
            ],
        }
        put_resp = _asgi_request(
            "PUT",
            self._base_url(self.event_a.id),
            json_body=update_payload,
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(put_resp.status_code, 200)
        updated = put_resp.json()
        self.assertEqual(updated["id"], created["id"])
        self.assertEqual(updated["event_id"], self.event_a.id)
        self.assertEqual(updated["title"], "Updated Form")
        self.assertEqual(
            [f["key"] for f in updated["fields_json"]],
            ["track", "college", "github_url"],
        )
        self.assertFalse(updated["fields_json"][0]["required"])
        self.assertEqual(
            updated["fields_json"][0]["options"], ["AI", "Cloud", "Systems"]
        )
        self.assertEqual(updated["fields_json"][1]["label"], "Institution Name")

        # Duplicate keys rejected on PUT
        dup_put = _asgi_request(
            "PUT",
            self._base_url(self.event_a.id),
            json_body={
                "title": "Bad",
                "fields_json": [
                    {
                        "key": "dup",
                        "label": "One",
                        "type": "short_text",
                        "required": False,
                    },
                    {
                        "key": "dup",
                        "label": "Two",
                        "type": "short_text",
                        "required": False,
                    },
                ],
            },
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(dup_put.status_code, 422)

        # Existing participant answers remain untouched!
        preserved_ans = self.db.scalar(
            select(RegistrationAnswer).where(RegistrationAnswer.id == ans.id)
        )
        self.assertIsNotNone(preserved_ans)
        self.assertEqual(preserved_ans.field_key, "college")
        self.assertEqual(preserved_ans.field_label, "College")
        self.assertEqual(preserved_ans.answer_json, "NIT")

        # Deactivate & re-activate status
        deact_resp = _asgi_request(
            "PATCH",
            f"{self._base_url(self.event_a.id)}/status",
            json_body={"is_active": False},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(deact_resp.status_code, 200)
        self.assertFalse(deact_resp.json()["is_active"])

        act_resp = _asgi_request(
            "PATCH",
            f"{self._base_url(self.event_a.id)}/status",
            json_body={"is_active": True},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(act_resp.status_code, 200)
        self.assertTrue(act_resp.json()["is_active"])

        # Cross-organization cannot modify status
        cross_status = _asgi_request(
            "PATCH",
            f"{self._base_url(self.event_a.id)}/status",
            json_body={"is_active": False},
            headers=self._auth_header(self.org_b.id),
        )
        self.assertEqual(cross_status.status_code, 404)


if __name__ == "__main__":
    unittest.main()
