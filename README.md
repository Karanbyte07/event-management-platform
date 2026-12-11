# Event Management & Registration Platform

An event management application for organizations to publish events, configure public event pages and registration forms, manage ticket capacity, and review participant registrations.

## Features

- Organization signup, login, and an authenticated workspace dashboard.
- Event creation, editing, publishing, unpublishing, cancellation, and deletion.
- Landing-page builder with reorderable, configurable sections and theme settings.
- Dynamic registration-form builder and ticket-category/capacity management.
- Public event pages and participant registration without requiring an account.
- Organizer participant search, filters, pagination, participant details, and CSV export.
- Event analytics for registration totals, ticket-category distribution, and capacity.
- Optional participant confirmation email configuration through SMTP.

Analytics reflect the metrics supplied by the backend; the application does not currently provide registration time-series charts or a status-breakdown report.

## Technology

- **Frontend:** React 19, Vite 8, React Router 7, Axios, Tailwind CSS 4, and lucide-react.
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2, and Alembic.
- **Database:** PostgreSQL, accessed with psycopg.
- **Authentication:** JWT bearer tokens and Argon2 password hashing.

## Architecture

The React single-page application calls the FastAPI JSON API under `/api`. The frontend uses a shared Axios client; authenticated requests attach the bearer token, while public event retrieval and registration are available without signing in. The backend owns validation, registration availability and capacity rules, and organization/event authorization. PostgreSQL stores organizations, events, landing pages and sections, registration forms, ticket categories, registrations, and registration answers.

## Project structure

```text
.
├── backend/
│   ├── alembic/                 # Database migration environment and revisions
│   ├── app/
│   │   ├── core/                # Settings and security
│   │   ├── db/                  # SQLAlchemy base and sessions
│   │   ├── dependencies/        # Authentication and request dependencies
│   │   ├── models/              # Database entities and relationships
│   │   ├── routers/             # FastAPI route handlers
│   │   ├── schemas/             # Pydantic request/response contracts
│   │   └── services/            # Business logic
│   ├── tests/
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/             # Authentication context
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/            # API integration
│   │   └── utils/
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

## Prerequisites

- Python 3.10 or later (use a version compatible with the pinned backend dependencies).
- Node.js `^20.19.0` or `>=22.12.0`, as required by the installed Vite 8 version, and npm.
- PostgreSQL.

The project does not pin a PostgreSQL server version. Create a database and database user before starting the backend.

## Backend setup

From the repository root, in PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` with the local database connection and a private JWT signing secret (at least 32 characters). Then, from the `backend` directory, apply migrations and start the API:

```powershell
alembic upgrade head
python -m uvicorn app.main:app --reload
```

For macOS/Linux, activate the environment with `source .venv/bin/activate` and copy the sample file with `cp .env.example .env`; the remaining commands are the same.

## Frontend setup

In a second terminal, from the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

The Vite development server prints the local URL when it starts. To create a production build:

```powershell
npm run build
```

The frontend also provides `npm run lint`.

## Environment variables

Copy the example files and replace placeholders locally. Do not commit `.env` files.

### Backend (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy PostgreSQL URL, for example `postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE`. |
| `TEST_DATABASE_URL` | Separate PostgreSQL database for backend integration tests. Its database name must contain `test` or `qa` and must differ from `DATABASE_URL`. |
| `JWT_SECRET` | Private signing secret; must be at least 32 characters. |
| `JWT_ALGORITHM` | JWT signing algorithm. The backend currently allows `HS256`. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Positive access-token lifetime in minutes (default: 30). |
| `CORS_ORIGINS` | Allowed browser origins; accepts a comma-separated list or JSON string list. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | Optional SMTP connection and sender configuration for participant confirmation email. |
| `SMTP_USE_TLS` | Whether SMTP transport uses TLS (default: true). |

### Frontend (`frontend/.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | API base URL, including `/api` (example configuration: `http://localhost:8000/api`). Defaults to that local URL when unset. |

## API documentation

With the backend running, use FastAPI Swagger UI at `http://localhost:8000/docs` or the OpenAPI schema at `http://localhost:8000/openapi.json`.

## Database and security

Alembic migrations create the PostgreSQL schema. The main entities are organizations, events, landing pages/sections, registration forms, ticket categories, registrations, and registration answers. Foreign keys and database constraints enforce key relationships and validity rules; event and participant operations are scoped to the authenticated organization by the backend.

Passwords are hashed with Argon2. Organizer endpoints use JWT bearer authentication; public event retrieval and registration routes do not require a JWT. Frontend route protection is for user experience only—the backend remains responsible for authorization. Configure a strong private signing secret, restrict CORS origins to trusted frontends, and keep all environment files out of version control.

## Checks

Run backend tests from `backend` after setting `TEST_DATABASE_URL` to a dedicated PostgreSQL database in `.env` or the current PowerShell environment. The test suite refuses to fall back to `DATABASE_URL`, requires a database name containing `test` or `qa`, and rejects a database matching `DATABASE_URL`.

```powershell
# Set this to the dedicated test database, never to DATABASE_URL.
$env:TEST_DATABASE_URL = "postgresql+psycopg://USER:PASSWORD@localhost:5432/event_platform_test"
$env:DATABASE_URL = $env:TEST_DATABASE_URL
alembic upgrade head
Remove-Item Env:DATABASE_URL
python -m unittest discover -s tests -v
```

The test database must exist before applying migrations. Do not point `TEST_DATABASE_URL` at a production or development database.

Run frontend lint/build from `frontend`:

```powershell
npm run lint
npm run build
```

Frontend unit tests use Node's built-in test runner and can be run with `node --test`.

## Future improvements

Payment processing, QR-based ticketing, and editable organization profile settings are not currently implemented.
