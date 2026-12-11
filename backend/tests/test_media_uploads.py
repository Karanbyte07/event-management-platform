from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
import uuid

import anyio
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.config import settings
from app.core.security import create_access_token, hash_password
from app.db.session import engine, get_db
from app.main import app
from app.models.event import Event
from app.models.media_asset import MediaAsset
from app.models.organization import Organization


class ASGIResponse:
    def __init__(self, status_code: int, headers: dict[str, str], body: bytes) -> None:
        self.status_code = status_code
        self.headers = headers
        self.body = body

    def json(self):
        return json.loads(self.body.decode("utf-8"))


def _request(
    method: str,
    path: str,
    *,
    body: bytes = b"",
    headers: dict[str, str] | None = None,
) -> ASGIResponse:
    request_headers = [
        (key.lower().encode("latin-1"), value.encode("latin-1"))
        for key, value in (headers or {}).items()
    ]
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": request_headers,
        "client": ("127.0.0.1", 50000),
        "server": ("testserver", 80),
    }

    async def call():
        messages = []
        request_sent = False
        response_done = anyio.Event()

        async def receive():
            nonlocal request_sent
            if not request_sent:
                request_sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            await response_done.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            messages.append(message)
            if message["type"] == "http.response.body" and not message.get(
                "more_body", False
            ):
                response_done.set()

        await app(scope, receive, send)
        start = next(item for item in messages if item["type"] == "http.response.start")
        response_body = b"".join(
            item.get("body", b"")
            for item in messages
            if item["type"] == "http.response.body"
        )
        response_headers = {
            key.decode("latin-1").lower(): value.decode("latin-1")
            for key, value in start.get("headers", [])
        }
        return ASGIResponse(start["status"], response_headers, response_body)

    return anyio.run(call)


def _multipart(
    fields: dict[str, str],
    file_content: bytes,
    *,
    filename: str = "image.png",
    content_type: str = "image/png",
) -> tuple[bytes, str]:
    boundary = f"qa-{uuid.uuid4().hex}"
    chunks = []
    for name, value in fields.items():
        chunks.extend(
            [
                f"--{boundary}\r\n".encode(),
                f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode(),
                value.encode(),
                b"\r\n",
            ]
        )
    chunks.extend(
        [
            f"--{boundary}\r\n".encode(),
            (
                f'Content-Disposition: form-data; name="file"; '
                f'filename="{filename}"\r\n'
            ).encode(),
            f"Content-Type: {content_type}\r\n\r\n".encode(),
            file_content,
            b"\r\n",
            f"--{boundary}--\r\n".encode(),
        ]
    )
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _png_bytes(size: tuple[int, int] = (2, 2)) -> bytes:
    image = Image.new("RGB", size, color=(30, 80, 160))
    output = BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def _jpeg_bytes() -> bytes:
    image = Image.new("RGB", (2, 2), color=(200, 30, 60))
    output = BytesIO()
    image.save(output, format="JPEG")
    return output.getvalue()


