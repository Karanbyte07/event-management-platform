import csv
from datetime import datetime, timedelta, timezone
import io
import json
from typing import Any
import unittest
from urllib.parse import urlencode
import uuid

import anyio
from sqlalchemy import func, select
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
from app.models.registration_form import RegistrationForm
from app.models.ticket_category import TicketCategory


class ASGIResponse:
    """Minimal HTTP response container for in-process ASGI calls."""

    def __init__(self, status_code: int, headers: dict[str, str], body: bytes) -> None:
        self.status_code = status_code
        self.headers = headers
        self.body = body

    def json(self) -> Any:
        return json.loads(self.body.decode("utf-8"))

    @property
    def text(self) -> str:
        return self.body.decode("utf-8")


def _asgi_request(
    method: str,
    path: str,
    *,
    query_params: dict[str, Any] | None = None,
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

    query_str = urlencode(query_params) if query_params else ""
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": query_str.encode("ascii"),
        "headers": raw_headers,
        "client": ("127.0.0.1", 50000),
        "server": ("testserver", 80),
    }

    async def _call() -> ASGIResponse:
        sent_messages: list[dict[str, Any]] = []
        request_sent = False
        response_done = anyio.Event()

        async def receive() -> dict[str, Any]:
            nonlocal request_sent
            if not request_sent:
                request_sent = True
                return {"type": "http.request", "body": body_bytes, "more_body": False}
            await response_done.wait()
            return {"type": "http.disconnect"}

        async def send(message: dict[str, Any]) -> None:
            sent_messages.append(message)
            if message["type"] == "http.response.body" and not message.get(
                "more_body", False
            ):
                response_done.set()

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


