"""API router providing health checks and ML model metadata."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import CONFIDENCE_THRESHOLD, ENSEMBLES
from app.db import get_db
from app.schemas import ChannelModelInfo, HealthOut, ModelInfoOut
from app.services.malware_service import malware_ml_service
from app.services.text_llm_service import text_ml_service

router = APIRouter(prefix="/api", tags=["monitoring"])

# Display names match the names the services give each ensemble member
MODEL_NAMES = {
    "distilbert": "DistilBERT",
    "tfidf_lr": "TF-IDF + Logistic Regression",
    "tfidf_nb": "TF-IDF + Naive Bayes",
    "tfidf_svm": "TF-IDF + Linear SVM",
    "xgboost": "XGBoost",
    "random_forest": "Random Forest",
    "logistic_regression": "Logistic Regression",
}
CHANNELS = {
    "email": ("Phishing Email Classifier", ["legitimate", "phishing"]),
    "sms": ("SMS Spam Detector", ["ham", "spam"]),
    "android": ("Android Malware Classifier", ["benign", "malware"]),
    # "uncertain" replaces the PE label when the scan is flagged for human review
    "pe": ("Windows PE Malware Classifier", ["benign", "malware", "uncertain"]),
}


def loaded_models() -> dict[str, list[str]]:
    """Model keys that actually loaded, per channel."""
    return {**text_ml_service.status(), **malware_ml_service.status()}


@router.get(
    "/health",
    response_model=HealthOut,
    summary="Check API health, database connectivity and loaded models",
    description=(
        "Runs a lightweight `SELECT 1` to confirm the SQLite database is reachable, and reports which "
        "configured models actually loaded per channel together with the human-review threshold. "
        "The Dashboard and Model Info pages read this endpoint."
    ),
)
def health_check(db: Session = Depends(get_db)):
    """Check API status, SQLite connectivity and which models loaded."""
    db_status = "ok"
    try:
        # Lightweight ping query to verify the SQLite connection
        db.execute(text("SELECT 1"))
    except Exception as exc:  # noqa: BLE001 - report a degraded state instead of a 500
        db_status = f"error: {type(exc).__name__}"

    return HealthOut(
        status="ok" if db_status == "ok" else "degraded",
        database=db_status,
        timestamp=datetime.now(timezone.utc).isoformat(),
        review_threshold=CONFIDENCE_THRESHOLD,
        configured=ENSEMBLES,
        loaded=loaded_models(),
    )


@router.get(
    "/model-info",
    response_model=ModelInfoOut,
    summary="Get ML model metadata and serving status",
    description=(
        "For each detection channel (`email`, `sms`, `android`, `pe`): the configured ensemble members "
        "with their voting weights (from `config.py`), the members that actually loaded, the labels the "
        "channel can return, and an overall status of `loaded`, `partial` or `not loaded`."
    ),
)
def get_model_info():
    """Return model metadata built from the live configuration, never hard-coded."""
    loaded = loaded_models()
    channels = {}
    for channel, (name, labels) in CHANNELS.items():
        configured = ENSEMBLES.get(channel, {})
        ready = [key for key in configured if key in loaded.get(channel, [])]
        status = "loaded" if configured and len(ready) == len(configured) else "partial" if ready else "not loaded"
        channels[channel] = ChannelModelInfo(
            name=name,
            models=[f"{MODEL_NAMES.get(key, key)} ({round(weight * 100)}%)" for key, weight in configured.items()],
            loaded=[MODEL_NAMES.get(key, key) for key in ready],
            labels=labels,
            status=status,
        )
    return ModelInfoOut(channels=channels)
