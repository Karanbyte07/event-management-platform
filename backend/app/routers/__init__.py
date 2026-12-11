from app.routers.auth import router as auth_router
from app.routers.dashboard import router as dashboard_router
from app.routers.event_analytics import router as event_analytics_router
from app.routers.events import router as events_router
from app.routers.landing_pages import router as landing_pages_router
from app.routers.media import router as media_router
from app.routers.public import router as public_router
from app.routers.registration_forms import router as registration_forms_router
from app.routers.registrations import router as registrations_router
from app.routers.tickets import router as tickets_router

__all__ = [
    "auth_router",
    "dashboard_router",
    "events_router",
    "event_analytics_router",
    "landing_pages_router",
    "registration_forms_router",
    "registrations_router",
    "tickets_router",
    "public_router",
    "media_router",
]
