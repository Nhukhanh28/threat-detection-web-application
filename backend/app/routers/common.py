from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.orm import ScanRecord


def run_prediction(db: Session, channel: str, _preview: str, predict_fn, *args) -> dict:
    """Run a prediction, save it to history, and return the response."""
    try:
        result = predict_fn(*args)
    except RuntimeError as e:  # models not loaded
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:  # input unusable after cleaning
        raise HTTPException(status_code=422, detail=str(e))

    record = ScanRecord(
        channel=channel,
        input_preview="[not retained]",
        label=result["label"],
        confidence=result["confidence"],
        threat_score=result["threat_score"],
        risk_score=result.get("risk_score"),
        trust_score=result.get("trust_score"),
        action_status=result.get("action_status"),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {"id": record.public_id, **result}
