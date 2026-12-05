from app.api.routes_ai import router as ai_router
from app.api.routes_override import router as override_router
from app.api.routes_forgotten import router as forgotten_router
from app.api.routes_safety_utilities import router as safety_router
from app.api.routes_auth import router as auth_router
from app.api.routes_bookings import router as bookings_router
from app.api.routes_door import router as door_router
from app.api.routes_exams import router as exams_router
from app.api.routes_keys_gear import router as keys_gear_router
from app.api.routes_guard_sweep import router as guard_sweep_router
from app.api.routes_emergency import router as emergency_router
from app.api.routes_lab_benches import router as lab_benches_router
from app.api.routes_energy import router as energy_router
from app.api.routes_facilities import router as facilities_router
from app.api.routes_lost_found import router as lost_found_router
from app.api.routes_maintenance import router as maintenance_router
from app.api.routes_meta import router as meta_router
from app.api.routes_patrimoine_reports import router as patrimoine_router
from app.api.routes_rooms import router as rooms_router
from app.api.routes_search import router as search_router

__all__ = [
    "override_router",
    "forgotten_router",
    "safety_router",
    "ai_router",
    "auth_router",
    "bookings_router",
    "door_router",
    "exams_router",
    "keys_gear_router",
    "guard_sweep_router",
    "emergency_router",
    "lab_benches_router",
    "energy_router",
    "facilities_router",
    "lost_found_router",
    "maintenance_router",
    "meta_router",
    "patrimoine_router",
    "rooms_router",
    "search_router",
]
