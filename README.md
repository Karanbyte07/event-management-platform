# Event Management & Registration Platform

A full-stack event management platform that allows organizations to create and manage events, build customizable event landing pages, configure registration forms, manage free ticket categories, and handle participant registrations through public event pages.

The platform provides an organizer dashboard for managing events, tracking registrations, viewing analytics, and managing participant information.

## Demo

- **Live application:** [event-management-platform-three-pied.vercel.app](https://event-management-platform-three-pied.vercel.app/)
- **Video walkthrough:** [Watch the project demo on YouTube](https://youtu.be/qufYiHWB7D8)

## Features

### 1. Organization Authentication
- Organization registration and login.
- Secure password hashing using Argon2.
- JWT-based authentication.
- Protected organizer routes.
- Organization-level data isolation.

### 2. Organizer Dashboard
- Overview of organization events.
- Dashboard statistics.
- Recent, upcoming, and past events.
- Quick access to event management features.

### 3. Event Management
- Create, view, edit, publish, unpublish, cancel, and delete events.
- Event title, description, date, time, and venue details.
- Unique public event URLs using slugs.
- Event banner and logo image uploads.
- Registration schedule and event capacity management.

### 4. Landing Page Builder
- Create customizable landing pages for events.
- Add, edit, remove, and reorder content sections.
- Supported sections include:
  - About
  - Schedule
  - Speakers
  - Sponsors
  - Venue
  - FAQs
  - Contact
- Customize page appearance with colors and typography.
- Upload and display landing-page images.
- Preview and save landing-page changes.
- Public rendering of published event landing pages.

### 5. Dynamic Registration Form Builder
Create customized registration forms using different field types:

- Short Text
- Long Text
- Email
- Phone
- Number
- Dropdown
- Radio Button
- Checkbox
- Date

Additional capabilities:
- Configure required and optional fields.
- Add options for dropdown, radio, and checkbox fields.
- Edit and manage registration fields.
- Validate submitted data on the server.

### 6. Ticket and Capacity Management
- Create and manage free ticket categories.
- Configure ticket quantities.
- Set maximum event registration capacity.
- Configure registration start and end dates.
- Display available and remaining seats.
- Prevent registrations after capacity is reached.
- Automatically stop registration when ticket or event capacity is exhausted.

### 7. Public Event Registration
- Public event pages accessible without an account.
- Display event information, landing-page content, tickets, and registration forms.
- Allow participants to register without logging in.
- Generate a unique registration ID for each participant.
- Save registration details and custom form answers.
- Trigger confirmation emails after successful registration.

### 8. Participant Management
- View registered participants.
- Search and filter registrations.
- View participant details and submitted form answers.
- Export participant information as CSV.

### 9. Event Analytics
- View total registrations.
- View ticket-category distribution.
- Track event capacity and registration availability.
- Display analytics using database-derived information.

### 10. Media Uploads
- Upload organization logos.
- Upload event banners and logos.
- Upload landing-page images.
- Support for PNG, JPEG, and WebP images.
- Image validation and upload size limits.
- Server-generated filenames.
- Owner-scoped media access.
- Public image rendering for published events.

### 11. Email Notifications
- Registration confirmation email integration.
- SMTP-based email configuration.
- Email failure handling.


---

## Technology Stack

### Frontend
- React 19
- React Router 7
- Vite 8
- Axios
- Tailwind CSS 4
- Lucide React

### Backend
- Python
- FastAPI
- Uvicorn
- Pydantic
- SQLAlchemy 2
- Alembic
- Psycopg 3

### Database
- PostgreSQL

### Authentication and Security
- JWT
- Argon2
- PyJWT
- pwdlib

### Other Libraries
- Pillow
- python-multipart
- email-validator
- python-dotenv
- pydantic-settings

---

## Project Architecture

The application follows a frontend-backend architecture.

**Frontend:** React provides the organizer dashboard, event management interface, landing-page builder, registration form builder, and public event pages.

**Backend:** FastAPI provides REST APIs for authentication, events, landing pages, registration forms, tickets, participants, analytics, media uploads, and email notifications.

**Database:** PostgreSQL stores organization information, events, landing pages, registration forms, ticket categories, registrations, and participant answers.

**ORM and Migrations:** SQLAlchemy manages database models and relationships, while Alembic manages database schema migrations.

---

## Project Structure

```text
event-management-platform/
│
├── backend/
│   ├── app/
│   │   ├── core/
│   │   ├── dependencies/
│   │   ├── models/
│   │   ├── routers/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── main.py
│   │
│   ├── alembic/
│   │   └── versions/
│   │
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   │
│   ├── package.json
│   ├── package-lock.json
│   └── .env.example
│
├── docs/
│   ├── QA_AUDIT_REPORT.md
│   └── FINAL_QA_SUMMARY.md
│
└── README.md
```

---

## Getting Started

Follow these steps to run the application locally.

### Prerequisites

Install the following software:

- Python 3.10 or higher
- Node.js `^20.19.0` or `>=22.12.0`
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd event-management-platform
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create and activate a virtual environment.

**Windows PowerShell:**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

Install the required dependencies:

```bash
python -m pip install -r requirements.txt
```

Create your environment file from the example:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Configure the database connection and other required environment variables in `backend/.env`.

Create a PostgreSQL database and apply the database migrations:

```bash
alembic upgrade head
```

Start the backend server:

```bash
python -m uvicorn app.main:app --reload
```

The backend will be available at:

`http://localhost:8000`

### 3. Frontend Setup

Open a new terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm ci
```

Create the frontend environment file.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Configure the backend API URL in `frontend/.env`.

Start the development server:

```bash
npm run dev
```

The frontend will be available at the local URL displayed by Vite, usually:

`http://localhost:5173`

### Vercel deployment

Set the Vercel project's **Root Directory** to `frontend` and deploy the Vite app from there. `frontend/vercel.json` rewrites direct requests for client-side routes (for example, `/login` or `/event/example`) to the SPA entry point so React Router can resolve them after a refresh.

---

## Environment Variables

### Backend Configuration

Configure these variables in `backend/.env`:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL database connection URL |
| `TEST_DATABASE_URL` | Separate database URL reserved for isolated automated tests |
| `JWT_SECRET` | Secret key used for JWT authentication |
| `JWT_ALGORITHM` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token expiration time |
| `CORS_ORIGINS` | Allowed frontend origins |
| `SMTP_HOST` | SMTP server hostname |
| `SMTP_PORT` | SMTP server port |
| `SMTP_USERNAME` | SMTP username |
| `SMTP_PASSWORD` | SMTP password |
| `SMTP_FROM_EMAIL` | Sender email address |
| `SMTP_USE_TLS` | Enable or disable SMTP TLS |
| `MEDIA_DIRECTORY` | Directory used to store uploaded images |
| `MEDIA_MAX_UPLOAD_BYTES` | Maximum permitted upload size |
| `MEDIA_MAX_IMAGE_PIXELS` | Maximum permitted image dimensions in pixels |

### Frontend Configuration

Configure this variable in `frontend/.env`:

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Backend API base URL |

Example local API URL:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Refer to the respective `.env.example` files for the project's default configuration.

---

## Database Overview

The application uses PostgreSQL with SQLAlchemy ORM and Alembic migrations.

The main database entities include:

- **Organizations:** Stores organization account information.
- **Events:** Stores event details, schedules, status, and capacity.
- **Media Assets:** Stores uploaded media metadata.
- **Landing Pages:** Stores event landing-page configuration.
- **Landing Sections:** Stores customizable landing-page sections and their order.
- **Registration Forms:** Stores registration form configuration.
- **Ticket Categories:** Stores free ticket categories and quantities.
- **Registrations:** Stores participant registration records.
- **Registration Answers:** Stores participant responses to custom form fields.

Database migrations are maintained through Alembic.

---

## API Documentation

FastAPI automatically generates interactive API documentation.

After starting the backend server, access:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

These pages provide an overview of the available API endpoints and their request and response schemas.

---

## License

This project was developed as part of a software development assessment for an Event Management & Registration Platform.