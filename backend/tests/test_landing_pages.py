from datetime import datetime, timedelta, timezone
import json
from typing import Any
import unittest
import uuid

import anyio
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.security import create_access_token, hash_password
from app.db.session import engine, get_db
from app.main import app
from app.models.event import Event
from app.models.organization import Organization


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


class TestLandingPageBuilderAPI(unittest.TestCase):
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
            "Org A", f"lp.orga.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.org_b = self._create_org(
            "Org B", f"lp.orgb.{uuid.uuid4().hex[:8]}@example.com"
        )
        self.event_a1 = self._create_event(self.org_a.id, "Draft Summit A1")
        self.event_a2 = self._create_event(self.org_a.id, "Draft Summit A2")
        self.event_b = self._create_event(self.org_b.id, "Org B Summit")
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
            slug=f"lp-{uuid.uuid4().hex[:10]}",
            description=f"{name} description",
            category="Technology",
            start_at=now + timedelta(days=10),
            end_at=now + timedelta(days=11),
            venue="Auditorium",
            mode="offline",
            organizer_name="Organizer",
            contact_email="org@example.com",
            contact_phone="9876543210",
            banner_url="https://example.com/event-banner.png",
            logo_url="https://example.com/event-logo.png",
            status="draft",
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _auth_header(self, org_id: int) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(subject=str(org_id))}"}

    def _init_page(
        self, event_id: int, org_id: int, payload: dict[str, Any] | None = None
    ) -> ASGIResponse:
        return _asgi_request(
            "POST",
            f"/api/events/{event_id}/landing-page",
            json_body=payload,
            headers=self._auth_header(org_id),
        )

    def test_initialize_duplicate_get_and_update_theme(self) -> None:
        # 1. Initialize page with default template and default title
        init_resp = self._init_page(self.event_a1.id, self.org_a.id, {})
        self.assertEqual(init_resp.status_code, 201)
        page = init_resp.json()
        self.assertEqual(page["event_id"], self.event_a1.id)
        self.assertEqual(page["template_name"], "default")
        self.assertEqual(page["page_title"], self.event_a1.name)
        self.assertEqual(page["theme_json"]["font_family"], "Inter")
        self.assertEqual(
            [section["section_type"] for section in page["sections"]],
            ["about", "schedule", "speakers", "sponsors", "venue", "faqs", "contact"],
        )
        self.assertEqual(
            [section["sort_order"] for section in page["sections"]],
            list(range(7)),
        )
        self.assertEqual(
            page["sections"][0]["content_json"]["summary"],
            self.event_a1.description,
        )
        self.assertTrue(page["sections"][1]["content_json"]["items"][0]["time"])
        self.assertEqual(
            page["sections"][2]["content_json"]["items"][0]["name"],
            "Speaker to be announced",
        )
        self.assertIn(
            "coming soon",
            page["sections"][3]["content_json"]["items"][0]["name"],
        )
        self.assertEqual(
            page["sections"][4]["content_json"]["venue_name"],
            self.event_a1.venue,
        )
        self.assertTrue(page["sections"][5]["content_json"]["items"][0]["question"])
        self.assertEqual(
            page["sections"][6]["content_json"]["email"],
            self.event_a1.contact_email,
        )

        # 2. Duplicate initialization returns 409
        dup_resp = self._init_page(self.event_a1.id, self.org_a.id, {})
        self.assertEqual(dup_resp.status_code, 409)

        # 3. Retrieve landing page
        get_resp = _asgi_request(
            "GET",
            f"/api/events/{self.event_a1.id}/landing-page",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(get_resp.json()["id"], page["id"])
        self.assertEqual(get_resp.json()["sections"], page["sections"])

        # 4. Partial update of theme & metadata
        patch_resp = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a1.id}/landing-page",
            json_body={
                "page_title": "Custom Summit Title",
                "tagline": "Building the future",
                "theme_json": {
                    "primary_color": "#0ea5e9",
                    "font_family": "Poppins",
                },
            },
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(patch_resp.status_code, 200)
        updated = patch_resp.json()
        self.assertEqual(updated["page_title"], "Custom Summit Title")
        self.assertEqual(updated["tagline"], "Building the future")
        self.assertEqual(updated["theme_json"]["primary_color"], "#0EA5E9")
        self.assertEqual(updated["theme_json"]["font_family"], "Poppins")
        self.assertEqual(updated["theme_json"]["background_color"], "#FFFFFF")
        self.assertEqual(updated["theme_json"]["text_color"], "#111827")

        about_id = page["sections"][0]["id"]
        edit_section = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a1.id}/landing-page/sections/{about_id}",
            json_body={
                "title": "Customized About",
                "content_json": {"summary": "Saved organizer copy."},
            },
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(edit_section.status_code, 200)
        persisted = _asgi_request(
            "GET",
            f"/api/events/{self.event_a1.id}/landing-page",
            headers=self._auth_header(self.org_a.id),
        ).json()
        self.assertEqual(persisted["sections"][0]["title"], "Customized About")
        self.assertEqual(
            persisted["sections"][0]["content_json"]["summary"],
            "Saved organizer copy.",
        )

        # A repeated initialize request cannot overwrite customized page data.
        duplicate = self._init_page(self.event_a1.id, self.org_a.id, {})
        self.assertEqual(duplicate.status_code, 409)
        unchanged = _asgi_request(
            "GET",
            f"/api/events/{self.event_a1.id}/landing-page",
            headers=self._auth_header(self.org_a.id),
        ).json()
        self.assertEqual(unchanged["sections"][0]["title"], "Customized About")
        self.assertEqual(unchanged["page_title"], "Custom Summit Title")

        # Invalid color & invalid font rejected with 422
        bad_theme = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a1.id}/landing-page",
            json_body={"theme_json": {"primary_color": "blue"}},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(bad_theme.status_code, 422)

        bad_font = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a1.id}/landing-page",
            json_body={"theme_json": {"font_family": "Comic Sans MS"}},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(bad_font.status_code, 422)

    def test_sections_crud_all_types_reorder_and_validation(self) -> None:
        initialized = self._init_page(self.event_a1.id, self.org_a.id, {})
        self.assertEqual(initialized.status_code, 201)
        # Remove starter sections so this test can assert CRUD operations on its own set.
        for section in initialized.json()["sections"]:
            removed = _asgi_request(
                "DELETE",
                f"/api/events/{self.event_a1.id}/landing-page/sections/{section['id']}",
                headers=self._auth_header(self.org_a.id),
            )
            self.assertEqual(removed.status_code, 200)

        # 5. Add all 7 supported section types (including banner/image URLs)
        sections_to_add = [
            (
                "about",
                "About the Event",
                {
                    "summary": "Deep dive into AI engineering.",
                    "banner_url": "https://example.com/about-banner.jpg",
                },
                True,
            ),
            (
                "schedule",
                "Event Schedule",
                {"items": [{"time": "09:00", "title": "Opening Keynote"}]},
                True,
            ),
            (
                "speakers",
                "Speakers / Guests",
                {
                    "items": [
                        {
                            "name": "Dr. Ada",
                            "role": "Keynote",
                            "photo_url": "https://example.com/ada.jpg",
                        }
                    ]
                },
                True,
            ),
            (
                "sponsors",
                "Sponsors",
                {
                    "items": [
                        {
                            "name": "Acme Cloud",
                            "tier": "Gold",
                            "logo_url": "https://example.com/acme.png",
                        }
                    ]
                },
                False,
            ),
            (
                "venue",
                "Venue Details",
                {"address": "123 Innovation Way", "map_url": "https://maps.example.com"},
                True,
            ),
            (
                "faqs",
                "FAQs",
                {"items": [{"question": "Is entry free?", "answer": "Yes."}]},
                True,
            ),
            (
                "contact",
                "Contact Information",
                {"email": "hello@example.com", "phone": "9876543210"},
                True,
            ),
        ]

        created_sections = []
        for idx, (sec_type, title, content, is_visible) in enumerate(sections_to_add):
            resp = _asgi_request(
                "POST",
                f"/api/events/{self.event_a1.id}/landing-page/sections",
                json_body={
                    "section_type": sec_type,
                    "title": title,
                    "content_json": content,
                    "is_visible": is_visible,
                },
                headers=self._auth_header(self.org_a.id),
            )
            self.assertEqual(resp.status_code, 201)
            sec = resp.json()
            self.assertEqual(sec["section_type"], sec_type)
            self.assertEqual(sec["sort_order"], idx)
            created_sections.append(sec)

        # 10. Invalid section type rejected
        bad_sec = _asgi_request(
            "POST",
            f"/api/events/{self.event_a1.id}/landing-page/sections",
            json_body={"section_type": "merchandise", "title": "Merch", "content_json": {}},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(bad_sec.status_code, 422)

        # 6. Edit section content
        about_id = created_sections[0]["id"]
        edit_resp = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a1.id}/landing-page/sections/{about_id}",
            json_body={
                "title": "Updated About",
                "content_json": {"summary": "Updated summary", "image_url": "https://example.com/new.png"},
            },
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(edit_resp.status_code, 200)
        self.assertEqual(edit_resp.json()["title"], "Updated About")
        self.assertEqual(
            edit_resp.json()["content_json"]["image_url"],
            "https://example.com/new.png",
        )

        # 7. Delete a section (delete 'venue' index 4)
        venue_id = created_sections[4]["id"]
        del_resp = _asgi_request(
            "DELETE",
            f"/api/events/{self.event_a1.id}/landing-page/sections/{venue_id}",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(del_resp.json()["deleted_section_id"], venue_id)

        remaining_ids = [
            s["id"] for s in created_sections if s["id"] != venue_id
        ]

        # 11. Duplicate IDs in reorder rejected with 422
        dup_reorder = _asgi_request(
            "PUT",
            f"/api/events/{self.event_a1.id}/landing-page/sections/reorder",
            json_body={"section_ids": [remaining_ids[0], remaining_ids[0]]},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(dup_reorder.status_code, 422)

        # Incomplete list rejected with 422
        partial_reorder = _asgi_request(
            "PUT",
            f"/api/events/{self.event_a1.id}/landing-page/sections/reorder",
            json_body={"section_ids": remaining_ids[:-1]},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(partial_reorder.status_code, 422)

        # 8. Reorder remaining sections in reverse order
        reversed_ids = list(reversed(remaining_ids))
        reorder_resp = _asgi_request(
            "PUT",
            f"/api/events/{self.event_a1.id}/landing-page/sections/reorder",
            json_body={"section_ids": reversed_ids},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(reorder_resp.status_code, 200)
        reordered = reorder_resp.json()
        self.assertEqual([s["id"] for s in reordered], reversed_ids)
        self.assertEqual([s["sort_order"] for s in reordered], list(range(len(reversed_ids))))

        # 9. Section order persists on GET
        get_page = _asgi_request(
            "GET",
            f"/api/events/{self.event_a1.id}/landing-page",
            headers=self._auth_header(self.org_a.id),
        ).json()
        self.assertEqual([s["id"] for s in get_page["sections"]], reversed_ids)

        # 14. Draft event preview returns event, page, theme, and ONLY visible sections in order
        preview_resp = _asgi_request(
            "GET",
            f"/api/events/{self.event_a1.id}/landing-page/preview",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(preview_resp.status_code, 200)
        preview = preview_resp.json()
        self.assertEqual(preview["event"]["status"], "draft")
        self.assertEqual(
            preview["event"]["banner_url"], "https://example.com/event-banner.png"
        )
        self.assertEqual(
            preview["event"]["logo_url"], "https://example.com/event-logo.png"
        )
        self.assertEqual(preview["landing_page"]["event_id"], self.event_a1.id)
        self.assertEqual(preview["theme"]["primary_color"], "#2563EB")
        sponsors_id = created_sections[3]["id"]
        expected_visible = [sid for sid in reversed_ids if sid != sponsors_id]
        self.assertEqual([s["id"] for s in preview["sections"]], expected_visible)

    def test_cross_org_cross_event_and_unauthenticated_access_rejected(self) -> None:
        self.assertEqual(
            self._init_page(self.event_a1.id, self.org_a.id, {}).status_code, 201
        )
        self.assertEqual(
            self._init_page(self.event_a2.id, self.org_a.id, {}).status_code, 201
        )

        sec_a1 = _asgi_request(
            "POST",
            f"/api/events/{self.event_a1.id}/landing-page/sections",
            json_body={"section_type": "about", "title": "A1 About", "content_json": {}},
            headers=self._auth_header(self.org_a.id),
        ).json()
        sec_a2 = _asgi_request(
            "POST",
            f"/api/events/{self.event_a2.id}/landing-page/sections",
            json_body={"section_type": "about", "title": "A2 About", "content_json": {}},
            headers=self._auth_header(self.org_a.id),
        ).json()

        # 12. Cross-organization page access rejected with 404
        for method, path, body in [
            ("GET", f"/api/events/{self.event_a1.id}/landing-page", None),
            ("PATCH", f"/api/events/{self.event_a1.id}/landing-page", {"page_title": "Hacked"}),
            ("GET", f"/api/events/{self.event_a1.id}/landing-page/preview", None),
            (
                "POST",
                f"/api/events/{self.event_a1.id}/landing-page/sections",
                {"section_type": "about", "content_json": {}},
            ),
            (
                "PATCH",
                f"/api/events/{self.event_a1.id}/landing-page/sections/{sec_a1['id']}",
                {"title": "Hacked"},
            ),
            (
                "DELETE",
                f"/api/events/{self.event_a1.id}/landing-page/sections/{sec_a1['id']}",
                None,
            ),
            (
                "PUT",
                f"/api/events/{self.event_a1.id}/landing-page/sections/reorder",
                {"section_ids": [sec_a1["id"]]},
            ),
        ]:
            resp = _asgi_request(
                method,
                path,
                json_body=body,
                headers=self._auth_header(self.org_b.id),
            )
            self.assertEqual(resp.status_code, 404, f"{method} {path} returned {resp.status_code}")

        # 13. Cross-event section modification (even by same org!) rejected with 404
        cross_patch = _asgi_request(
            "PATCH",
            f"/api/events/{self.event_a2.id}/landing-page/sections/{sec_a1['id']}",
            json_body={"title": "Wrong Event"},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(cross_patch.status_code, 404)

        cross_delete = _asgi_request(
            "DELETE",
            f"/api/events/{self.event_a2.id}/landing-page/sections/{sec_a1['id']}",
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(cross_delete.status_code, 404)

        cross_reorder = _asgi_request(
            "PUT",
            f"/api/events/{self.event_a2.id}/landing-page/sections/reorder",
            json_body={"section_ids": [sec_a2["id"], sec_a1["id"]]},
            headers=self._auth_header(self.org_a.id),
        )
        self.assertEqual(cross_reorder.status_code, 404)

        # 15. Unauthenticated user cannot access private preview or other endpoints
        unauth_preview = _asgi_request(
            "GET", f"/api/events/{self.event_a1.id}/landing-page/preview"
        )
        self.assertEqual(unauth_preview.status_code, 401)
        self.assertEqual(
            _asgi_request("GET", f"/api/events/{self.event_a1.id}/landing-page").status_code,
            401,
        )


if __name__ == "__main__":
    unittest.main()
