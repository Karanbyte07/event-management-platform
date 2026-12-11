from datetime import datetime, timedelta, timezone
import json
from typing import Any
import unittest

import anyio
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.security import create_access_token, hash_password
from app.db.session import engine, get_db
from app.main import app
from app.models.event import Event
from app.models.organization import Organization
from app.models.registration import Registration
from app.models.ticket_category import TicketCategory


class ASGIResponse:
    """Minimal HTTP response container for in-process ASGI calls."""

    def __init__(self, status_code: int, headers: dict[str, str], body: bytes) -> None:
        self.status_code = status_code
        self.headers = headers
        self.body = body

    def json(self) -> Any:
        return json.loads(self.body.decode("utf-8"))


def _asgi_get(
    path: str,
    query_string: str = "",
    headers: dict[str, str] | None = None,
) -> ASGIResponse:
    raw_headers: list[tuple[bytes, bytes]] = []
    if headers:
        for key, value in headers.items():
            raw_headers.append((key.lower().encode("latin-1"), value.encode("latin-1")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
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

        async def receive() -> dict[str, Any]:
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


class TestOrganizationDashboardAPI(unittest.TestCase):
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

    def _create_event(
        self,
        org_id: int,
        name: str,
        slug: str,
        start_at: datetime,
        end_at: datetime,
        *,
        status: str = "published",
        category: str = "Technology",
        venue: str = "Main Auditorium",
        banner_url: str | None = None,
    ) -> Event:
        event = Event(
            organization_id=org_id,
            name=name,
            slug=slug,
            description=f"{name} description",
            category=category,
            start_at=start_at,
            end_at=end_at,
            venue=venue,
            mode="offline",
            organizer_name="Event Team",
            contact_email="events@example.com",
            contact_phone="9876543210",
            banner_url=banner_url,
            status=status,
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _create_ticket_category(
        self, event_id: int, name: str = "General", quantity: int = 100
    ) -> TicketCategory:
        ticket = TicketCategory(event_id=event_id, name=name, quantity=quantity)
        self.db.add(ticket)
        self.db.flush()
        return ticket

    def _create_registration(
        self,
        event_id: int,
        ticket_category_id: int,
        code: str,
        full_name: str,
        email: str,
        created_at: datetime,
        phone: str | None = "9998887776",
    ) -> Registration:
        reg = Registration(
            event_id=event_id,
            ticket_category_id=ticket_category_id,
            registration_code=code,
            full_name=full_name,
            email=email,
            phone=phone,
            status="confirmed",
            created_at=created_at,
        )
        self.db.add(reg)
        self.db.flush()
        return reg

    def _auth_header(self, org_id: int) -> dict[str, str]:
        token = create_access_token(subject=str(org_id))
        return {"Authorization": f"Bearer {token}"}

    def test_dashboard_without_auth_returns_401(self) -> None:
        resp = _asgi_get("/api/dashboard/summary")
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_empty_organization_returns_zeros_and_empty_lists(self) -> None:
        org = self._create_org("Empty Org", "empty.dashboard.test@example.com")
        self.db.commit()

        resp = _asgi_get(
            "/api/dashboard/summary", headers=self._auth_header(org.id)
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(
            data["stats"],
            {"total_events": 0, "active_events": 0, "total_registrations": 0},
        )
        self.assertEqual(data["upcoming_events"], [])
        self.assertEqual(data["past_events"], [])
        self.assertEqual(data["recent_registrations"], [])

    def test_stats_sorting_joins_and_organization_isolation(self) -> None:
        now = datetime.now(timezone.utc)
        org_a = self._create_org("Org A", "orga.dashboard.test@example.com")
        org_b = self._create_org("Org B", "orgb.dashboard.test@example.com")

        # Org A events:
        # 1. Ongoing published event -> active_events=yes, upcoming=no, past=no
        evt_ongoing = self._create_event(
            org_a.id,
            "Ongoing Summit",
            "org-a-ongoing-summit",
            now - timedelta(hours=2),
            now + timedelta(hours=4),
            status="published",
        )
        # 2. Upcoming published (later)
        evt_upcoming_2 = self._create_event(
            org_a.id,
            "Later Hackathon",
            "org-a-later-hackathon",
            now + timedelta(days=10),
            now + timedelta(days=11),
            status="published",
            category="Hackathon",
            venue="Hall B",
            banner_url="https://example.com/banner2.png",
        )
        # 3. Upcoming draft (sooner) -> included in upcoming, NOT active_events
        evt_upcoming_1 = self._create_event(
            org_a.id,
            "Draft Workshop",
            "org-a-draft-workshop",
            now + timedelta(days=2),
            now + timedelta(days=3),
            status="draft",
            category="Workshop",
            venue="Room 101",
        )
        # 4. Upcoming cancelled -> excluded from upcoming & active_events
        self._create_event(
            org_a.id,
            "Cancelled Meetup",
            "org-a-cancelled-meetup",
            now + timedelta(days=5),
            now + timedelta(days=6),
            status="cancelled",
        )
        # 5. Past event (older)
        evt_past_old = self._create_event(
            org_a.id,
            "Old Conference",
            "org-a-old-conference",
            now - timedelta(days=20),
            now - timedelta(days=19),
            status="published",
        )
        # 6. Past event (more recent)
        evt_past_recent = self._create_event(
            org_a.id,
            "Recent Conference",
            "org-a-recent-conference",
            now - timedelta(days=5),
            now - timedelta(days=4),
            status="published",
        )

        # Org B events & registrations (must never leak into Org A)
        evt_b = self._create_event(
            org_b.id,
            "Org B Secret Conf",
            "org-b-secret-conf",
            now + timedelta(days=1),
            now + timedelta(days=2),
            status="published",
        )
        ticket_b = self._create_ticket_category(evt_b.id, "Org B VIP", 50)
        self._create_registration(
            evt_b.id,
            ticket_b.id,
            "ORGB-001",
            "Bob Secret",
            "bob@orgb.com",
            now - timedelta(minutes=1),
        )

        # Org A tickets & 6 registrations (default recent limit = 5)
        ticket_general = self._create_ticket_category(evt_ongoing.id, "General", 100)
        ticket_vip = self._create_ticket_category(evt_upcoming_2.id, "VIP Pass", 25)

        for idx in range(6):
            target_event = evt_ongoing if idx % 2 == 0 else evt_upcoming_2
            target_ticket = ticket_general if idx % 2 == 0 else ticket_vip
            self._create_registration(
                target_event.id,
                target_ticket.id,
                f"ORGA-{idx + 1:03d}",
                f"Participant {idx + 1}",
                f"p{idx + 1}@example.com",
                now - timedelta(minutes=60 - idx * 5),
                phone=f"900000000{idx}",
            )

        self.db.commit()

        resp = _asgi_get(
            "/api/dashboard/summary", headers=self._auth_header(org_a.id)
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()

        # Stats: 6 events total for Org A; 2 active (evt_ongoing + evt_upcoming_2); 6 registrations
        self.assertEqual(
            data["stats"],
            {"total_events": 6, "active_events": 2, "total_registrations": 6},
        )

        # Upcoming events sorted by start_at ASC; draft included, cancelled excluded, Org B excluded
        upcoming = data["upcoming_events"]
        self.assertEqual(
            [e["id"] for e in upcoming],
            [evt_upcoming_1.id, evt_upcoming_2.id],
        )
        self.assertEqual(upcoming[0]["status"], "draft")
        self.assertEqual(upcoming[0]["venue"], "Room 101")
        self.assertEqual(upcoming[0]["category"], "Workshop")
        self.assertEqual(
            upcoming[1]["banner_url"], "https://example.com/banner2.png"
        )
        self.assertNotIn(evt_b.id, [e["id"] for e in upcoming])

        # Past events sorted by end_at DESC
        past = data["past_events"]
        self.assertEqual(
            [e["id"] for e in past],
            [evt_past_recent.id, evt_past_old.id],
        )
        self.assertEqual(
            set(past[0].keys()),
            {"id", "name", "slug", "start_at", "end_at", "status"},
        )

        # Recent registrations: default 5 newest first, joined with event_name & ticket_category_name
        recent = data["recent_registrations"]
        self.assertEqual(len(recent), 5)
        self.assertEqual(
            [r["registration_code"] for r in recent],
            ["ORGA-006", "ORGA-005", "ORGA-004", "ORGA-003", "ORGA-002"],
        )
        self.assertEqual(recent[0]["event_id"], evt_upcoming_2.id)
        self.assertEqual(recent[0]["event_name"], "Later Hackathon")
        self.assertEqual(recent[0]["ticket_category_id"], ticket_vip.id)
        self.assertEqual(recent[0]["ticket_category_name"], "VIP Pass")
        self.assertEqual(recent[1]["event_name"], "Ongoing Summit")
        self.assertEqual(recent[1]["ticket_category_name"], "General")
        self.assertNotIn("ORGB-001", [r["registration_code"] for r in recent])

    def test_configurable_limits_and_bounds(self) -> None:
        now = datetime.now(timezone.utc)
        org = self._create_org("Limit Org", "limit.dashboard.test@example.com")

        events = []
        for idx in range(4):
            events.append(
                self._create_event(
                    org.id,
                    f"Future {idx}",
                    f"limit-future-{idx}",
                    now + timedelta(days=idx + 1),
                    now + timedelta(days=idx + 2),
                )
            )
            self._create_event(
                org.id,
                f"Past {idx}",
                f"limit-past-{idx}",
                now - timedelta(days=idx + 5),
                now - timedelta(days=idx + 4),
            )

        ticket = self._create_ticket_category(events[0].id, "Standard", 100)
        for idx in range(4):
            self._create_registration(
                events[0].id,
                ticket.id,
                f"LIM-{idx + 1:03d}",
                f"User {idx + 1}",
                f"user{idx + 1}@example.com",
                now - timedelta(minutes=20 - idx),
            )

        self.db.commit()

        resp = _asgi_get(
            "/api/dashboard/summary",
            query_string="upcoming_limit=2&past_limit=1&registrations_limit=3",
            headers=self._auth_header(org.id),
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data["upcoming_events"]), 2)
        self.assertEqual(len(data["past_events"]), 1)
        self.assertEqual(len(data["recent_registrations"]), 3)

        bad_low = _asgi_get(
            "/api/dashboard/summary",
            query_string="upcoming_limit=0",
            headers=self._auth_header(org.id),
        )
        self.assertEqual(bad_low.status_code, 422)

        bad_high = _asgi_get(
            "/api/dashboard/summary",
            query_string="registrations_limit=51",
            headers=self._auth_header(org.id),
        )
        self.assertEqual(bad_high.status_code, 422)


if __name__ == "__main__":
    unittest.main()
