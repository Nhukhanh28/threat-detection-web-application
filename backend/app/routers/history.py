from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import ScanOut

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("", response_model=list[ScanOut])
def list_history(
    channel: str | None = Query(None, pattern="^(email|sms|android|pe)$"),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    query = db.query(ScanRecord)
    if channel:
        query = query.filter(ScanRecord.channel == channel)
    return query.order_by(ScanRecord.created_at.desc()).limit(limit).all()


@router.get("/stats")
def history_stats(db: Session = Depends(get_db)):
    """Counts per channel and label, for the distribution charts."""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )
    return [{"channel": c, "label": l, "count": n} for c, l, n in rows]


@router.delete("/{scan_id}")
def delete_scan(scan_id: int, db: Session = Depends(get_db)):
    record = db.get(ScanRecord, scan_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    db.delete(record)
    db.commit()
    return {"deleted": scan_id}
