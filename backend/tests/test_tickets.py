from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import time
from typing import Any
import unittest
import uuid

import anyio
from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.security import create_access_token, hash_password
from app.db.session import SessionLocal, engine, get_db
from app.main import app
from app.models.event import Event
from app.models.organization import Organization
from app.models.registration import Registration
from app.models.ticket_category import TicketCategory
from app.schemas.ticket import EventRegistrationSettingsUpdate
from app.services.ticket_service import (
    lock_and_validate_registration_capacity,
    update_event_registration_settings,
)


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


class TestTicketAndCapacityAPI(unittest.TestCase):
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
            "Org A", f"tk.orga.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.org_b = self._create_org(
            "Org B", f"tk.orgb.{uuid.uuid4().hex[:8]}@example.com"
        )
        now = datetime.now(timezone.utc)
        self.event_a = self._create_event(
            self.org_a.id,
            "Tech Summit A",
            status="published",
            max_registrations=15,
            registration_start_at=now - timedelta(days=1),
            registration_end_at=now + timedelta(days=5),
        )
        self.event_a2 = self._create_event(
            self.org_a.id,
            "Tech Summit A2",
            status="draft",
            max_registrations=None,
        )
        self.event_b = self._create_event(self.org_b.id, "Org B Conf")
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

    def _create_event(
        self,
        org_id: int,
        name: str,
        *,
        status: str = "published",
        registration_open: bool = True,
        max_registrations: int | None = None,
        registration_start_at: datetime | None = None,
        registration_end_at: datetime | None = None,
    ) -> Event:
        now = datetime.now(timezone.utc)
        event = Event(
            organization_id=org_id,
            name=name,
            slug=f"tk-{uuid.uuid4().hex[:10]}",
            description=f"{name} description",
            category="Technology",
            start_at=now + timedelta(days=10),
            end_at=now + timedelta(days=11),
            venue="Auditorium",
            mode="offline",
            organizer_name="Organizer",
            contact_email="org@example.com",
            contact_phone="9876543210",
            status=status,
            registration_open=registration_open,
            max_registrations=max_registrations,
            registration_start_at=registration_start_at,
            registration_end_at=registration_end_at,
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _add_registration(
        self,
        event_id: int,
        ticket_id: int,
        *,
        status: str = "confirmed",
    ) -> Registration:
        reg = Registration(
            event_id=event_id,
            ticket_category_id=ticket_id,
            registration_code=f"TK-{uuid.uuid4().hex[:10]}",
            full_name="Participant",
            email="participant@example.com",
            status=status,
        )
        self.db.add(reg)
        self.db.flush()
        return reg

    def _auth_header(self, org_id: int) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(subject=str(org_id))}"}

    # --- CATEGORY CRUD & OWNERSHIP TESTS ---

    def test_category_crud_validation_status_deletion_and_isolation(self) -> None:
        base = f"/api/events/{self.event_a.id}/tickets"
        headers_a = self._auth_header(self.org_a.id)
        headers_b = self._auth_header(self.org_b.id)

        # Unauthenticated rejected
        self.assertEqual(_asgi_request("GET", base).status_code, 401)

        # 1, 2, 3: Create General, Student Pass, VIP
        created = []
        for name, qty, desc in [
            ("General", 10, "Open admission"),
            ("Student Pass", 8, "For students"),
            ("VIP", 5, "Front row access"),
        ]:
            resp = _asgi_request(
                "POST",
                base,
                json_body={"name": name, "description": desc, "quantity": qty},
                headers=headers_a,
            )
            self.assertEqual(resp.status_code, 201)
            body = resp.json()
            self.assertEqual(body["name"], name)
            self.assertEqual(body["quantity"], qty)
            self.assertEqual(body["registered_count"], 0)
            self.assertEqual(body["remaining_seats"], qty)
            self.assertTrue(body["is_active"])
            created.append(body)

        # 4: Reject duplicate category name (case-insensitive)
        dup = _asgi_request(
            "POST",
            base,
            json_body={"name": "general", "quantity": 10},
            headers=headers_a,
        )
        self.assertEqual(dup.status_code, 409)

        # 5 & 6: Reject zero and negative quantity
        for bad_qty in (0, -5):
            bad_resp = _asgi_request(
                "POST",
                base,
                json_body={"name": f"Bad {bad_qty}", "quantity": bad_qty},
                headers=headers_a,
            )
            self.assertEqual(bad_resp.status_code, 422)

        # 7: List all categories
        lst = _asgi_request("GET", base, headers=headers_a)
        self.assertEqual(lst.status_code, 200)
        self.assertEqual(lst.json()["total"], 3)
        self.assertEqual(
            [item["name"] for item in lst.json()["items"]],
            ["General", "Student Pass", "VIP"],
        )

        # 8: Retrieve single category
        general_id = created[0]["id"]
        single = _asgi_request("GET", f"{base}/{general_id}", headers=headers_a)
        self.assertEqual(single.status_code, 200)
        self.assertEqual(single.json()["name"], "General")

        # 9: Update category
        upd = _asgi_request(
            "PATCH",
            f"{base}/{general_id}",
            json_body={"description": "Updated general pass", "quantity": 12},
            headers=headers_a,
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["description"], "Updated general pass")
        self.assertEqual(upd.json()["quantity"], 12)
        self.assertEqual(upd.json()["remaining_seats"], 12)

        # 12: Cross-organization access & cross-event category access blocked
        self.assertEqual(
            _asgi_request("GET", base, headers=headers_b).status_code, 404
        )
        self.assertEqual(
            _asgi_request("GET", f"{base}/{general_id}", headers=headers_b).status_code,
            404,
        )
        self.assertEqual(
            _asgi_request(
                "PATCH",
                f"{base}/{general_id}",
                json_body={"quantity": 20},
                headers=headers_b,
            ).status_code,
            404,
        )
        self.assertEqual(
            _asgi_request(
                "GET",
                f"/api/events/{self.event_a2.id}/tickets/{general_id}",
                headers=headers_a,
            ).status_code,
            404,
        )

        # 10 & 11 & 25: Add registrations on General; verify deactivation preserves history & deletion returns 409
        reg1 = self._add_registration(self.event_a.id, general_id, status="confirmed")
        reg2 = self._add_registration(self.event_a.id, general_id, status="pending")
        self._add_registration(self.event_a.id, general_id, status="cancelled")
        self.db.commit()

        # Deactivate & reactivate
        deact = _asgi_request(
            "PATCH",
            f"{base}/{general_id}/status",
            json_body={"is_active": False},
            headers=headers_a,
        )
        self.assertEqual(deact.status_code, 200)
        self.assertFalse(deact.json()["is_active"])
        self.assertEqual(deact.json()["registered_count"], 2)
        self.assertEqual(deact.json()["remaining_seats"], 10)

        # Availability marks inactive category unavailable while keeping registrations
        avail_inactive = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        gen_avail = next(
            t for t in avail_inactive["tickets"] if t["ticket_category_id"] == general_id
        )
        self.assertFalse(gen_avail["is_available"])
        self.assertEqual(gen_avail["unavailable_reason"], "ticket_category_inactive")

        # Existing registrations preserved
        self.assertIsNotNone(
            self.db.scalar(select(Registration).where(Registration.id == reg1.id))
        )
        self.assertIsNotNone(
            self.db.scalar(select(Registration).where(Registration.id == reg2.id))
        )

        # Reactivate
        react = _asgi_request(
            "PATCH",
            f"{base}/{general_id}/status",
            json_body={"is_active": True},
            headers=headers_a,
        )
        self.assertEqual(react.status_code, 200)
        self.assertTrue(react.json()["is_active"])

        # Reject deletion when registrations exist
        del_fail = _asgi_request("DELETE", f"{base}/{general_id}", headers=headers_a)
        self.assertEqual(del_fail.status_code, 409)

        # Allow deletion for unused VIP category
        vip_id = created[2]["id"]
        del_ok = _asgi_request("DELETE", f"{base}/{vip_id}", headers=headers_a)
        self.assertEqual(del_ok.status_code, 200)
        self.assertEqual(del_ok.json()["deleted_ticket_category_id"], vip_id)

    # --- CAPACITY, SETTINGS, AND AVAILABILITY TESTS ---

    def test_capacity_math_settings_protection_and_availability_reasons(self) -> None:
        base = f"/api/events/{self.event_a.id}/tickets"
        headers_a = self._auth_header(self.org_a.id)

        # Create General (qty=10) and VIP (qty=8) on event with max_registrations=15
        t_gen = _asgi_request(
            "POST",
            base,
            json_body={"name": "General", "quantity": 10},
            headers=headers_a,
        ).json()
        t_vip = _asgi_request(
            "POST",
            base,
            json_body={"name": "VIP", "quantity": 8},
            headers=headers_a,
        ).json()

        # Add 7 valid registrations on General (4 confirmed, 2 checked_in, 1 pending) + 1 cancelled
        for st in ["confirmed", "confirmed", "confirmed", "confirmed", "checked_in", "checked_in", "pending"]:
            self._add_registration(self.event_a.id, t_gen["id"], status=st)
        self._add_registration(self.event_a.id, t_gen["id"], status="cancelled")
        # Add 5 valid registrations on VIP
        for _ in range(5):
            self._add_registration(self.event_a.id, t_vip["id"], status="confirmed")
        self.db.commit()

        # 13, 14, 15: Check math
        # Total valid = 7 + 5 = 12. Event remaining = 15 - 12 = 3.
        # General: category_remaining = 10 - 7 = 3, effective = min(3, 3) = 3.
        # VIP: category_remaining = 8 - 5 = 3, effective = min(3, 3) = 3.
        # Now add 1 more valid reg on General -> General category_remaining=2, event_remaining=2.
        # Add 1 more on VIP -> VIP category_remaining=2, event_remaining=1, General effective=min(2,1)=1!
        self._add_registration(self.event_a.id, t_gen["id"], status="confirmed")
        self._add_registration(self.event_a.id, t_vip["id"], status="confirmed")
        self.db.commit()

        avail = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        self.assertEqual(avail["total_registered"], 14)
        self.assertEqual(avail["event_remaining"], 1)
        self.assertTrue(avail["is_registration_open"])

        gen_item = next(x for x in avail["tickets"] if x["ticket_category_id"] == t_gen["id"])
        self.assertEqual(gen_item["registered_count"], 8)
        self.assertEqual(gen_item["category_remaining"], 2)
        self.assertEqual(gen_item["effective_remaining"], 1)
        self.assertTrue(gen_item["is_available"])

        # Dashboard total_registrations uses same counting rule (14, not 15!)
        dash = _asgi_request("GET", "/api/dashboard/summary", headers=headers_a).json()
        self.assertEqual(dash["stats"]["total_registrations"], 14)

        # 17: Prevent reducing ticket quantity below existing registrations (8)
        bad_qty = _asgi_request(
            "PATCH",
            f"{base}/{t_gen['id']}",
            json_body={"quantity": 7},
            headers=headers_a,
        )
        self.assertEqual(bad_qty.status_code, 409)

        # 18: Prevent reducing event max_registrations below existing registrations (14)
        bad_max = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a.id}",
            json_body={"max_registrations": 13},
            headers=headers_a,
        )
        self.assertEqual(bad_max.status_code, 409)

        with self.assertRaises(HTTPException) as ctx:
            update_event_registration_settings(
                self.db,
                self.event_a.id,
                self.org_a.id,
                EventRegistrationSettingsUpdate(max_registrations=13),
            )
        self.assertEqual(ctx.exception.status_code, 409)

        # 22 & 23: Sold-out category vs overall event capacity reached
        # Fill General's remaining 2 slots? Wait: adding 1 more hits event capacity (15/15) first!
        self._add_registration(self.event_a.id, t_vip["id"], status="confirmed")
        self.db.commit()
        at_cap = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        self.assertFalse(at_cap["is_registration_open"])
        self.assertEqual(at_cap["unavailable_reason"], "event_capacity_reached")
        self.assertEqual(at_cap["tickets"][0]["unavailable_reason"], "event_capacity_reached")

        # Raise event max_registrations to 30, fill General to 10/10 -> General sold out, VIP still available
        raise_cap = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a.id}",
            json_body={"max_registrations": 30},
            headers=headers_a,
        )
        self.assertEqual(raise_cap.status_code, 200)
        self._add_registration(self.event_a.id, t_gen["id"], status="confirmed")
        self._add_registration(self.event_a.id, t_gen["id"], status="confirmed")
        self.db.commit()

        sold_out = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        gen_sold = next(x for x in sold_out["tickets"] if x["ticket_category_id"] == t_gen["id"])
        vip_open = next(x for x in sold_out["tickets"] if x["ticket_category_id"] == t_vip["id"])
        self.assertFalse(gen_sold["is_available"])
        self.assertEqual(gen_sold["unavailable_reason"], "ticket_category_sold_out")
        self.assertTrue(vip_open["is_available"])

        # 16: NULL event capacity treats event_remaining as None (unlimited beyond category limit)
        null_cap_resp = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a.id}",
            json_body={"max_registrations": None},
            headers=headers_a,
        )
        self.assertEqual(null_cap_resp.status_code, 200)
        null_avail = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        self.assertIsNone(null_avail["event_remaining"])
        vip_null = next(x for x in null_avail["tickets"] if x["ticket_category_id"] == t_vip["id"])
        self.assertEqual(vip_null["effective_remaining"], vip_null["category_remaining"])

        # 19: Respect registration start date
        now = datetime.now(timezone.utc)
        _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a.id}",
            json_body={"registration_start_at": (now + timedelta(days=2)).isoformat()},
            headers=headers_a,
        )
        not_started = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        self.assertFalse(not_started["is_registration_open"])
        self.assertEqual(not_started["unavailable_reason"], "registration_not_started")

        # 20: Respect registration deadline
        _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a.id}",
            json_body={
                "registration_start_at": (now - timedelta(days=5)).isoformat(),
                "registration_end_at": (now - timedelta(hours=1)).isoformat(),
            },
            headers=headers_a,
        )
        expired = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        self.assertFalse(expired["is_registration_open"])
        self.assertEqual(expired["unavailable_reason"], "registration_deadline_passed")

        # 21: Respect manual registration closure
        _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a.id}",
            json_body={
                "registration_end_at": (now + timedelta(days=5)).isoformat(),
                "registration_open": False,
            },
            headers=headers_a,
        )
        closed = _asgi_request("GET", f"{base}/availability", headers=headers_a).json()
        self.assertFalse(closed["is_registration_open"])
        self.assertEqual(closed["unavailable_reason"], "registrations_manually_closed")

        # 24: Unpublished (draft) event marked unavailable
        draft_ticket = _asgi_request(
            "POST",
            f"/api/events/{self.event_a2.id}/tickets",
            json_body={"name": "Early Bird", "quantity": 20},
            headers=headers_a,
        )
        self.assertEqual(draft_ticket.status_code, 201)
        draft_avail = _asgi_request(
            "GET",
            f"/api/events/{self.event_a2.id}/tickets/availability",
            headers=headers_a,
        ).json()
        self.assertFalse(draft_avail["is_registration_open"])
        self.assertEqual(draft_avail["unavailable_reason"], "event_not_published")
        self.assertEqual(
            draft_avail["tickets"][0]["unavailable_reason"], "event_not_published"
        )

    # --- REAL POSTGRESQL CONCURRENCY TEST ---

    def test_concurrent_final_seat_locking_prevents_overbooking(self) -> None:
        now = datetime.now(timezone.utc)
        seed_db = SessionLocal()
        org_id: int | None = None
        try:
            org = Organization(
                name="Concurrency Org",
                email=f"race.{uuid.uuid4().hex[:8]}@example.com",
                phone="9876543210",
                password_hash=hash_password("StrongPassword@123"),
            )
            seed_db.add(org)
            seed_db.flush()
            org_id = org.id

            event = Event(
                organization_id=org.id,
                name="Race Condition Summit",
                slug=f"race-{uuid.uuid4().hex[:10]}",
                description="Concurrency lock test event",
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
                max_registrations=1,
            )
            seed_db.add(event)
            seed_db.flush()
            event_id = event.id

            ticket = TicketCategory(
                event_id=event_id,
                name="Final Seat",
                quantity=1,
                is_active=True,
            )
            seed_db.add(ticket)
            seed_db.commit()
            ticket_id = ticket.id
        finally:
            seed_db.close()

        def attempt_booking(idx: int) -> str:
            worker_db = SessionLocal()
            try:
                lock_and_validate_registration_capacity(
                    worker_db,
                    event_id=event_id,
                    ticket_category_id=ticket_id,
                )
                time.sleep(0.15)
                worker_db.add(
                    Registration(
                        event_id=event_id,
                        ticket_category_id=ticket_id,
                        registration_code=f"RACE-{idx}-{uuid.uuid4().hex[:6]}",
                        full_name=f"Racer {idx}",
                        email=f"racer{idx}@example.com",
                        status="confirmed",
                    )
                )
                worker_db.commit()
                return "booked"
            except HTTPException as exc:
                worker_db.rollback()
                return f"rejected:{exc.status_code}:{exc.detail}"
            finally:
                worker_db.close()

        try:
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(attempt_booking, [1, 2]))

            booked_count = sum(1 for r in results if r == "booked")
            rejected = [r for r in results if r.startswith("rejected:409:")]
            self.assertEqual(booked_count, 1, f"Unexpected race results: {results}")
            self.assertEqual(len(rejected), 1, f"Unexpected race results: {results}")

            verify_db = SessionLocal()
            try:
                db_count = verify_db.scalar(
                    select(func.count(Registration.id)).where(
                        Registration.event_id == event_id
                    )
                )
                self.assertEqual(db_count, 1)
            finally:
                verify_db.close()
        finally:
            if org_id is not None:
                cleanup_db = SessionLocal()
                try:
                    org_row = cleanup_db.get(Organization, org_id)
                    if org_row is not None:
                        cleanup_db.delete(org_row)
                        cleanup_db.commit()
                finally:
                    cleanup_db.close()


if __name__ == "__main__":
    unittest.main()
