from app.routers.auth import router as auth_router
from app.routers.dashboard import router as dashboard_router
from app.routers.events import router as events_router
from app.routers.landing_pages import router as landing_pages_router
from app.routers.public import router as public_router
from app.routers.registration_forms import router as registration_forms_router
from app.routers.tickets import router as tickets_router

__all__ = [
    "auth_router",
    "dashboard_router",
    "events_router",
    "landing_pages_router",
    "registration_forms_router",
    "tickets_router",
    "public_router",
]
