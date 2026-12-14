import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.core.request_context import reset_request_id, set_request_id
from app.db.seed import seed_demo_data
from app.db.migrations import (
    ensure_sqlite_application_submission_details,
    ensure_sqlite_application_version,
    ensure_sqlite_eligibility_check_stale,
)
from app.db.session import Base, SessionLocal, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_security_secrets()
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_application_version(engine)
    ensure_sqlite_application_submission_details(engine)
    ensure_sqlite_eligibility_check_stale(engine)
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    if settings.environment == "development" and settings.auto_seed_dev:
        db = SessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def attach_request_id(request: Request, call_next):
    incoming_id = (request.headers.get("X-Request-ID") or "").strip()
    request_id = incoming_id[:128] if incoming_id else str(uuid.uuid4())
    request.state.request_id = request_id
    token = set_request_id(request_id)
    try:
        response = await call_next(request)
    finally:
        reset_request_id(token)
    response.headers["X-Request-ID"] = request_id
    return response


@app.get("/health", tags=["health"])
def health():
    return {
        "status": "ok",
        "app": settings.app_name,
        "database_mode": settings.db_mode,
    }


app.include_router(api_router, prefix=settings.api_v1_prefix)
