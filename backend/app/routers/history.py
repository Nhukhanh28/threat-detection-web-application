"""API router providing endpoints to list, filter, summarize, inspect and delete scan history."""

import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.db import get_db
from app.orm import ScanRecord
from app.schemas import (
    ChannelLabelStat,
    DashboardOut,
    HistoryItemOut,
    HistoryPageOut,
    HistorySummaryOut,
    ThreatSignalCounts,
)
from app.services.ensemble import STATUS_REVIEW

router = APIRouter(prefix="/api/history", tags=["history"])

# Labels the models return, grouped for the Dashboard and the history summary
HARMFUL_LABELS = {"phishing", "spam", "malware"}
SAFE_LABELS = {"legitimate", "ham", "benign"}
CATEGORY_BY_CHANNEL = {"email": "Phishing", "sms": "Spam", "android": "Malware", "pe": "Malware"}
CATEGORIES = ("Phishing", "Malware", "Spam")
RECENT_LIMIT = 8
# "file" in the Sources filter covers both file channels
FILE_CHANNELS = ("android", "pe")
# Threat-signal strength relative to the strongest signal (same scale as the report's impact bars)
SIGNAL_HIGH = 2 / 3
SIGNAL_MEDIUM = 1 / 3

NOT_FOUND = {"description": "Scan not found", "content": {"application/json": {"example": {"detail": "Scan not found"}}}}


def _utc_naive(value: datetime) -> datetime:
    """SQLite returns naive datetimes; treat them (and aware ones) as UTC."""
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value


def _needs_review(record: ScanRecord) -> bool:
    # Older rows have no action_status; "uncertain" is the PE label for a review case
    return record.action_status == STATUS_REVIEW or record.label == "uncertain"


def _as_naive_utc(moment: datetime | None) -> datetime | None:
    """Naive UTC for comparing with stored times; naive input is taken as UTC already."""
    if moment is None or moment.tzinfo is None:
        return moment
    return moment.astimezone(timezone.utc).replace(tzinfo=None)


def count_threat_signals(result_json: str | None) -> dict[str, int] | None:
    """Count the saved result's "towards threat" signals as high / medium / low.

    Each signal's strength is |contribution| divided by the strongest signal of the scan,
    which is exactly the impact bar width the Detection Report draws. Returns None when the
    scan has no saved result (rows from before full results were stored).
    """
    if not result_json:
        return None
    try:
        features = json.loads(result_json).get("top_features") or []
    except (ValueError, AttributeError):
        return None

    strengths = [abs(float(f.get("contribution") or 0)) for f in features]
    strongest = max(strengths, default=0)
    counts = {"high": 0, "medium": 0, "low": 0}
    if strongest <= 0:
        return counts
    for feature, strength in zip(features, strengths):
        if feature.get("direction") != "threat":
            continue
        share = strength / strongest
        level = "high" if share >= SIGNAL_HIGH else "medium" if share >= SIGNAL_MEDIUM else "low"
        counts[level] += 1
    return counts