class TestAnalyticsAndParticipantsAPI(unittest.TestCase):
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
            "Org A", f"ap.orga.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.org_b = self._create_org(
            "Org B", f"ap.orgb.{uuid.uuid4().hex[:8]}@example.com"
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

    def _create_event(
        self,
        org_id: int,
        name: str,
        *,
        status: str = "published",
        max_registrations: int | None = 10,
        registration_open: bool = True,
    ) -> Event:
        now = datetime.now(timezone.utc)
        event = Event(
            organization_id=org_id,
            name=name,
            slug=f"ap-{uuid.uuid4().hex[:10]}",
            description=f"{name} description",
            category="Technology",
            start_at=now + timedelta(days=10),
            end_at=now + timedelta(days=11),
            venue="Grand Hall",
            mode="offline",
            organizer_name="Host Team",
            contact_email="host@example.com",
            contact_phone="9876543210",
            status=status,
            registration_open=registration_open,
            max_registrations=max_registrations,
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _create_ticket(
        self,
        event_id: int,
        name: str,
        quantity: int,
        *,
        is_active: bool = True,
    ) -> TicketCategory:
        ticket = TicketCategory(
            event_id=event_id, name=name, quantity=quantity, is_active=is_active
        )
        self.db.add(ticket)
        self.db.flush()
        return ticket

    def _create_registration(
        self,
        event_id: int,
        ticket_id: int,
        *,
        full_name: str,
        email: str,
        phone: str | None = "9876543210",
        status: str = "confirmed",
        created_at: datetime | None = None,
        answers: list[tuple[str, str, Any]] | None = None,
    ) -> Registration:
        reg = Registration(
            event_id=event_id,
            ticket_category_id=ticket_id,
            registration_code=f"AP-{uuid.uuid4().hex[:8].upper()}",
            full_name=full_name,
            email=email,
            phone=phone,
            status=status,
            created_at=created_at or datetime.now(timezone.utc),
        )
        self.db.add(reg)
        self.db.flush()
        if answers:
            for key, label, val in answers:
                self.db.add(
                    RegistrationAnswer(
                        registration_id=reg.id,
                        field_key=key,
                        field_label=label,
                        answer_json=val,
                    )
                )
            self.db.flush()
        return reg

    # --- ANALYTICS TESTS (1 - 9) ---

    def test_event_analytics_zero_multi_unlimited_inactive_and_isolation(self) -> None:
        headers_a = self._auth_header(self.org_a.id)
        headers_b = self._auth_header(self.org_b.id)

        # Unauthenticated rejected
        self.assertEqual(
            _asgi_request("GET", "/api/events/1/analytics").status_code, 401
        )

        # 1 & 7. Event with zero registrations & unlimited capacity
        evt_unlimited = self._create_event(
            self.org_a.id, "Unlimited Conf", max_registrations=None
        )
        self._create_ticket(evt_unlimited.id, "General", 50)
        self.db.commit()

        r_unlim = _asgi_request(
            "GET", f"/api/events/{evt_unlimited.id}/analytics", headers=headers_a
        )
        self.assertEqual(r_unlim.status_code, 200)
        d_unlim = r_unlim.json()
        self.assertEqual(d_unlim["total_registrations"], 0)
        self.assertEqual(d_unlim["total_ticket_categories"], 1)
        self.assertEqual(d_unlim["total_allocated_seats"], 50)
        self.assertIsNone(d_unlim["event_capacity"])
        self.assertIsNone(d_unlim["event_remaining_seats"])
        self.assertEqual(d_unlim["ticket_categories"][0]["remaining_seats"], 50)

        # 2, 3, 4, 5, 6, 8. Multi-category with capped overall event capacity + inactive category + cancelled excluded
        evt_capped = self._create_event(
            self.org_a.id, "Capped Summit", max_registrations=10
        )
        t_gen = self._create_ticket(evt_capped.id, "General", 8, is_active=True)
        t_vip = self._create_ticket(evt_capped.id, "VIP", 6, is_active=True)
        t_old = self._create_ticket(evt_capped.id, "Early Bird", 4, is_active=False)

        # 5 valid + 1 cancelled on General; 2 valid on VIP; 1 valid on inactive Early Bird
        for idx in range(5):
            self._create_registration(
                evt_capped.id,
                t_gen.id,
                full_name=f"Gen {idx}",
                email=f"gen{idx}@example.com",
                status="confirmed",
            )
        self._create_registration(
            evt_capped.id,
            t_gen.id,
            full_name="Cancelled Gen",
            email="cgen@example.com",
            status="cancelled",
        )
        for idx in range(2):
            self._create_registration(
                evt_capped.id,
                t_vip.id,
                full_name=f"VIP {idx}",
                email=f"vip{idx}@example.com",
                status="checked_in",
            )
        self._create_registration(
            evt_capped.id,
            t_old.id,
            full_name="Early Bird User",
            email="eb@example.com",
            status="pending",
        )
        self.db.commit()

        # Total valid = 5 + 2 + 1 = 8. Overall remaining = 10 - 8 = 2.
        # Effective remaining:
        #   General: min(8-5=3, 2) = 2
        #   VIP: min(6-2=4, 2) = 2
        #   Early Bird (inactive): min(4-1=3, 2) = 2
        r_cap = _asgi_request(
            "GET", f"/api/events/{evt_capped.id}/analytics", headers=headers_a
        )
        self.assertEqual(r_cap.status_code, 200)
        d_cap = r_cap.json()
        self.assertEqual(d_cap["event_id"], evt_capped.id)
        self.assertEqual(d_cap["event_name"], "Capped Summit")
        self.assertEqual(d_cap["total_registrations"], 8)
        self.assertEqual(d_cap["total_ticket_categories"], 3)
        self.assertEqual(d_cap["total_allocated_seats"], 18)
        self.assertEqual(d_cap["event_capacity"], 10)
        self.assertEqual(d_cap["event_remaining_seats"], 2)
        self.assertTrue(d_cap["registration_open"])

        cats = {c["category_name"]: c for c in d_cap["ticket_categories"]}
        self.assertEqual(cats["General"]["registered_count"], 5)
        self.assertEqual(cats["General"]["remaining_seats"], 2)
        self.assertTrue(cats["General"]["is_active"])
        self.assertEqual(cats["VIP"]["registered_count"], 2)
        self.assertEqual(cats["VIP"]["remaining_seats"], 2)
        self.assertEqual(cats["Early Bird"]["registered_count"], 1)
        self.assertEqual(cats["Early Bird"]["remaining_seats"], 2)
        self.assertFalse(cats["Early Bird"]["is_active"])

        # 9. Cross-organization analytics returns 404
        self.assertEqual(
            _asgi_request(
                "GET", f"/api/events/{evt_capped.id}/analytics", headers=headers_b
            ).status_code,
            404,
        )

    # --- PARTICIPANT LIST, DETAILS & CSV TESTS (10 - 30) ---

    def test_participants_search_filter_details_and_formula_safe_csv(self) -> None:
        headers_a = self._auth_header(self.org_a.id)
        headers_b = self._auth_header(self.org_b.id)
        now = datetime.now(timezone.utc)

        event = self._create_event(self.org_a.id, "Dev Summit")
        other_event = self._create_event(self.org_a.id, "Other OrgA Event")
        empty_event = self._create_event(self.org_a.id, "Empty Event")
        t_gen = self._create_ticket(event.id, "General", 50)
        t_vip = self._create_ticket(event.id, "VIP", 20)
        t_other = self._create_ticket(other_event.id, "General", 50)

        # Current form only defines 'college' & 'tracks'; 'legacy_diet' was removed later!
        self.db.add(
            RegistrationForm(
                event_id=event.id,
                title="Form",
                fields_json=[
                    {
                        "key": "college",
                        "label": "College Name",
                        "type": "short_text",
                        "required": True,
                    },
                    {
                        "key": "tracks",
                        "label": "Tracks",
                        "type": "checkbox",
                        "required": False,
                        "options": ["AI", "Cloud"],
                    },
                ],
                is_active=True,
            )
        )

        # Create 3 participants at distinct timestamps + 1 with formula injection payload
        r1 = self._create_registration(
            event.id,
            t_gen.id,
            full_name="Aarav Sharma",
            email="aarav.sharma@example.com",
            phone="9876500001",
            created_at=now - timedelta(days=5),
            answers=[
                ("college", "College Name", "NIT Trichy"),
                ("legacy_diet", "Legacy Diet", "Vegan"),
            ],
        )
        r2 = self._create_registration(
            event.id,
            t_vip.id,
            full_name="Priya Verma",
            email="priya.verma@example.com",
            phone="9876500002",
            created_at=now - timedelta(days=2),
            answers=[
                ("college", "College Name", "=CMD|'/C calc'!A0"),
                ("tracks", "Tracks", ["AI", "Cloud"]),
            ],
        )
        r3 = self._create_registration(
            event.id,
            t_vip.id,
            full_name="=SUM(1,2)",
            email="formula.user@example.com",
            phone="+91-9988776655",
            created_at=now - timedelta(hours=3),
            answers=[
                ("college", "College Name", "@IMPORTXML()"),
            ],
        )
        other_reg = self._create_registration(
            other_event.id,
            t_other.id,
            full_name="Other Event Person",
            email="other@example.com",
        )
        self.db.commit()

        base = f"/api/events/{event.id}/registrations"

        # 10 & 17. List all (newest first) & pagination
        lst_all = _asgi_request("GET", base, headers=headers_a).json()
        self.assertEqual(lst_all["total"], 3)
        self.assertEqual([x["id"] for x in lst_all["items"]], [r3.id, r2.id, r1.id])

        paged = _asgi_request(
            "GET", base, query_params={"skip": 1, "limit": 1}, headers=headers_a
        ).json()
        self.assertEqual(paged["total"], 3)
        self.assertEqual(len(paged["items"]), 1)
        self.assertEqual(paged["items"][0]["id"], r2.id)

        # 11, 12, 13. Search by name, email, phone
        by_name = _asgi_request(
            "GET", base, query_params={"search": "aarav"}, headers=headers_a
        ).json()
        self.assertEqual([x["id"] for x in by_name["items"]], [r1.id])

        by_email = _asgi_request(
            "GET", base, query_params={"search": "priya.verma@"}, headers=headers_a
        ).json()
        self.assertEqual([x["id"] for x in by_email["items"]], [r2.id])

        by_phone = _asgi_request(
            "GET", base, query_params={"search": "9988776655"}, headers=headers_a
        ).json()
        self.assertEqual([x["id"] for x in by_phone["items"]], [r3.id])

        # 14. Filter by ticket category
        by_vip = _asgi_request(
            "GET", base, query_params={"ticket_category_id": t_vip.id}, headers=headers_a
        ).json()
        self.assertEqual([x["id"] for x in by_vip["items"]], [r3.id, r2.id])

        # 15. Filter by registration date range & invalid range rejected
        by_date = _asgi_request(
            "GET",
            base,
            query_params={
                "registered_from": (now - timedelta(days=3)).isoformat(),
                "registered_to": (now - timedelta(days=1)).isoformat(),
            },
            headers=headers_a,
        ).json()
        self.assertEqual([x["id"] for x in by_date["items"]], [r2.id])

        bad_range = _asgi_request(
            "GET",
            base,
            query_params={
                "registered_from": now.isoformat(),
                "registered_to": (now - timedelta(days=1)).isoformat(),
            },
            headers=headers_a,
        )
        self.assertEqual(bad_range.status_code, 422)

        # 16. Combined search + filter
        combined = _asgi_request(
            "GET",
            base,
            query_params={
                "search": "priya",
                "ticket_category_id": t_vip.id,
                "registered_from": (now - timedelta(days=3)).isoformat(),
            },
            headers=headers_a,
        ).json()
        self.assertEqual([x["id"] for x in combined["items"]], [r2.id])

        # 18. No matching results
        no_match = _asgi_request(
            "GET", base, query_params={"search": "doesnotexist"}, headers=headers_a
        ).json()
        self.assertEqual(no_match["total"], 0)
        self.assertEqual(no_match["items"], [])

        # 19. Cross-org list rejected with 404
        self.assertEqual(
            _asgi_request("GET", base, headers=headers_b).status_code, 404
        )

        # 20, 21, 22, 23. Individual participant details & isolation
        detail = _asgi_request("GET", f"{base}/{r2.id}", headers=headers_a)
        self.assertEqual(detail.status_code, 200)
        dd = detail.json()
        self.assertEqual(dd["registration_code"], r2.registration_code)
        self.assertEqual(dd["ticket_category_id"], t_vip.id)
        self.assertEqual(dd["ticket_category_name"], "VIP")
        self.assertEqual(dd["event"]["slug"], event.slug)
        self.assertNotIn("password_hash", dd["event"])
        self.assertEqual(
            {a["field_key"]: a["answer_value"] for a in dd["answers"]},
            {"college": "=CMD|'/C calc'!A0", "tracks": ["AI", "Cloud"]},
        )

        # Unrelated registration ID (belongs to other_event) -> 404
        self.assertEqual(
            _asgi_request("GET", f"{base}/{other_reg.id}", headers=headers_a).status_code,
            404,
        )
        self.assertEqual(
            _asgi_request("GET", f"{base}/{r2.id}", headers=headers_b).status_code, 404
        )

        # 24, 25, 26, 27, 29. Full CSV export: standard + current custom + historical custom + formula neutralization
        csv_resp = _asgi_request("GET", f"{base}/export", headers=headers_a)
        self.assertEqual(csv_resp.status_code, 200)
        self.assertIn("text/csv", csv_resp.headers.get("content-type", ""))
        self.assertIn(f"{event.slug}-registrations.csv", csv_resp.headers.get("content-disposition", ""))

        rows = list(csv.reader(io.StringIO(csv_resp.text)))
        headers_row = rows[0]
        self.assertEqual(
            headers_row[:8],
            [
                "Registration ID",
                "Registration Code",
                "Participant Name",
                "Email",
                "Phone",
                "Ticket Category",
                "Registration Status",
                "Registration Date",
            ],
        )
        self.assertEqual(
            headers_row[8:],
            ["College Name (college)", "Tracks (tracks)", "Legacy Diet (legacy_diet)"],
        )
        self.assertEqual(len(rows), 4)

        # Newest first: r3, r2, r1
        row_r3, row_r2, row_r1 = rows[1], rows[2], rows[3]
        # Formula injection neutralized!
        self.assertEqual(row_r3[2], "'=SUM(1,2)")
        self.assertEqual(row_r3[4], "'+91-9988776655")
        self.assertEqual(row_r3[8], "'@IMPORTXML()")
        self.assertEqual(row_r2[8], "'=CMD|'/C calc'!A0")
        self.assertEqual(row_r2[9], "AI, Cloud")
        self.assertEqual(row_r2[10], "")  # missing legacy_diet blank
        self.assertEqual(row_r1[9], "")   # missing tracks blank
        self.assertEqual(row_r1[10], "Vegan")  # historical custom answer preserved!

        # 30. CSV export respects search & filters
        csv_filtered = _asgi_request(
            "GET",
            f"{base}/export",
            query_params={"search": "aarav", "ticket_category_id": t_gen.id},
            headers=headers_a,
        )
        self.assertEqual(csv_filtered.status_code, 200)
        filtered_rows = list(csv.reader(io.StringIO(csv_filtered.text)))
        self.assertEqual(len(filtered_rows), 2)
        self.assertEqual(filtered_rows[1][2], "Aarav Sharma")

        # 28. Empty dataset CSV export returns valid header-only CSV
        empty_csv = _asgi_request(
            "GET",
            f"/api/events/{empty_event.id}/registrations/export",
            headers=headers_a,
        )
        self.assertEqual(empty_csv.status_code, 200)
        empty_rows = list(csv.reader(io.StringIO(empty_csv.text)))
        self.assertEqual(len(empty_rows), 1)

    # --- OPEN/CLOSE REGISTRATION STATUS TESTS (31 - 34) ---

    def test_open_close_registration_status_and_cancelled_guard(self) -> None:
        headers_a = self._auth_header(self.org_a.id)
        headers_b = self._auth_header(self.org_b.id)

        evt = self._create_event(
            self.org_a.id, "Status Event", status="published", registration_open=True
        )
        t = self._create_ticket(evt.id, "General", 25)
        reg = self._create_registration(
            evt.id, t.id, full_name="Alice", email="alice@example.com"
        )
        cancelled_evt = self._create_event(
            self.org_a.id,
            "Cancelled Event",
            status="cancelled",
            registration_open=False,
        )
        self.db.commit()

        url = f"/api/events/{evt.id}/registration-status"

        # 31. Close registration
        r_close = _asgi_request(
            "PATCH",
            url,
            json_body={"registration_open": False},
            headers=headers_a,
        )
        self.assertEqual(r_close.status_code, 200)
        self.assertFalse(r_close.json()["registration_open"])
        self.assertEqual(r_close.json()["status"], "published")

        # 32. Reopen valid event registration
        r_open = _asgi_request(
            "PATCH",
            url,
            json_body={"registration_open": True},
            headers=headers_a,
        )
        self.assertEqual(r_open.status_code, 200)
        self.assertTrue(r_open.json()["registration_open"])
        self.assertEqual(r_open.json()["status"], "published")

        # 33. Reject reopening cancelled event
        r_cancelled = _asgi_request(
            "PATCH",
            f"/api/events/{cancelled_evt.id}/registration-status",
            json_body={"registration_open": True},
            headers=headers_a,
        )
        self.assertEqual(r_cancelled.status_code, 409)

        # Cross-org rejected
        self.assertEqual(
            _asgi_request(
                "PATCH",
                url,
                json_body={"registration_open": False},
                headers=headers_b,
            ).status_code,
            404,
        )

        # 34. Existing registrations & ticket quantities remain intact
        self.db.expire_all()
        self.assertIsNotNone(
            self.db.scalar(select(Registration).where(Registration.id == reg.id))
        )
        self.assertEqual(
            self.db.scalar(select(TicketCategory.quantity).where(TicketCategory.id == t.id)),
            25,
        )


if __name__ == "__main__":
    unittest.main()
