from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import ChannelLabelStat, ChannelModelInfo, HealthOut, ModelInfoOut

router = APIRouter(prefix="/api", tags=["monitoring"])

@router.get("/health", response_model=HealthOut)
def health_check(db: Session = Depends(get_db)):
    """Check API server uptime and SQLite database connectivity."""
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {exc}"

    return HealthOut(
        status="ok" if db_status == "ok" else "degraded",
        database=db_status,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@router.get("/model-info", response_model=ModelInfoOut)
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


@router.get("/stats", response_model=list[ChannelLabelStat])
def get_stats(db: Session = Depends(get_db)):
    """Return aggregated scan counts grouped by channel and predicted label."""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )
    return [ChannelLabelStat(channel=c, label=l, count=n) for c, l, n in rows]