@router.get(
    "",
    response_model=HistoryPageOut,
    summary="List paginated scan history",
    description=(
        "Retrieve stored scan summaries, newest first. Message content is never stored, so the keyword "
        "search matches the result label, the source and the scan ID. Supports filtering by source "
        "(`file` covers `android` and `pe`), label, age in hours and an exact time range (`start`/`end`, "
        "used by the risk timeline's brush), with offset/limit pagination. "
        "Each item includes `threat_signals`: the report's threat signals counted by strength."
    ),
)
def list_history(
    channel: str | None = Query(
        None,
        pattern="^(email|sms|android|pe|file)$",
        description="Filter by source (`email`, `sms`, `android`, `pe`, or `file` for both file types).",
        examples=["email"],
    ),
    label: str | None = Query(
        None,
        max_length=30,
        description="Case-insensitive filter by predicted label (`legitimate`, `phishing`, `ham`, `spam`, `benign`, `malware`, `uncertain`).",
        examples=["phishing"],
    ),
    search: str | None = Query(
        None,
        max_length=100,
        description="Case-insensitive keyword matched against the label, the source and the scan ID.",
        examples=["phishing"],
    ),
    hours: int | None = Query(
        None,
        ge=1,
        le=720,
        description="Only scans from the last N hours (scans are deleted after the retention period anyway).",
        examples=[24],
    ),
    start: datetime | None = Query(
        None,
        description="Only scans at or after this time (ISO 8601; without a time zone it is read as UTC).",
        examples=["2026-12-01T09:00:00Z"],
    ),
    end: datetime | None = Query(
        None,
        description="Only scans before this time (ISO 8601; must be after `start`).",
        examples=["2026-12-01T12:00:00Z"],
    ),
    limit: int = Query(50, ge=1, le=500, description="Maximum number of items per page (1-500).", examples=[10]),
    offset: int = Query(0, ge=0, description="Number of records to skip before starting the page."),
    db: Session = Depends(get_db),
):
    """List scan history with optional source, label, keyword and age filters, plus pagination."""
    query = db.query(ScanRecord)
    if channel == "file":
        query = query.filter(ScanRecord.channel.in_(FILE_CHANNELS))
    elif channel:
        query = query.filter(ScanRecord.channel == channel)
    if label:
        query = query.filter(func.lower(ScanRecord.label) == label.strip().lower())
    if search and search.strip():
        value = search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        term = f"%{value}%"
        query = query.filter(or_(
            ScanRecord.label.ilike(term, escape="\\"),
            ScanRecord.channel.ilike(term, escape="\\"),
            ScanRecord.public_id.ilike(term, escape="\\"),
        ))
    if hours:
        since = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=hours)
        query = query.filter(ScanRecord.created_at >= since)
    # Stored times are naive UTC, so convert any time-zone-aware bound first
    start_utc = _as_naive_utc(start)
    end_utc = _as_naive_utc(end)
    if start_utc and end_utc and start_utc >= end_utc:
        raise HTTPException(status_code=422, detail="The time range must end after it starts.")
    if start_utc:
        query = query.filter(ScanRecord.created_at >= start_utc)
    if end_utc:
        query = query.filter(ScanRecord.created_at < end_utc)

    # Count before offset/limit so the frontend knows how many pages there are
    total = query.count()
    # ScanRecord.id breaks ties deterministically when two scans share a timestamp
    records = (
        query.order_by(ScanRecord.created_at.desc(), ScanRecord.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    items = []
    for record in records:
        counts = count_threat_signals(record.result_json)
        item = HistoryItemOut.model_validate(record)
        item.threat_signals = ThreatSignalCounts(**counts) if counts is not None else None
        items.append(item)
    return HistoryPageOut(items=items, total=total, limit=limit, offset=offset)


@router.get(
    "/stats",
    response_model=list[ChannelLabelStat],
    summary="Get scan counts grouped by channel and label",
    description="Aggregates stored scan counts grouped by detection channel and predicted label for distribution charts.",
    responses={
        200: {
            "description": "List of grouped scan counts per channel and label",
            "content": {
                "application/json": {
                    "example": [
                        {"channel": "email", "label": "legitimate", "count": 42},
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
    summary="Get aggregated counts for the stored scans",
    description=(
        "Total scans, threats (phishing, spam or malware), safe scans (legitimate, ham or benign), "
        "scans flagged for human review, and per-channel totals, across all stored scans."
    ),
    responses={
        200: {
            "description": "Aggregated counters",
            "content": {
                "application/json": {
                    "example": {
                        "total_scans": 85,
                        "threats_detected": 30,
                        "safe_scans": 52,
                        "needs_review": 3,
                        "by_channel": {"email": 40, "sms": 25, "android": 12, "pe": 8},
                    }
                }
            },
        }
    },
)
def history_summary(db: Session = Depends(get_db)):
    """Aggregated counts for summary cards."""
    # Pre-populate all 4 channels with 0 so the frontend always receives fixed keys
    by_channel: dict[str, int] = {"email": 0, "sms": 0, "android": 0, "pe": 0}
    totals = {"total": 0, "threats": 0, "safe": 0, "review": 0}

    for record in db.query(ScanRecord).all():
        totals["total"] += 1
        by_channel[record.channel] = by_channel.get(record.channel, 0) + 1
        label = record.label.strip().lower()
        # Uncertain PE results are neither threats nor safe: they count as needing review
        totals["threats"] += label in HARMFUL_LABELS
        totals["safe"] += label in SAFE_LABELS
        totals["review"] += _needs_review(record)

    return HistorySummaryOut(
        total_scans=totals["total"],
        threats_detected=totals["threats"],
        safe_scans=totals["safe"],
        needs_review=totals["review"],
        by_channel=by_channel,
    )


@router.get("/dashboard", response_model=DashboardOut, summary="Get everything the Dashboard page shows")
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


@router.get(
    "/{scan_id}",
    summary="Reopen the full saved result of one scan",
    description=(
        "Returns the complete prediction response saved for a scan (verdict, scores, model votes and "
        "explanation), looked up by its opaque public ID. Used to reopen the Detection Report."
    ),
    responses={
        404: {
            "description": "Scan not found, or saved before full results were stored",
            "content": {"application/json": {"example": {"detail": "Scan not found"}}},
        }
    },
)
def get_scan_result(scan_id: str, db: Session = Depends(get_db)):
    """Return the full prediction response saved for a scan."""
    record = db.query(ScanRecord).filter(ScanRecord.public_id == scan_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    if record.result_json is None:
        raise HTTPException(status_code=404, detail="Full result is not available for this scan")
    return json.loads(record.result_json)


@router.delete(
    "/{scan_id}",
    summary="Delete a scan record by ID",
    description="Permanently remove one stored scan, looked up by its opaque public ID, and return that ID.",
    responses={
        200: {
            "description": "Scan record deleted successfully",
            "content": {"application/json": {"example": {"deleted": "3f2b8c1e-9a4d-4e6f-8b7a-2c1d0e9f8a7b"}}},
        },
        404: NOT_FOUND,
    },
)
def delete_scan(scan_id: str, db: Session = Depends(get_db)):
    """Delete one stored scan."""
    record = db.query(ScanRecord).filter(ScanRecord.public_id == scan_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Scan not found")
    public_id = record.public_id
    db.delete(record)
    db.commit()
    return {"deleted": public_id}
