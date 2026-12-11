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
- Participant confirmation email trigger with environment-configured SMTP delivery.
- PNG, JPEG, and WebP uploads for organization logos, event banners/logos, and landing-page images.

Analytics reflect the metrics supplied by the backend; the application does not currently provide registration time-series charts or a status-breakdown report.

## Technology

- **Frontend:** React 19, Vite 8, React Router 7, Axios, Tailwind CSS 4, and lucide-react.
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2, and Alembic.
- **Database:** PostgreSQL, accessed with psycopg.
- **Authentication:** JWT bearer tokens and Argon2 password hashing.

React and Vite provide a responsive single-page interface and fast local development. FastAPI provides typed request validation, SQLAlchemy/Alembic handle relational persistence and versioned schema changes, and PostgreSQL supports transactional capacity enforcement and organization-scoped records.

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
│   │   └── services/            # Business logic, including image validation/storage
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
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | SMTP connection and sender configuration for participant confirmation email. |
| `SMTP_USE_TLS` | Whether SMTP transport uses TLS (default: true). |
| `MEDIA_DIRECTORY` | Filesystem directory for uploaded images (default: `backend/media`). |
| `MEDIA_MAX_UPLOAD_BYTES` | Maximum upload size in bytes (default: `5242880`, 5 MiB). |
| `MEDIA_MAX_IMAGE_PIXELS` | Maximum decoded image dimensions in pixels (default: `20000000`). |

Leave SMTP values blank to disable delivery locally. For delivery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, and `SMTP_USE_TLS` in the backend environment. Credentials are read from environment variables, not source code. For a sandbox check, use a controlled test registration inbox and verify delivery in the sandbox; an API trigger alone does not prove delivery.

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
    EVENTS ||--o{ MEDIA_ASSETS : uses
```

Passwords are hashed with Argon2. Organizer endpoints use JWT bearer authentication; public event retrieval and registration routes do not require a JWT. Frontend route protection is for user experience only—the backend remains responsible for authorization. Configure a strong private signing secret, restrict CORS origins to trusted frontends, and keep all environment files out of version control.

### Disposable test account

The Playwright run creates an isolated organization account with a timestamped `qa-org-<timestamp>@example.com` address and password `TestPass123!`. Its generated PostgreSQL database and all records are removed after the run, so these credentials are not a persistent hosted account. For manual review, create an organization through signup in a dedicated local test database; do not reuse the E2E password outside disposable testing.

### Assumptions and limitations

- The original assignment PDF was not present in the workspace. The QA report evaluates requirements explicitly provided in the remediation requests and does not infer unprovided requirements.
- Media is stored outside PostgreSQL on the local filesystem. A production multi-instance deployment must configure a durable shared media volume or equivalent storage before scaling out.
- Organization logo uploads are supported in signup and settings; editing other organization profile fields remains unsupported.
- SMTP is disabled unless configured. Automated tests mock transport; actual sandbox delivery must be separately confirmed.
- Payments, QR ticketing, time-series charts, and registration-status charts are not implemented. Their mandatory/optional status cannot be confirmed without the original assignment PDF.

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

The Playwright suite uses the actual frontend and backend with a uniquely named local PostgreSQL database. The runner requires `backend/.env` (or `DATABASE_URL` in the environment) to point to a loopback PostgreSQL instance and a role allowed to create/drop databases. It refuses non-loopback hosts and only removes the generated `event_platform_qa_e2e_<id>` database. Screenshots, traces, and downloaded files are written to the ignored `frontend/test-results/` directory.

```powershell
Set-Location frontend
npx playwright install chromium
npm run test:e2e
```

## Current QA status

The detailed requirement matrix, executed test evidence, blocked SMTP delivery check, and submission assessment are maintained in [`docs/QA_AUDIT_REPORT.md`](docs/QA_AUDIT_REPORT.md) and [`docs/FINAL_QA_SUMMARY.md`](docs/FINAL_QA_SUMMARY.md).
