"""API router providing endpoints to list, filter, summarize, inspect and delete scan history."""

from fastapi import APIRouter, Depends, HTTPException, Query, Path
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import ChannelLabelStat, HistoryPageOut, HistorySummaryOut, ScanOut

router = APIRouter(prefix="/api/history", tags=["history"])

# Labels treated as benign when splitting safe scans vs detected threats
SAFE_LABELS = {"ham", "legitimate", "benign", "safe"}


@router.get(
    "", 
    response_model=HistoryPageOut,
    summary="List paginated scan history",
    description=(
        "Retrieve past threat detection scan records stored in SQLite, ordered from newest to oldest. "
        "Supports optional filtering by detection channel, case-insensitive class label, keyword search "
        "against `input_preview`, and offset/limit pagination."
    ),
)

def list_history(
    channel: str | None = Query(
        None, 
        pattern="^(email|sms|android|pe)$",
        description="Filter by detection channel (`email`, `sms`, `android`, `pe`).",
        examples=["email"],
    ),
    label: str | None = Query(
        None, 
        max_length=30,
        description="Case-insensitive filter by predicted class label (`ham`, `phishing`, `spam`, `benign`, `malware`).",
        examples=["phishing"],
    ),
    search: str | None = Query(
        None, 
        max_length=100,
        description="Case-insensitive substring search against `input_preview`.",
        examples=["bank account"],
    ),
    limit: int = Query(
        50, 
        ge=1, 
        le=500,
        description="Maximum number of items per page (1-500).",
        examples=[20],
    ),
    offset: int = Query(
        0, 
        ge=0,
        description="Number of records to skip before starting the page.",
    ),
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

    # Count total matching rows before applying offset/limit so frontend pagination knows total pages 
    total = query.count()
    # Use ScanRecord.id.desc() as a deterministic tie-breaker when timestamps are identical
    items = (
        query.order_by(ScanRecord.created_at.desc(), ScanRecord.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return HistoryPageOut(items = items, total = total, limit = limit, offset = offset)


@router.get(
    "/stats", 
    response_model=list[ChannelLabelStat],
    summary="Get scan counts grouped by channel and label",
    description="Aggregates scan record counts grouped by detection channel and predicted label for dashboard distribution charts.",
    responses={
        200: {
            "description": "List of grouped scan counts per channel and label",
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
def history_stats(db: Session = Depends(get_db)):
    """Counts per channel and label, for the distribution charts."""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )
    return [{"channel": c, "label": l, "count": n} for c, l, n in rows]


@router.get(
    "/summary", 
    response_model=HistorySummaryOut,
    summary="Get aggregated KPI summary for dashboard cards",
    description="Computes total scans, threats detected, safe scans, and per-channel scan totals across all stored records.",
    responses={
        200: {
            "description": "Aggregated KPI counters",
            "content": {
                "application/json": {
                    "example": {
                        "total_scans": 85,
                        "threats_detected": 30,
                        "safe_scans": 55,
                        "by_channel": {"email": 40, "sms": 25, "android": 12, "pe": 8},
                    }
                }
            },
        }
    },
)
def history_summary(db: Session = Depends(get_db)):
    """Aggregated KPI counts for dashboard cards"""
    rows = (
        db.query(ScanRecord.channel, ScanRecord.label, func.count(ScanRecord.id))
        .group_by(ScanRecord.channel, ScanRecord.label)
        .all()
    )

    total_scans = 0
    safe_scans = 0
    # Pre=populate all 4 channels with 0 so frontend cards always receive fixed keys
    by_channel: dict[str, int] = {"email": 0, "sms": 0, "android": 0, "pe": 0}

    for channel, label, count in rows:
        total_scans += count
        by_channel[channel] = by_channel.get(channel, 0) + count
        if label.strip().lower() in SAFE_LABELS:
            safe_scans += count

    return HistorySummaryOut(
        total_scans=total_scans,
        # Every scan outside SAFE_LABELS is treated as a threat
        threats_detected=total_scans - safe_scans,
        safe_scans=safe_scans,
        by_channel=by_channel,
    )

@router.get(
    "/{scan_id}", 
    response_model=ScanOut,
    summary="Retrieve a single scan record by ID",
    description="Fetch complete metadata, confidence, threat score, and trust score for a specific historical scan entry.",
    responses={
        404: {
            "description": "Scan record not found",
            "content": {"application/json": {"example": {"detail": "Scan not found"}}},
        }
    },
)
def get_scan(
    scan_id: int = Path(..., ge=1, description="Unique integer ID of the scan record.", examples=[1]), 
    db: Session = Depends(get_db),
):
    """Retrieve a single scan record by ID"""
    record = db.get(ScanRecord, scan_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    return record

@router.delete(
    "/{scan_id}",
    summary="Delete a scan record by ID",
    description="Permanently remove a specific scan history record from SQLite and return the deleted ID.",
    responses={
        200: {
            "description": "Scan record deleted successfully",
            "content": {"application/json": {"example": {"deleted": 1}}},
        },
        404: {
            "description": "Scan record not found",
            "content": {"application/json": {"example": {"detail": "Scan not found"}}},
        },
    },
)
def delete_scan(scan_id: int, db: Session = Depends(get_db)):
    record = db.get(ScanRecord, scan_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    db.delete(record)
    db.commit()
    return {"deleted": scan_id}