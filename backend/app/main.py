import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import ALLOWED_ORIGINS, CONFIDENCE_THRESHOLD, ENSEMBLES
from app.db import Base, add_missing_columns, engine, migrate_scan_privacy, purge_expired_scans
from app.routers import history, malware, predict
from app.services.malware_service import malware_ml_service
from app.services.text_llm_service import text_ml_service

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)  # create tables if missing
    for column in add_missing_columns(engine):  # upgrade older scans.db files
        log.info("Added database column %s", column)
    assigned, redacted = migrate_scan_privacy(engine)
    if assigned:
        log.info("Assigned opaque IDs to %s existing scans", assigned)
    if redacted:
        log.info("Redacted stored input previews from %s scans", redacted)
    expired = purge_expired_scans()
    if expired:
        log.info("Purged %s expired scan summaries", expired)
    text_ml_service.load_models()
    malware_ml_service.load_models()
    yield


app = FastAPI(title="Banking Threat Detection API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(predict.router)
app.include_router(history.router)
app.include_router(malware.router)


@app.get("/api/health", tags=["health"])
def health():
    """Which models actually loaded per channel, next to the configured ensemble."""
    return {
        "status": "ok",
        "review_threshold": CONFIDENCE_THRESHOLD,
        "configured": ENSEMBLES,
        "loaded": {**text_ml_service.status(), **malware_ml_service.status()},
    }


@app.exception_handler(Exception)
async def unhandled_error(request: Request, exc: Exception):
    """Return a consistent JSON error instead of a stack trace."""
    log.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})
