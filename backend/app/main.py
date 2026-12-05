"""R13 SUNSET API — Clean v1 OpenAPI / Swagger Assembly."""
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import (
    ai_router,
    override_router,
    forgotten_router,
    safety_router,
    auth_router,
    bookings_router,
    door_router,
    exams_router,
    keys_gear_router,
    guard_sweep_router,
    emergency_router,
    lab_benches_router,
    energy_router,
    facilities_router,
    lost_found_router,
    maintenance_router,
    meta_router,
    patrimoine_router,
    rooms_router,
    search_router,
)
from app.core.config import settings
from app.core.perf import TimingMiddleware

app = FastAPI(
    title="R13 · SUNSET API",
    version="1.0.0",
    description="Module R13 — Patrimoine et occupation des salles (CDC PUI v6.0, FT-UBMA)",
)

app.add_middleware(TimingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "https://localhost",
        "http://localhost",
        "capacitor://localhost",
    ],
    allow_origin_regex=r"^https?://(172\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$", 
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Query-Time-Ms"],
)

UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

API = settings.api_prefix
app.include_router(auth_router, prefix=API)
app.include_router(override_router, prefix=API)
app.include_router(forgotten_router, prefix=API)
app.include_router(safety_router, prefix=API)
app.include_router(ai_router, prefix=API)
app.include_router(search_router, prefix=API)
app.include_router(rooms_router, prefix=API)
app.include_router(door_router, prefix=API)
app.include_router(exams_router, prefix=API)
app.include_router(keys_gear_router, prefix=API)
app.include_router(guard_sweep_router, prefix=API)
app.include_router(emergency_router, prefix=API)
app.include_router(lab_benches_router, prefix=API)
app.include_router(energy_router, prefix=API)
app.include_router(facilities_router, prefix=API)
app.include_router(lost_found_router, prefix=API)
app.include_router(meta_router, prefix=API)
app.include_router(bookings_router, prefix=API)
app.include_router(maintenance_router, prefix=API)
app.include_router(patrimoine_router, prefix=API)


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok", "app": settings.app_name, "version": "1.0.0"}
