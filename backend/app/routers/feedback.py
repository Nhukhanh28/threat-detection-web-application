"""API router for "Report a wrong result": users tell us the label a scan should have had."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanFeedback, ScanRecord
from app.schemas import FeedbackIn, FeedbackOut

router = APIRouter(prefix="/api", tags=["feedback"])

# Labels a user may choose for each input type (the same classes the models predict)
VALID_LABELS = {
    "email": {"phishing", "legitimate"},
    "sms": {"spam", "ham"},
    "android": {"malware", "benign"},
    "pe": {"malware", "benign"},
}


@router.post(
    "/feedback",
    response_model=FeedbackOut,
    status_code=201,
    summary="Report a wrong scan result",
    description=(
        "Saves a correction for one scan: the label it should have had and an optional reason. "
        "The input type and the predicted label are read from the stored scan, not from the request, "
        "so they cannot be faked. No message or file content is stored."
    ),
    responses={
        404: {"description": "No scan with this ID (it may be older than 24 hours and deleted)."},
        422: {"description": "The label is not valid for this input type, or matches the result."},
    },
)
def submit_feedback(body: FeedbackIn, db: Session = Depends(get_db)) -> FeedbackOut:
    scan = db.query(ScanRecord).filter(ScanRecord.public_id == body.scan_id).first()
    if scan is None:
        raise HTTPException(
            status_code=404,
            detail="This scan is no longer available. Scans are kept for 24 hours.",
        )

    allowed = VALID_LABELS.get(scan.channel, set())
    if body.correct_label not in allowed:
        raise HTTPException(
            status_code=422,
            detail=f"Choose one of: {', '.join(sorted(allowed))}.",
        )
    if body.correct_label == scan.label:
        raise HTTPException(
            status_code=422,
            detail="The correct label is the same as the scan result. Choose a different label.",
        )

    comment = (body.comment or "").strip() or None
    feedback = ScanFeedback(
        scan_id=scan.public_id,
        channel=scan.channel,
        predicted_label=scan.label,
        correct_label=body.correct_label,
        comment=comment,
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return FeedbackOut(
        id=feedback.id,
        scan_id=feedback.scan_id,
        message="Thank you. Your report has been saved and will help us improve the models.",
    )