class TestMediaUploads(unittest.TestCase):
    def setUp(self) -> None:
        self.connection = engine.connect()
        self.transaction = self.connection.begin()
        self.db = Session(
            bind=self.connection,
            join_transaction_mode="create_savepoint",
            autoflush=False,
            autocommit=False,
        )
        self.original_media_directory = settings.MEDIA_DIRECTORY
        self.original_max_upload_bytes = settings.MEDIA_MAX_UPLOAD_BYTES
        self.temp_directory = tempfile.TemporaryDirectory()
        settings.MEDIA_DIRECTORY = Path(self.temp_directory.name)
        settings.MEDIA_MAX_UPLOAD_BYTES = 5 * 1024 * 1024

        def override_get_db():
            yield self.db

        app.dependency_overrides[get_db] = override_get_db
        self.org_a = self._create_org()
        self.org_b = self._create_org()
        self.event = self._create_event(self.org_a.id, "draft")
        self.published_event = self._create_event(self.org_a.id, "published")
        self.db.commit()

    def tearDown(self) -> None:
        app.dependency_overrides.clear()
        self.db.close()
        self.transaction.rollback()
        self.connection.close()
        settings.MEDIA_DIRECTORY = self.original_media_directory
        settings.MEDIA_MAX_UPLOAD_BYTES = self.original_max_upload_bytes
        self.temp_directory.cleanup()

    def _create_org(self) -> Organization:
        organization = Organization(
            name="Upload QA",
            email=f"upload.{uuid.uuid4().hex[:8]}@example.test",
            phone="9876543210",
            password_hash=hash_password("StrongPassword@123"),
        )
        self.db.add(organization)
        self.db.flush()
        return organization

    def _create_event(self, organization_id: int, status: str) -> Event:
        now = datetime.now(timezone.utc)
        event = Event(
            organization_id=organization_id,
            name="Media QA Event",
            slug=f"media-{uuid.uuid4().hex[:10]}",
            description="Media QA event",
            category="Technology",
            start_at=now + timedelta(days=10),
            end_at=now + timedelta(days=11),
            venue="QA Hall",
            mode="offline",
            organizer_name="Upload QA",
            contact_email="organizer@example.test",
            contact_phone="9876543210",
            status=status,
        )
        self.db.add(event)
        self.db.flush()
        return event

    def _auth_header(self, organization_id: int) -> dict[str, str]:
        token = create_access_token(subject=str(organization_id))
        return {"Authorization": f"Bearer {token}"}

    def _upload(
        self,
        *,
        organization_id: int,
        purpose: str,
        event_id: int | None,
        content: bytes,
        filename: str = "image.png",
    ) -> ASGIResponse:
        fields = {"purpose": purpose}
        if event_id is not None:
            fields["event_id"] = str(event_id)
        body, content_type = _multipart(fields, content, filename=filename)
        return _request(
            "POST",
            "/api/media",
            body=body,
            headers={
                **self._auth_header(organization_id),
                "Content-Type": content_type,
            },
        )

    def test_event_upload_is_persisted_private_and_owner_scoped(self) -> None:
        response = self._upload(
            organization_id=self.org_a.id,
            purpose="event_banner",
            event_id=self.event.id,
            content=_png_bytes(),
            filename="../../outside.jpg",
        )
        self.assertEqual(response.status_code, 201, response.body)
        data = response.json()
        self.assertEqual(data["content_type"], "image/png")
        self.assertEqual(self.event.banner_url, data["url"])
        asset = self.db.get(MediaAsset, data["id"])
        self.assertIsNotNone(asset)
        self.assertEqual(asset.organization_id, self.org_a.id)
        self.assertNotIn("/", asset.storage_name)
        self.assertNotIn("\\", asset.storage_name)
        self.assertTrue((settings.media_directory / asset.storage_name).is_file())

        private_url = data["url"]
        self.assertEqual(_request("GET", private_url).status_code, 404)
        own_request = _request(
            "GET", private_url, headers=self._auth_header(self.org_a.id)
        )
        self.assertEqual(own_request.status_code, 200)
        self.assertEqual(own_request.body, _png_bytes())
        self.assertEqual(
            _request(
                "GET", private_url, headers=self._auth_header(self.org_b.id)
            ).status_code,
            404,
        )
        replace_body, content_type = _multipart({}, _png_bytes())
        replace_response = _request(
            "PUT",
            private_url,
            body=replace_body,
            headers={
                **self._auth_header(self.org_b.id),
                "Content-Type": content_type,
            },
        )
        self.assertEqual(replace_response.status_code, 404)

        old_storage_name = asset.storage_name
        replacement_body, content_type = _multipart(
            {}, _jpeg_bytes(), filename="replacement.jpg", content_type="image/jpeg"
        )
        replacement = _request(
            "PUT",
            private_url,
            body=replacement_body,
            headers={
                **self._auth_header(self.org_a.id),
                "Content-Type": content_type,
            },
        )
        self.assertEqual(replacement.status_code, 200, replacement.body)
        self.db.refresh(asset)
        self.assertEqual(replacement.json()["url"], private_url)
        self.assertEqual(asset.content_type, "image/jpeg")
        self.assertNotEqual(asset.storage_name, old_storage_name)
        self.assertFalse((settings.media_directory / old_storage_name).exists())
        self.assertTrue((settings.media_directory / asset.storage_name).is_file())

    def test_upload_rejects_an_event_owned_by_another_organization(self) -> None:
        response = self._upload(
            organization_id=self.org_b.id,
            purpose="event_banner",
            event_id=self.event.id,
            content=_png_bytes(),
        )
        self.assertEqual(response.status_code, 404)

    def test_published_event_media_is_public(self) -> None:
        response = self._upload(
            organization_id=self.org_a.id,
            purpose="landing_image",
            event_id=self.published_event.id,
            content=_png_bytes(),
        )
        self.assertEqual(response.status_code, 201, response.body)
        public_response = _request("GET", response.json()["url"])
        self.assertEqual(public_response.status_code, 200)
        self.assertEqual(public_response.headers["content-type"], "image/png")

    def test_invalid_image_content_is_rejected(self) -> None:
        response = self._upload(
            organization_id=self.org_a.id,
            purpose="event_logo",
            event_id=self.event.id,
            content=b"not an image",
        )
        self.assertEqual(response.status_code, 422)
        self.assertEqual(
            self.db.scalar(select(MediaAsset.id).where(MediaAsset.event_id == self.event.id)),
            None,
        )

    def test_oversized_image_is_rejected_before_storage(self) -> None:
        settings.MEDIA_MAX_UPLOAD_BYTES = 100
        response = self._upload(
            organization_id=self.org_a.id,
            purpose="event_banner",
            event_id=self.event.id,
            content=_png_bytes((100, 100)),
        )
        self.assertEqual(response.status_code, 413)
        self.assertEqual(
            self.db.scalar(select(MediaAsset.id).where(MediaAsset.event_id == self.event.id)),
            None,
        )
        self.assertEqual(list(settings.media_directory.iterdir()), [])

    def test_signup_with_logo_stores_a_private_organization_image(self) -> None:
        body, content_type = _multipart(
            {
                "name": "New Upload Org",
                "email": f"signup.{uuid.uuid4().hex[:8]}@example.com",
                "phone": "9876543210",
                "password": "StrongPassword@123",
            },
            _png_bytes(),
        )
        response = _request(
            "POST",
            "/api/auth/signup-with-logo",
            body=body,
            headers={"Content-Type": content_type},
        )
        self.assertEqual(response.status_code, 201, response.body)
        organization = self.db.get(Organization, response.json()["id"])
        self.assertTrue(organization.logo_url.startswith("/api/media/"))
        self.assertEqual(_request("GET", organization.logo_url).status_code, 404)
        owner_response = _request(
            "GET",
            organization.logo_url,
            headers=self._auth_header(organization.id),
        )
        self.assertEqual(owner_response.status_code, 200)

    def test_signup_with_logo_returns_validation_error_for_invalid_form_data(self) -> None:
        body, content_type = _multipart(
            {
                "name": "Invalid Signup Org",
                "email": "not-an-email",
                "phone": "9876543210",
                "password": "StrongPassword@123",
            },
            _png_bytes(),
        )
        response = _request(
            "POST",
            "/api/auth/signup-with-logo",
            body=body,
            headers={"Content-Type": content_type},
        )
        self.assertEqual(response.status_code, 422)
        self.assertEqual(
            self.db.scalar(
                select(Organization.id).where(
                    Organization.name == "Invalid Signup Org"
                )
            ),
            None,
        )


if __name__ == "__main__":
    unittest.main()
