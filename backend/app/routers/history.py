import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import DashboardOut, ScanOut
from app.services.ensemble import STATUS_REVIEW

router = APIRouter(prefix="/api/history", tags=["history"])

# Labels the models return, grouped for the Dashboard
HARMFUL_LABELS = {"phishing", "spam", "malware"}
SAFE_LABELS = {"legitimate", "ham", "benign"}
CATEGORY_BY_CHANNEL = {"email": "Phishing", "sms": "Spam", "android": "Malware", "pe": "Malware"}
CATEGORIES = ("Phishing", "Malware", "Spam")
RECENT_LIMIT = 8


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


def _utc_naive(value: datetime) -> datetime:
    """SQLite returns naive datetimes; treat them (and aware ones) as UTC."""
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


def _needs_review(record: ScanRecord) -> bool:
    # Older rows have no action_status; "uncertain" is the PE label for a review case
    return record.action_status == STATUS_REVIEW or record.label == "uncertain"


@router.get("/dashboard", response_model=DashboardOut)
def dashboard_summary(
    tz_offset_minutes: int = Query(
        0, ge=-840, le=840, description="Minutes the caller's time zone is ahead of UTC, e.g. 420 for UTC+7"
    ),
    now: datetime | None = Query(None, include_in_schema=False),  # fixed clock for tests
    db: Session = Depends(get_db),
):
    """Everything the Dashboard page shows, in one request.

    "Today" and "yesterday" use the caller's time zone, and yesterday is counted only up to
    the same clock time as now, so the comparison is fair early in the day. Threats are scans labelled
    phishing, spam or malware; review cases are scans flagged for human review.
    """
    now_utc = _utc_naive(now) if now else datetime.now(timezone.utc).replace(tzinfo=None)
    offset = timedelta(minutes=tz_offset_minutes)
    today_start = (now_utc + offset).replace(hour=0, minute=0, second=0, microsecond=0) - offset
    yesterday_start = today_start - timedelta(days=1)
    current_hour = now_utc.replace(minute=0, second=0, microsecond=0)
    activity_start = current_hour - timedelta(hours=23)

    records = (
        db.query(ScanRecord)
        .filter(ScanRecord.created_at >= min(yesterday_start, activity_start))
        .all()
    )

    cards = {f"{k}_{day}": 0 for k in ("total", "threats", "safe", "review") for day in ("today", "yesterday")}
    distribution = dict.fromkeys(CATEGORIES, 0)
    buckets = [{"start": activity_start + timedelta(hours=i), "scans": 0, "threats": 0} for i in range(24)]

    for record in records:
        created = _utc_naive(record.created_at)
        harmful = record.label in HARMFUL_LABELS
        # Yesterday only counts up to the same clock time, so early-morning numbers compare fairly
        if today_start <= created <= now_utc:
            day = "today"
        elif yesterday_start <= created <= now_utc - timedelta(days=1):
            day = "yesterday"
        else:
            day = None
        if day:
            cards[f"total_{day}"] += 1
            cards[f"threats_{day}"] += harmful
            cards[f"safe_{day}"] += record.label in SAFE_LABELS
            cards[f"review_{day}"] += _needs_review(record)
            if day == "today" and harmful:
                distribution[CATEGORY_BY_CHANNEL.get(record.channel, "Malware")] += 1
        index = int((created - activity_start).total_seconds() // 3600)
        if 0 <= index < 24:
            buckets[index]["scans"] += 1
            buckets[index]["threats"] += harmful

    for bucket in buckets:
        bucket["start"] = bucket["start"].replace(tzinfo=timezone.utc)

    recent = db.query(ScanRecord).order_by(ScanRecord.created_at.desc()).limit(RECENT_LIMIT).all()
    return {
        "generated_at": now_utc.replace(tzinfo=timezone.utc),
        "cards": cards,
        "distribution": [{"category": c, "count": n} for c, n in distribution.items()],
        "activity": buckets,
        "recent": recent,
    }


@router.get("/{scan_id}")
def get_scan_result(scan_id: str, db: Session = Depends(get_db)):
    """Return the full prediction response saved for a scan."""
    record = db.query(ScanRecord).filter(ScanRecord.public_id == scan_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    if record.result_json is None:
        raise HTTPException(status_code=404, detail="Full result is not available for this scan")
    return json.loads(record.result_json)


@router.delete("/{scan_id}")
def delete_scan(scan_id: str, db: Session = Depends(get_db)):
    record = db.query(ScanRecord).filter(ScanRecord.public_id == scan_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    public_id = record.public_id
    db.delete(record)
    db.commit()
    return {"deleted": public_id}
