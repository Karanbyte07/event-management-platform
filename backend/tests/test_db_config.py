import atexit
import os
from pathlib import Path
import unittest

from dotenv import dotenv_values
from sqlalchemy.engine import make_url

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
_configured_test_target: tuple[str, int | None, str] | None = None


def _database_target(database_url: str) -> tuple[str, int | None, str]:
    url = make_url(database_url)
    return ((url.host or "").lower(), url.port, url.database or "")


def _database_name(database_url: str) -> str:
    return (make_url(database_url).database or "").lower()


def validate_test_database_url(
    test_database_url: str | None,
    configured_database_url: str | None,
) -> tuple[str, int | None, str]:
    if not test_database_url:
        raise RuntimeError(
            "Set TEST_DATABASE_URL to a dedicated PostgreSQL test database before "
            "running backend integration tests."
        )

    test_url = make_url(test_database_url)
    database_name = (test_url.database or "").lower()
    if not test_url.drivername.startswith("postgresql") or not database_name:
        raise RuntimeError("TEST_DATABASE_URL must target a PostgreSQL database.")
    if "test" not in database_name and "qa" not in database_name:
        raise RuntimeError(
            "The TEST_DATABASE_URL database name must contain 'test' or 'qa'."
        )

    target = _database_target(test_database_url)
    if (
        configured_database_url
        and database_name == _database_name(configured_database_url)
    ):
        raise RuntimeError(
            "TEST_DATABASE_URL must not point to the configured DATABASE_URL database."
        )
    return target


def configure_test_database() -> None:
    global _configured_test_target

    dotenv = dotenv_values(ENV_FILE)
    test_database_url = os.environ.get("TEST_DATABASE_URL") or dotenv.get(
        "TEST_DATABASE_URL"
    )
    configured_urls = [
        dotenv.get("DATABASE_URL"),
        os.environ.get("DATABASE_URL"),
    ]
    distinct_configured_urls = list(
        dict.fromkeys(url for url in configured_urls if url)
    )

    target = validate_test_database_url(test_database_url, None)

    if _configured_test_target is not None:
        if target != _configured_test_target:
            raise RuntimeError(
                "A different test database was already configured in this process."
            )
        return

    for configured_url in distinct_configured_urls:
        if _database_name(test_database_url) == _database_name(configured_url):
            raise RuntimeError(
                "TEST_DATABASE_URL must not point to the configured DATABASE_URL database."
            )

    os.environ["DATABASE_URL"] = test_database_url
    _configured_test_target = target
    from app.db.session import engine

    atexit.register(engine.dispose)


class TestDatabaseConfiguration(unittest.TestCase):
    def test_requires_an_explicit_test_database(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "Set TEST_DATABASE_URL"):
            validate_test_database_url(None, "postgresql+psycopg://localhost/app")

    def test_rejects_non_test_database_name(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "must contain"):
            validate_test_database_url(
                "postgresql+psycopg://localhost/event_platform",
                "postgresql+psycopg://localhost/event_platform_dev",
            )

    def test_rejects_same_database_as_application(self) -> None:
        database_url = "postgresql+psycopg://localhost/event_platform_test"
        with self.assertRaisesRegex(RuntimeError, "must not point"):
            validate_test_database_url(database_url, database_url)

    def test_rejects_same_database_even_when_host_alias_differs(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "must not point"):
            validate_test_database_url(
                "postgresql+psycopg://localhost/event_platform_test",
                "postgresql+psycopg://127.0.0.1:5432/event_platform_test",
            )

    def test_accepts_separate_test_database(self) -> None:
        target = validate_test_database_url(
            "postgresql+psycopg://localhost/event_platform_test",
            "postgresql+psycopg://localhost/event_platform",
        )
        self.assertEqual(target, ("localhost", None, "event_platform_test"))
