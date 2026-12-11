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
- Participant confirmation email trigger with SMTP configuration support; trigger and failure handling are tested, but actual SMTP delivery has not been verified.
- PNG, JPEG, and WebP uploads for organization logos, event banners/logos, and landing-page images.

Analytics reflect the metrics supplied by the backend; the application does not currently provide registration time-series charts or a status-breakdown report.

## Technology

- **Frontend:** React 19 and React DOM, Vite 8, React Router 7, Axios, Tailwind CSS 4, and lucide-react.
- **Backend:** Python, FastAPI, Uvicorn, Pydantic v2 and pydantic-settings, SQLAlchemy 2, Alembic, and psycopg 3.
- **Supporting backend packages:** Pillow and `python-multipart` for validated image uploads; `email-validator` and `python-dotenv` for validation and environment loading.
- **Authentication and security:** PyJWT for JWT tokens and `pwdlib[argon2]` for password hashing.
- **Database:** PostgreSQL.
- **Testing:** Python `unittest`, Node's built-in test runner for frontend unit tests, and Playwright for browser end-to-end tests.

React's component model and React Router organize the browser interface and routes; Vite runs the frontend development server and builds production assets. Axios centralizes HTTP calls, Tailwind CSS supplies utility-based styling, and lucide-react provides icons. FastAPI defines the JSON API and request validation, while Pydantic validates API data. SQLAlchemy maps application records to PostgreSQL, Alembic applies versioned schema changes, and PostgreSQL provides relational constraints and transactions for registration capacity. Pillow validates decoded image content, `python-multipart` parses upload forms, PyJWT supports bearer authentication, and `pwdlib[argon2]` hashes passwords. The test tools match the project's existing backend, frontend, and real-browser test suites.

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
│   │   ├── services/            # Business logic, including image validation/storage
│   │   └── utils/               # Shared backend utilities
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
│   ├── e2e/                     # Playwright test and isolated database runner
│   ├── playwright.config.js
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

Edit `.env` (that is `backend/.env` from the repository root) with the local database connection and a private JWT signing secret (at least 32 characters). Then, from the `backend` directory, apply migrations and start the API:

```powershell
alembic upgrade head
python -m uvicorn app.main:app --reload
```

For macOS/Linux, activate the environment with `source .venv/bin/activate` and copy the sample file with `cp .env.example .env`; the remaining commands are the same.

## Database migrations

With the backend virtual environment active and `backend/.env` configured, run migration commands from the `backend` directory:

```powershell
alembic upgrade head
alembic current
```

`alembic upgrade head` applies all pending migrations to the database selected by `DATABASE_URL`; `alembic current` reports its current revision. Apply migrations before starting the API after a fresh setup or schema update.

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

## Environment variables

Copy the example files and replace placeholders locally. Do not commit `.env` files.

### Backend (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy PostgreSQL URL, for example `postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE`. |
| `JWT_SECRET` | Private signing secret; must be at least 32 characters. |
| `JWT_ALGORITHM` | JWT signing algorithm. The backend currently allows `HS256`. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Positive access-token lifetime in minutes (default: 30). |
| `CORS_ORIGINS` | Allowed browser origins; accepts a comma-separated list or JSON string list. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | SMTP connection and sender configuration for participant confirmation email. |
| `SMTP_USE_TLS` | Whether SMTP transport uses TLS (default: true). |
| `MEDIA_DIRECTORY` | Filesystem directory for uploaded images (default: `backend/media`). |
| `MEDIA_MAX_UPLOAD_BYTES` | Maximum upload size in bytes (default: `5242880`, 5 MiB). |
| `MEDIA_MAX_IMAGE_PIXELS` | Maximum decoded image dimensions in pixels (default: `20000000`). |

The confirmation-email trigger and SMTP failure handling are tested with mocked transport. A failed email attempt does not undo a successful registration. **Actual SMTP delivery has not been verified because sandbox credentials and a controlled inbox were unavailable.** No delivery is claimed. To enable and check delivery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, and `SMTP_USE_TLS` in the backend environment; set `SMTP_USERNAME` and `SMTP_PASSWORD` if the SMTP provider requires authentication. Then submit a test registration to an inbox controlled by the test operator and confirm receipt in the sandbox. Never commit real SMTP credentials.

Uploaded file content is decoded and validated as PNG, JPEG, or WebP; filenames are generated by the server, and files over the configured size or pixel limit are rejected. Organization logos remain private to their owner. Event and landing-page media are public only while the associated event is published. Existing HTTP(S) image URLs remain supported.

### Frontend (`frontend/.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | API base URL, including `/api` (example configuration: `http://localhost:8000/api`). Defaults to that local URL when unset. |

## API documentation

With the backend running, use FastAPI Swagger UI at `http://localhost:8000/docs` or the OpenAPI schema at `http://localhost:8000/openapi.json`.

## Database and security

Alembic migrations create the PostgreSQL schema. Foreign keys and database constraints enforce key relationships and validity rules; event and participant operations are scoped to the authenticated organization by the backend.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ EVENTS : owns
    ORGANIZATIONS ||--o{ MEDIA_ASSETS : owns
    EVENTS ||--o| LANDING_PAGES : configures
    LANDING_PAGES ||--o{ LANDING_SECTIONS : contains
    EVENTS ||--o| REGISTRATION_FORMS : configures
    EVENTS ||--o{ TICKET_CATEGORIES : offers
    EVENTS ||--o{ REGISTRATIONS : receives
    TICKET_CATEGORIES ||--o{ REGISTRATIONS : classifies
    REGISTRATIONS ||--o{ REGISTRATION_ANSWERS : records
    EVENTS o|--o{ MEDIA_ASSETS : uses
```

Each media asset belongs to an organization and may optionally belong to an event (organization logos do not have an event).

Passwords are hashed with Argon2. Organizer endpoints use JWT bearer authentication; public event retrieval and registration routes do not require a JWT. Frontend route protection is for user experience only—the backend remains responsible for authorization. Configure a strong private signing secret, restrict CORS origins to trusted frontends, and keep all environment files out of version control.

### Disposable test account

The disposable browser-test account uses a timestamped `qa-org-<timestamp>@example.com` address and password `TestPass123!`. It is not a persistent hosted account; do not reuse this password outside disposable testing.

### Known issues

- Media is stored outside PostgreSQL on the local filesystem. A production multi-instance deployment must configure a durable shared media volume or equivalent storage before scaling out.
- Organization logo uploads are supported in signup and settings; editing other organization profile fields remains unsupported.
- SMTP delivery is inactive unless the required host and sender settings are configured. Trigger and failure handling tests use mocked transport; actual sandbox delivery remains unverified because sandbox credentials were unavailable.

### Assumptions and unverified items

- The original Addon Shareware assignment PDF was not present in the workspace, so the README and available QA report cannot verify deliverables not explicitly supplied in the remediation requests.

### Not implemented (assignment status unknown)

- Payments, QR ticketing, time-series charts, and registration-status charts are not implemented. Their mandatory/optional status cannot be confirmed without the original assignment PDF.

## Current QA status

The requirement review, SMTP delivery limitation, and submission assessment are documented in [`docs/QA_AUDIT_REPORT.md`](docs/QA_AUDIT_REPORT.md) and [`docs/FINAL_QA_SUMMARY.md`](docs/FINAL_QA_SUMMARY.md).
