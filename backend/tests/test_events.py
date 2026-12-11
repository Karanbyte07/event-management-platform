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
from app.models.landing_page import LandingPage, LandingSection
from app.models.organization import Organization
from app.models.registration import Registration
from app.models.registration_answer import RegistrationAnswer
from app.models.registration_form import RegistrationForm
from app.models.ticket_category import TicketCategory
from app.utils.slug import slugify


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
    query_string: str = "",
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
        "query_string": query_string.encode("ascii"),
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


class TestSlugUtility(unittest.TestCase):
    def test_slugify_formatting(self) -> None:
        self.assertEqual(slugify("TechFest 2027"), "techfest-2027")
        self.assertEqual(
            slugify("AI & Innovation Summit"), "ai-innovation-summit"
        )
        self.assertEqual(slugify("   !!!   "), "event")


class TestEventCRUDAPI(unittest.TestCase):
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
            "Org Alpha", f"alpha.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.org_b = self._create_org(
            "Org Beta", f"beta.{uuid.uuid4().hex[:8]}@example.com"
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

    def _valid_payload(self, **overrides: Any) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        base: dict[str, Any] = {
            "name": f"AI & Innovation Summit {uuid.uuid4().hex[:6]}",
            "description": "Annual summit covering applied AI systems.",
            "category": "Technology",
            "start_at": (now + timedelta(days=10)).isoformat(),
            "end_at": (now + timedelta(days=11)).isoformat(),
            "venue": "Convention Center",
            "mode": "offline",
            "organizer_name": "Tech Society",
            "contact_email": "Contact@TechSociety.ORG",
            "contact_phone": "9876543210",
            "banner_url": "https://example.com/banner.png",
            "logo_url": None,
            "max_registrations": 200,
            "registration_start_at": (now + timedelta(days=1)).isoformat(),
            "registration_end_at": (now + timedelta(days=9)).isoformat(),
        }
        base.update(overrides)
        return base

    # --- AUTHENTICATION ---

    def test_unauthenticated_event_requests_return_401(self) -> None:
        self.assertEqual(_asgi_request("GET", "/api/events").status_code, 401)
        self.assertEqual(
            _asgi_request(
                "POST", "/api/events", json_body=self._valid_payload()
            ).status_code,
            401,
        )
        self.assertEqual(_asgi_request("GET", "/api/events/1").status_code, 401)
        self.assertEqual(
            _asgi_request("PATCH", "/api/events/1", json_body={"name": "X"}).status_code,
            401,
        )
        self.assertEqual(
            _asgi_request("POST", "/api/events/1/cancel").status_code, 401
        )
        self.assertEqual(_asgi_request("DELETE", "/api/events/1").status_code, 401)

    # --- CREATE ---

    def test_create_event_success_draft_slug_and_org_ownership(self) -> None:
        unique_tag = uuid.uuid4().hex[:6]
        payload = self._valid_payload(
            name=f"TechFest 2027 {unique_tag}",
            organization_id=self.org_b.id,
            status="published",
        )
        resp = _asgi_request(
            "POST",
            "/api/events",
            json_body=payload,
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(resp.status_code, 201)
        data = resp.json()
        self.assertEqual(data["organization_id"], self.org_a.id)
        self.assertEqual(data["status"], "draft")
        self.assertTrue(data["registration_open"])
        self.assertEqual(data["slug"], f"techfest-2027-{unique_tag}")
        self.assertEqual(data["contact_email"], "contact@techsociety.org")

    def test_slug_collision_resolved_with_numeric_suffix(self) -> None:
        shared_name = f"AI & Innovation Summit {uuid.uuid4().hex[:6]}"
        r1 = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(name=shared_name),
            headers=self._auth_header(self.org_a.id),
        )
        r2 = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(name=shared_name),
            headers=self._auth_header(self.org_b.id),
        )
        r3 = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(name=shared_name),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r2.status_code, 201)
        self.assertEqual(r3.status_code, 201)

        slug1 = r1.json()["slug"]
        self.assertEqual(r2.json()["slug"], f"{slug1}-2")
        self.assertEqual(r3.json()["slug"], f"{slug1}-3")

    def test_create_rejects_invalid_dates_naive_datetime_and_invalid_mode(self) -> None:
        now = datetime.now(timezone.utc)

        # end_at <= start_at
        r_bad_dates = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(
                start_at=(now + timedelta(days=5)).isoformat(),
                end_at=(now + timedelta(days=4)).isoformat(),
            ),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(r_bad_dates.status_code, 422)

        # registration_end_at <= registration_start_at
        r_bad_reg = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(
                registration_start_at=(now + timedelta(days=6)).isoformat(),
                registration_end_at=(now + timedelta(days=5)).isoformat(),
            ),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(r_bad_reg.status_code, 422)

        # registration_end_at > event end_at
        r_reg_after_end = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(
                registration_start_at=(now + timedelta(days=1)).isoformat(),
                registration_end_at=(now + timedelta(days=12)).isoformat(),
            ),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(r_reg_after_end.status_code, 422)

        # naive datetime rejected
        r_naive = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(
                start_at="2027-05-01T10:00:00",
                end_at="2027-05-01T18:00:00",
            ),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(r_naive.status_code, 422)

        # invalid mode
        r_mode = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(mode="hybrid"),
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(r_mode.status_code, 422)

    # --- READ (LIST & DETAIL) ---

    def test_list_get_isolation_pagination_and_filters(self) -> None:
        # Create 3 events for Org A and 1 for Org B
        created_a = []
        for name, cat in [
            ("Event One", "Technology"),
            ("Event Two", "Design"),
            ("Event Three", "Technology"),
        ]:
            res = _asgi_request(
                "POST",
                "/api/events",
                json_body=self._valid_payload(name=f"{name} {uuid.uuid4().hex[:6]}", category=cat),
                headers=self._auth_header(self.org_a.id),
            )
            self.assertEqual(res.status_code, 201)
            created_a.append(res.json())

        res_b = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(name=f"Org B Event {uuid.uuid4().hex[:6]}"),
            headers=self._auth_header(self.org_b.id),
        )
        self.assertEqual(res_b.status_code, 201)
        org_b_event_id = res_b.json()["id"]

        # List all for Org A (newest first)
        list_a = _asgi_request(
            "GET", "/api/events", headers=self._auth_header(self.org_a.id)
        )
        self.assertEqual(list_a.status_code, 200)
        body_a = list_a.json()
        self.assertEqual(body_a["total"], 3)
        self.assertEqual(
            [e["id"] for e in body_a["items"]],
            [created_a[2]["id"], created_a[1]["id"], created_a[0]["id"]],
        )
        self.assertNotIn(org_b_event_id, [e["id"] for e in body_a["items"]])

        # Pagination skip=1, limit=1
        paged = _asgi_request(
            "GET",
            "/api/events",
            query_string="skip=1&limit=1",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(paged.status_code, 200)
        self.assertEqual(paged.json()["total"], 3)
        self.assertEqual(len(paged.json()["items"]), 1)
        self.assertEqual(paged.json()["items"][0]["id"], created_a[1]["id"])

        # Filter by category (case-insensitive) & status
        filtered = _asgi_request(
            "GET",
            "/api/events",
            query_string="status=draft&category=technology",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(filtered.json()["total"], 2)

        # Own single event returns 200; other org's event returns 404
        own_detail = _asgi_request(
            "GET",
            f"/api/events/{created_a[0]['id']}",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(own_detail.status_code, 200)

        cross_detail = _asgi_request(
            "GET",
            f"/api/events/{org_b_event_id}",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(cross_detail.status_code, 404)

    # --- UPDATE ---

    def test_partial_update_preserves_fields_slug_org_status_and_validates_dates(self) -> None:
        created = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(name=f"Original Event {uuid.uuid4().hex[:6]}"),
            headers=self._auth_header(self.org_a.id),
        ).json()
        event_id = created["id"]

        # Attempt partial update including disallowed fields (status, organization_id, slug)
        patch_resp = _asgi_request(
            "PATCH",
            f"/api/events/{event_id}",
            json_body={
                "name": "Updated Event Name",
                "venue": "New Grand Hall",
                "status": "published",
                "organization_id": self.org_b.id,
                "slug": "tampered-slug",
            },
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(patch_resp.status_code, 200)
        updated = patch_resp.json()
        self.assertEqual(updated["name"], "Updated Event Name")
        self.assertEqual(updated["venue"], "New Grand Hall")
        self.assertEqual(updated["description"], created["description"])
        self.assertEqual(updated["slug"], created["slug"])
        self.assertEqual(updated["organization_id"], self.org_a.id)
        self.assertEqual(updated["status"], "draft")

        # Invalid combined date range: move end_at before existing start_at
        existing_start = datetime.fromisoformat(created["start_at"])
        bad_patch = _asgi_request(
            "PATCH",
            f"/api/events/{event_id}",
            json_body={"end_at": (existing_start - timedelta(hours=1)).isoformat()},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(bad_patch.status_code, 422)

        # Cross-organization update rejected with 404
        cross_patch = _asgi_request(
            "PATCH",
            f"/api/events/{event_id}",
            json_body={"name": "Hijack"},
            headers=self._auth_header(self.org_b.id),
        )
        self.assertEqual(cross_patch.status_code, 404)

    # --- CANCEL ---

    def test_cancel_event_closes_registration_preserves_participants_and_blocks_repeat(self) -> None:
        created = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(),
            headers=self._auth_header(self.org_a.id),
        ).json()
        event_id = created["id"]

        # Add a ticket category and participant registration
        ticket = TicketCategory(event_id=event_id, name="General", quantity=50)
        self.db.add(ticket)
        self.db.flush()
        reg = Registration(
            event_id=event_id,
            ticket_category_id=ticket.id,
            registration_code=f"REG-{uuid.uuid4().hex[:8]}",
            full_name="Alice Tester",
            email="alice@example.com",
            status="confirmed",
        )
        self.db.add(reg)
        self.db.commit()

        # Cross-org cancel rejected
        cross_cancel = _asgi_request(
            "POST",
            f"/api/events/{event_id}/cancel",
            headers=self._auth_header(self.org_b.id),
        )
        self.assertEqual(cross_cancel.status_code, 404)

        # Cancel by owner
        cancel_resp = _asgi_request(
            "POST",
            f"/api/events/{event_id}/cancel",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(cancel_resp.status_code, 200)
        cancelled = cancel_resp.json()
        self.assertEqual(cancelled["status"], "cancelled")
        self.assertFalse(cancelled["registration_open"])

        # Existing registration preserved
        preserved = self.db.scalar(
            select(Registration).where(Registration.id == reg.id)
        )
        self.assertIsNotNone(preserved)

        # Repeat cancel rejected cleanly
        repeat_cancel = _asgi_request(
            "POST",
            f"/api/events/{event_id}/cancel",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(repeat_cancel.status_code, 409)

    # --- DELETE & CASCADE ---

    def test_delete_event_enforces_ownership_and_cascades_dependents(self) -> None:
        created = _asgi_request(
            "POST",
            "/api/events",
            json_body=self._valid_payload(),
            headers=self._auth_header(self.org_a.id),
        ).json()
        event_id = created["id"]

        # Create dependent records across child tables
        page = LandingPage(event_id=event_id, page_title="Summit Page")
        self.db.add(page)
        self.db.flush()
        section = LandingSection(
            page_id=page.id, section_type="about", title="About", sort_order=0
        )
        form = RegistrationForm(event_id=event_id, title="Signup Form", fields_json=[])
        ticket = TicketCategory(event_id=event_id, name="VIP", quantity=20)
        self.db.add_all([section, form, ticket])
        self.db.flush()
        reg = Registration(
            event_id=event_id,
            ticket_category_id=ticket.id,
            registration_code=f"DEL-{uuid.uuid4().hex[:8]}",
            full_name="Bob Cascade",
            email="bob@example.com",
        )
        self.db.add(reg)
        self.db.flush()
        answer = RegistrationAnswer(
            registration_id=reg.id,
            field_key="college",
            field_label="College",
            answer_json="MIT",
        )
        self.db.add(answer)
        self.db.commit()

        # Other organization cannot delete
        cross_del = _asgi_request(
            "DELETE",
            f"/api/events/{event_id}",
            headers=self._auth_header(self.org_b.id),
        )
        self.assertEqual(cross_del.status_code, 404)
        self.assertIsNotNone(self.db.scalar(select(Event).where(Event.id == event_id)))

        # Owner deletes event -> dependent records cascade cleanly
        del_resp = _asgi_request(
            "DELETE",
            f"/api/events/{event_id}",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(del_resp.json()["deleted_event_id"], event_id)

        self.db.expire_all()
        self.assertIsNone(self.db.scalar(select(Event).where(Event.id == event_id)))
        self.assertIsNone(
            self.db.scalar(select(LandingPage).where(LandingPage.id == page.id))
        )
        self.assertIsNone(
            self.db.scalar(select(LandingSection).where(LandingSection.id == section.id))
        )
        self.assertIsNone(
            self.db.scalar(select(RegistrationForm).where(RegistrationForm.id == form.id))
        )
        self.assertIsNone(
            self.db.scalar(select(TicketCategory).where(TicketCategory.id == ticket.id))
        )
        self.assertIsNone(
            self.db.scalar(select(Registration).where(Registration.id == reg.id))
        )
        self.assertIsNone(
            self.db.scalar(select(RegistrationAnswer).where(RegistrationAnswer.id == answer.id))
        )


if __name__ == "__main__":
    unittest.main()
