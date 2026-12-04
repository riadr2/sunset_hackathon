from app.api.routes_ai import router as ai_router
from app.api.routes_auth import router as auth_router
from app.api.routes_bookings import router as bookings_router
from app.api.routes_door import router as door_router
from app.api.routes_maintenance import router as maintenance_router
from app.api.routes_meta import router as meta_router
from app.api.routes_patrimoine_reports import router as patrimoine_router
from app.api.routes_rooms import router as rooms_router
from app.api.routes_search import router as search_router

__all__ = [
    "ai_router",
    "auth_router",
    "bookings_router",
    "door_router",
    "maintenance_router",
    "meta_router",
    "patrimoine_router",
    "rooms_router",
    "search_router",
]
