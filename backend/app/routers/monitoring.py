"""API router providing health checks, ML model metadata and scan statistics."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import ChannelLabelStat, ChannelModelInfo, HealthOut, ModelInfoOut

router = APIRouter(prefix="/api", tags=["monitoring"])

@router.get(
    "/health", 
    response_model=HealthOut,
    summary="Check API server health and database connectivity",
    description="Verifies that the FastAPI server is running and executes a lightweight query (`SELECT 1`) to confirm SQLite database connectivity.",
    responses={
        200: {
            "description": "Server and database operational status",
            "content": {
                "application/json": {
                    "example": {
                        "status": "ok",
                        "database": "ok",
                        "timestamp": "2026-11-26T15:00:00.000000+00:00",
                    }
                }
            },
        }
    },
)
def health_check(db: Session = Depends(get_db)):
    """Check API server uptime and SQLite database connectivity."""
    db_status = "ok"
    try:
        # Lightweight ping query to verify live SQLite connection
        db.execute(text("SELECT 1"))
    except Exception as exc:
        # Report degraded state instead of raising HTTP 500 when DB is unreachable 
        db_status = f"error: {exc}"

    return HealthOut(
        status="ok" if db_status == "ok" else "degraded",
        database=db_status,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@router.get(
    "/model-info", 
    response_model=ModelInfoOut,
    summary="Get ML model metadata and serving status",
    description="Returns the model architecture names, supported classification labels, and serving status across all 4 detection channels (`email`, `sms`, `android`, `pe`).",
    responses={
        200: {
            "description": "Metadata and serving status per detection channel",
            "content": {
                "application/json": {
                    "example": {
                        "channels": {
                            "email": {
                                "name": "Phishing Email Classifier",
                                "models": ["TF-IDF + Logistic Regression / Linear SVC"],
                                "labels": ["ham", "phishing"],
                                "status": "loaded",
                            },
                            "sms": {
                                "name": "SMS Spam Detector",
                                "models": ["TF-IDF + Multinomial Naive Bayes / SVC"],
                                "labels": ["ham", "spam"],
                                "status": "loaded",
                            },
                            "android": {
                                "name": "Android Malware & Family Classifier",
                                "models": ["XGBoost", "Random Forest", "Family Classifier"],
                                "labels": ["benign", "malware"],
                                "status": "loaded",
                            },
                            "pe": {
                                "name": "Windows PE Malware Classifier",
                                "models": ["XGBoost"],
                                "labels": ["benign", "malware"],
                                "status": "loaded",
                            },
                        }
                    }
                }
            },
        }
    },
)
def get_model_info():
    """Return metadata, supported labels, and serving status for all ML channels."""
    return ModelInfoOut(
        channels={
            "email": ChannelModelInfo(
                name="Phishing Email Classifier",
                models=["TF-IDF + Logistic Regression / Linear SVC"],
                labels=["ham", "phishing"],
                status="loaded",
            ),
            "sms": ChannelModelInfo(
                name="SMS Spam Detector",
                models=["TF-IDF + Multinomial Naive Bayes / SVC"],
                labels=["ham", "spam"],
                status="loaded",
            ),
            "android": ChannelModelInfo(
                name="Android Malware & Family Classifier",
                models=["XGBoost", "Random Forest", "Family Classifier"],
                labels=["benign", "malware"],
                status="loaded",
            ),
            "pe": ChannelModelInfo(
                name="Windows PE Malware Classifier",
                models=["XGBoost"],
                labels=["benign", "malware"],
                status="loaded",
            ),
        }
    )


@router.get(
    "/stats", 
    response_model=list[ChannelLabelStat],
    summary="Get aggregated scan counts by channel and label",
    description="Queries SQLite to return total historical scan counts grouped by detection channel and predicted label.",
    responses={
        200: {
            "description": "Grouped scan counts per channel and label",
            "content": {
                "application/json": {
                    "example": [
                        {"channel": "email", "label": "ham", "count": 42},
                        {"channel": "email", "label": "phishing", "count": 19},
                        {"channel": "sms", "label": "spam", "count": 11},
                    ]
                }
            },
        }
    },
)
def get_stats(db: Session = Depends(get_db)):
    """Return aggregated scan counts grouped by channel and predicted label."""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )
    return [ChannelLabelStat(channel=c, label=l, count=n) for c, l, n in rows]