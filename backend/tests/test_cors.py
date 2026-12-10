import json
from typing import Any
import unittest

import anyio
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import Settings, settings
from app.main import app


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

        async def receive() -> dict[str, Any]:
            return {"type": "http.request", "body": b"", "more_body": False}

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


class TestCORSConfiguration(unittest.TestCase):
    """Verify CORS settings parsing, middleware registration, and preflight handling."""

    _DUMMY_REQUIRED = {
        "DATABASE_URL": "postgresql+psycopg://user:pass@localhost:5432/test_db",
        "JWT_SECRET": "test-jwt-secret-key-minimum-32-chars",
    }

    def test_cors_origins_parsing_variants(self) -> None:
        default_settings = Settings(_env_file=None, **self._DUMMY_REQUIRED)
        self.assertEqual(
            default_settings.cors_origins,
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        )

        csv_settings = Settings(
            _env_file=None,
            CORS_ORIGINS=" http://localhost:5173/ , http://127.0.0.1:5173/ ",
            **self._DUMMY_REQUIRED,
        )
        self.assertEqual(
            csv_settings.cors_origins,
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        )

        json_settings = Settings(
            _env_file=None,
            CORS_ORIGINS='["http://localhost:5173/", "http://127.0.0.1:5173"]',
            **self._DUMMY_REQUIRED,
        )
        self.assertEqual(
            json_settings.cors_origins,
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        )

        list_settings = Settings(
            _env_file=None,
            CORS_ORIGINS=["http://localhost:5173/", "http://127.0.0.1:5173"],
            **self._DUMMY_REQUIRED,
        )
        self.assertEqual(
            list_settings.cors_origins,
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        )

        empty_settings = Settings(
            _env_file=None,
            CORS_ORIGINS="   ",
            **self._DUMMY_REQUIRED,
        )
        self.assertEqual(empty_settings.cors_origins, [])

    def test_single_cors_middleware_registered(self) -> None:
        cors_middlewares = [
            mw for mw in app.user_middleware if mw.cls is CORSMiddleware
        ]
        self.assertEqual(len(cors_middlewares), 1)
        self.assertIn("http://localhost:5173", settings.cors_origins)
        self.assertIn("http://127.0.0.1:5173", settings.cors_origins)

    def test_preflight_allows_configured_origins_and_headers(self) -> None:
        for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
            for path, req_method in (
                ("/api/auth/login", "POST"),
                ("/api/dashboard/summary", "GET"),
            ):
                response = _asgi_request(
                    "OPTIONS",
                    path,
                    headers={
                        "Origin": origin,
                        "Access-Control-Request-Method": req_method,
                        "Access-Control-Request-Headers": "Authorization, Content-Type",
                    },
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    response.headers.get("access-control-allow-origin"), origin
                )
                allow_headers = {
                    h.strip().lower()
                    for h in response.headers.get(
                        "access-control-allow-headers", ""
                    ).split(",")
                    if h.strip()
                }
                self.assertIn("authorization", allow_headers)
                self.assertIn("content-type", allow_headers)
                allow_methods = {
                    m.strip().upper()
                    for m in response.headers.get(
                        "access-control-allow-methods", ""
                    ).split(",")
                    if m.strip()
                }
                for expected_method in (
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                    "OPTIONS",
                ):
                    self.assertIn(expected_method, allow_methods)
                self.assertNotEqual(
                    response.headers.get("access-control-allow-credentials"), "true"
                )

    def test_disallowed_origin_is_rejected(self) -> None:
        response = _asgi_request(
            "OPTIONS",
            "/api/auth/login",
            headers={
                "Origin": "http://evil.example.com",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        self.assertNotIn("access-control-allow-origin", response.headers)
        self.assertEqual(response.status_code, 400)

    def test_health_endpoints_preserve_behavior_and_cors_headers(self) -> None:
        for path in ("/", "/health/db"):
            response = _asgi_request(
                "GET",
                path,
                headers={"Origin": "http://localhost:5173"},
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                response.headers.get("access-control-allow-origin"),
                "http://localhost:5173",
            )


if __name__ == "__main__":
    unittest.main()
