import os
import re
import sys
import uuid
from pathlib import Path

import psycopg
from dotenv import dotenv_values
from psycopg import sql
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[1]
BASE_URL = os.environ.get("DATABASE_URL") or dotenv_values(
    BACKEND_DIR / ".env"
).get("DATABASE_URL")
DATABASE_NAME_RE = re.compile(r"^event_platform_qa_e2e_[a-f0-9]{12}$")


def _base_url():
    if not BASE_URL:
        raise RuntimeError("backend/.env must configure DATABASE_URL for local PostgreSQL.")
    base_url = make_url(BASE_URL)
    if not base_url.drivername.startswith("postgresql"):
        raise RuntimeError("E2E database provisioning requires PostgreSQL.")
    if (base_url.host or "").lower() not in {"localhost", "127.0.0.1", "::1"}:
        raise RuntimeError("E2E database provisioning only permits loopback PostgreSQL.")
    return base_url


def _maintenance_url():
    base = _base_url()
    return base.set(database="postgres").render_as_string(
        hide_password=False
    ).replace("postgresql+psycopg://", "postgresql://", 1)


def provision():
    base = _base_url()
    name = f"event_platform_qa_e2e_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(_maintenance_url()) as connection:
        connection.autocommit = True
        if connection.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (name,)
        ).fetchone():
            raise RuntimeError("Generated E2E database already exists; refusing reuse.")
        connection.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    print(base.set(database=name).render_as_string(hide_password=False))


def cleanup(name):
    if not DATABASE_NAME_RE.fullmatch(name):
        raise RuntimeError("Refusing to remove a database not created by this E2E runner.")
    if name == _base_url().database:
        raise RuntimeError("Refusing to remove the configured application database.")
    with psycopg.connect(_maintenance_url()) as connection:
        connection.autocommit = True
        if not connection.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (name,)
        ).fetchone():
            print("Isolated E2E database was already removed.")
            return
        connection.execute(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
            "WHERE datname = %s AND pid <> pg_backend_pid()",
            (name,),
        )
        connection.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))
    print("Isolated E2E database removed.")


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "provision":
        provision()
    elif len(sys.argv) == 3 and sys.argv[1] == "cleanup":
        cleanup(sys.argv[2])
    else:
        raise SystemExit("Usage: e2e_database.py provision | cleanup <generated-db-name>")
