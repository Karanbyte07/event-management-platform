
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.routers import (
    auth_router,
    dashboard_router,
    event_analytics_router,
    events_router,
    landing_pages_router,
    media_router,
    public_router,
    registration_forms_router,
    registrations_router,
    tickets_router,
)

app = FastAPI(
    title="Event Management Platform"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_router)
app.include_router(dashboard_router)
app.include_router(events_router)
app.include_router(event_analytics_router)
app.include_router(landing_pages_router)
app.include_router(registration_forms_router)
app.include_router(registrations_router)
app.include_router(tickets_router)
app.include_router(public_router)
app.include_router(media_router)


@app.get("/")
def home():
    return {"message": "Event Platform API is running"}


@app.get("/health/db")
def database_health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"database": "connected"}
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )
