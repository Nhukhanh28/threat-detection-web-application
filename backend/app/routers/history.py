from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import ChannelLabelStat, HistoryPageOut, HistorySummaryOut, ScanOut

router = APIRouter(prefix="/api/history", tags=["history"])

SAFE_LABELS = {"ham", "legitimate", "benign", "safe"}


@router.get("", response_model=HistoryPageOut)
def list_history(
    channel: str | None = Query(None, pattern="^(email|sms|android|pe)$"),
    label: str | None = Query(None, max_length=30),
    search: str | None = Query(None, max_length=100),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """List scan history with optional channel, label, keyword search and pagination."""
    query = db.query(ScanRecord)
    if channel:
        query = query.filter(ScanRecord.channel == channel)
    if label: 
        query = query.filter(func.lower(ScanRecord.label) == label.strip().lower())
    if search and search.strip():
        query = query.filter(ScanRecord.input_preview.ilike(f"%{search.strip()}%"))

    total = query.count()
    items = (
        query.order_by(ScanRecord.created_at.desc(), ScanRecord.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return HistoryPageOut(items = items, total = total, limit = limit, offset = offset)


@router.get("/stats", response_model=list[ChannelLabelStat])
def history_stats(db: Session = Depends(get_db)):
    """Counts per channel and label, for the distribution charts."""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )
    return [{"channel": c, "label": l, "count": n} for c, l, n in rows]


@router.get("/summary", response_model=HistorySummaryOut)
def history_summary(db: Session = Depends(get_db)):
    """Aggregated KPI counts for dashboard cards"""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )

    total_scans = 0
    safe_scans = 0
    by_channel: dict[str, int] = {"email": 0, "sms": 0, "android": 0, "pe": 0}

    for channel, label, count in rows:
        total_scans += count
        by_channel[channel] = by_channel.get(channel, 0) + count
        if label.strip().lower() in SAFE_LABELS:
            safe_scans += count

    return HistorySummaryOut(
        total_scans=total_scans,
        threats_detected=total_scans - safe_scans,
        safe_scans=safe_scans,
        by_channel=by_channel,
    )

@router.get("/{scan_id}", response_model=ScanOut)
def get_scan(scan_id: int, db: Session = Depends(get_db)):
    """Retrieve a single scan record by ID"""
    record = db.get(ScanRecord, scan_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    return record

@router.delete("/{scan_id}")
def delete_scan(scan_id: int, db: Session = Depends(get_db)):
    record = db.get(ScanRecord, scan_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    db.delete(record)
    db.commit()
    return {"deleted": scan_id}