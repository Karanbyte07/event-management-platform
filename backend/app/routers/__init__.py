from app.routers.auth import router as auth_router
from app.routers.dashboard import router as dashboard_router
from app.routers.events import router as events_router

__all__ = ["auth_router", "dashboard_router", "events_router"]
