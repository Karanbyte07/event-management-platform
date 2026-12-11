from datetime import timedelta
import json
from typing import Any
import unittest
import uuid

import anyio
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from test_db_config import configure_test_database

configure_test_database()

from app.core.security import create_access_token
from app.db.session import engine, get_db
from app.main import app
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


class TestOrganizationAuthAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.test_email_raw = f"TechClub.{uuid.uuid4().hex[:8]}@example.com"
        self.test_email = self.test_email_raw.lower()
        self.signup_payload = {
            "name": "Tech Club",
            "email": self.test_email_raw,
            "phone": "9876543210",
            "password": "StrongPassword@123",
            "logo_url": None,
            "description": "College technical society",
        }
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

    def _signup_default(self) -> ASGIResponse:
        return _asgi_request("POST", "/api/auth/signup", json_body=self.signup_payload)

    def _login(self, email: str, password: str) -> ASGIResponse:
        return _asgi_request(
            "POST",
            "/api/auth/login",
            json_body={"email": email, "password": password},
        )

    # --- SIGNUP TESTS ---

    def test_signup_success_hashes_password_and_hides_password_hash(self) -> None:
        resp = self._signup_default()
        self.assertEqual(resp.status_code, 201)

        data = resp.json()
        self.assertIsInstance(data["id"], int)
        self.assertEqual(data["name"], "Tech Club")
        self.assertEqual(data["email"], self.test_email)
        self.assertEqual(data["phone"], "9876543210")
        self.assertIsNone(data["logo_url"])
        self.assertEqual(data["description"], "College technical society")
        self.assertIn("created_at", data)
        self.assertNotIn("password", data)
        self.assertNotIn("password_hash", data)

        org = self.db.scalar(
            select(Organization).where(Organization.email == self.test_email)
        )
        self.assertIsNotNone(org)
        self.assertTrue(org.password_hash.startswith("$argon2"))
        self.assertNotEqual(org.password_hash, self.signup_payload["password"])

    def test_signup_duplicate_email_returns_409(self) -> None:
        first = self._signup_default()
        self.assertEqual(first.status_code, 201)

        duplicate_payload = {
            **self.signup_payload,
            "email": self.test_email.upper(),
        }
        second = _asgi_request("POST", "/api/auth/signup", json_body=duplicate_payload)
        self.assertEqual(second.status_code, 409)

    def test_signup_invalid_email_returns_422(self) -> None:
        bad_payload = {**self.signup_payload, "email": "not-an-email"}
        resp = _asgi_request("POST", "/api/auth/signup", json_body=bad_payload)
        self.assertEqual(resp.status_code, 422)

    def test_signup_short_password_returns_422(self) -> None:
        bad_payload = {**self.signup_payload, "password": "short"}
        resp = _asgi_request("POST", "/api/auth/signup", json_body=bad_payload)
        self.assertEqual(resp.status_code, 422)

    # --- LOGIN TESTS ---

    def test_login_success_returns_bearer_token_with_org_id_subject(self) -> None:
        signup_resp = self._signup_default()
        org_id = signup_resp.json()["id"]

        login_resp = self._login(self.test_email.upper(), "StrongPassword@123")
        self.assertEqual(login_resp.status_code, 200)

        token_data = login_resp.json()
        self.assertEqual(token_data["token_type"], "bearer")
        self.assertGreater(token_data["expires_in"], 0)
        self.assertTrue(token_data["access_token"])

        me_resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token_data['access_token']}"},
        )
        self.assertEqual(me_resp.status_code, 200)
        self.assertEqual(me_resp.json()["id"], org_id)

        from app.core.security import decode_access_token

        decoded = decode_access_token(token_data["access_token"])
        self.assertEqual(decoded["sub"], str(org_id))

    def test_login_wrong_password_returns_401(self) -> None:
        self._signup_default()
        resp = self._login(self.test_email, "WrongPassword@123")
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_login_unknown_email_returns_401_with_same_message(self) -> None:
        self._signup_default()
        wrong_pw = self._login(self.test_email, "WrongPassword@123")
        unknown_email = self._login("nobody@example.com", "StrongPassword@123")

        self.assertEqual(unknown_email.status_code, 401)
        self.assertEqual(unknown_email.headers.get("www-authenticate"), "Bearer")
        self.assertEqual(unknown_email.json()["detail"], wrong_pw.json()["detail"])

    # --- PROFILE (/api/auth/me) TESTS ---

    def test_me_valid_token_returns_own_profile(self) -> None:
        signup_data = self._signup_default().json()
        access_token = self._login(self.test_email, "StrongPassword@123").json()[
            "access_token"
        ]

        resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        self.assertEqual(resp.status_code, 200)
        profile = resp.json()
        self.assertEqual(profile["id"], signup_data["id"])
        self.assertEqual(profile["email"], self.test_email)
        self.assertEqual(profile["name"], "Tech Club")
        self.assertNotIn("password_hash", profile)
        self.assertNotIn("password", profile)

    def test_me_missing_token_returns_401(self) -> None:
        resp = _asgi_request("GET", "/api/auth/me")
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_me_invalid_token_returns_401(self) -> None:
        resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": "Bearer not.a.valid.jwt"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_me_expired_token_returns_401(self) -> None:
        org_id = self._signup_default().json()["id"]
        expired = create_access_token(
            subject=str(org_id), expires_delta=timedelta(seconds=-10)
        )
        resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {expired}"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_me_tampered_token_returns_401(self) -> None:
        org_id = self._signup_default().json()["id"]
        token = create_access_token(subject=str(org_id))
        header, payload, signature = token.split(".")
        tampered_sig = ("A" if signature[0] != "A" else "B") + signature[1:]
        tampered = f"{header}.{payload}.{tampered_sig}"

        resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {tampered}"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_me_deleted_organization_token_returns_401(self) -> None:
        org_id = self._signup_default().json()["id"]
        token = create_access_token(subject=str(org_id))

        self.db.execute(delete(Organization).where(Organization.id == org_id))
        self.db.commit()

        resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")

    def test_me_non_numeric_subject_token_returns_401(self) -> None:
        bad_sub_token = create_access_token(subject="not-an-integer-id")
        resp = _asgi_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {bad_sub_token}"},
        )
        self.assertEqual(resp.status_code, 401)
        self.assertEqual(resp.headers.get("www-authenticate"), "Bearer")


if __name__ == "__main__":
    unittest.main()
