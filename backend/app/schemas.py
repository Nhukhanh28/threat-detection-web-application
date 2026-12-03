"""Pydantic schemas for request validation, ML prediction payloads, and API responses."""

import math
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class TextInput(BaseModel):
    """SMS input."""
    # Reject unknown payload keys instead of silently ignoring them
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=10000)
    sender: str | None = None
    received_at: str | None = Field(None, alias="receivedAt")

    @field_validator("text")
    @classmethod
    def not_blank(cls, v: str) -> str:
        """Strip surrounding whitespace and reject whitespace-only strings."""
        v = v.strip()
        if not v:
            raise ValueError("Text must not be blank")
        return v


class EmailInput(BaseModel):
    """Email input: the body is required, the subject is optional."""
    model_config = ConfigDict(extra="forbid")

    subject: str = Field("", max_length=1000)
    body: str = Field("", min_length=1, max_length=50000)
    sender: str | None = None
    received_at: str | None = Field(None, alias="receivedAt")

    # Run after field parsing so both fields are stripped before the body is checked
    @model_validator(mode="after")
    def not_empty(self):
        """Strip both fields and reject a body that is only whitespace."""
        self.subject = self.subject.strip()
        self.body = self.body.strip()
        if not self.body:
            raise ValueError("Provide an email body")
        return self


class FeatureInput(BaseModel):
    """Malware input: {feature_name: count}. Missing features default to 0."""
    model_config = ConfigDict(extra="forbid")

    features: dict[str, float] = Field(min_length=1, max_length=2000)

    @field_validator("features")
    @classmethod
    def valid_values(cls, v: dict[str, float]) -> dict[str, float]:
        """Reject negative, NaN, or infinite feature values before inference."""
        # Guard against NaN/Inf values that would break scikit-learn/XGBoost arrays
        bad = [k for k, x in v.items() if x < 0 or not math.isfinite(x)]
        if bad:
            raise ValueError(f"Feature values must be numbers of 0 or more. Check: {', '.join(bad[:5])}.")
        return v


class ModelVote(BaseModel):
    """Individual classifier contribution inside an ensemble prediction."""
    key: str
    name: str
    weight: float
    label: str
    threat_score: float


class FeatureContribution(BaseModel):
    """One bar of the explainability chart."""
    feature: str
    display_name: str
    value: float
    contribution: float  # positive pushes towards the harmful class
    direction: Literal["threat", "safe"]


class ExplanationSummary(BaseModel):
    """How the displayed terms account for the linear model's log-odds."""
    unit: str
    total: float
    top_terms: float
    residual: float


class TextSpan(BaseModel):
    """A source-text range using zero-based, end-exclusive character offsets."""
    field: Literal["subject", "body", "text"]
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    text: str

    @model_validator(mode="after")
    def valid_span(self):
        if self.end <= self.start:
            raise ValueError("Text span end must be greater than start")
        return self


class TextHighlight(TextSpan):
    """A source range associated with a linear-model feature."""
    feature: str
    direction: Literal["threat", "safe"]
    contribution: float


class TextIndicator(TextSpan):
    """A source range matched by a deterministic text-risk rule."""
    code: str
    label: str
    severity: Literal["low", "medium", "high"]


class PredictionResponse(BaseModel):
    """Unified prediction response returned by text and malware scan endpoints."""
    id: str  # opaque public scan ID (UUID), never the database row number
    channel: str
    label: str
    confidence: float
    threat_score: float
    trust_score: int  # 0-100: how far the verdict can be trusted (see services/scoring.py)
    risk_score: int | None = None  # 0-100: how dangerous the input looks, P(harmful) x 100
    agreement: float | None = None  # weighted share of models that voted for the final label
    action_status: str  # AUTOMATED_PASS / AUTOMATED_BLOCK / FLAGGED_FOR_HUMAN_REVIEW
    models_agree: bool
    models: list[ModelVote]
    class_probabilities: dict[str, float]
    top_features: list[FeatureContribution] = Field(default_factory=list)
    highlights: list[TextHighlight] = Field(default_factory=list)
    indicators: list[TextIndicator] = Field(default_factory=list)
    explained_by: str | None = None  # model that produced top_features
    explanation_summary: ExplanationSummary | None = None
    # Email/SMS only: False when the text does not look like English. The models are
    # English-only, so such a scan is always sent for human review. None for files.
    language_supported: bool | None = None


class MalwareResponse(PredictionResponse):
    """Extended prediction response including malware family classification metadata."""
    category: str | None = None
    category_probabilities: dict[str, float] | None = None
    candidate_label: str | None = None
    unknown_features: list[str] = Field(default_factory=list)


class BatchItem(BaseModel):
    """Result for one uploaded file, or one row of a multi-row CSV."""
    filename: str
    row: int | None = None  # CSV data row number (1 = first row after the header)
    ok: bool
    result: MalwareResponse | None = None
    error: str | None = None


class BatchResponse(BaseModel):
    total: int
    succeeded: int
    failed: int
    label_counts: dict[str, int]
    items: list[BatchItem]


class ScanOut(BaseModel):
    """Scan summary returned by history endpoints (no message content is stored)."""
    # Allow Pydantic to read attributes directly from SQLAlchemy ScanRecord ORM objects
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "3f2b8c1e-9a4d-4e6f-8b7a-2c1d0e9f8a7b",
                "channel": "email",
                "label": "phishing",
                "confidence": 0.964,
                "threat_score": 0.964,
                "risk_score": 96,
                "trust_score": 81,
                "action_status": "AUTOMATED_BLOCK",
                "created_at": "2026-11-29T14:30:00Z",
            }
        },
    )

    id: str = Field(validation_alias="public_id")
    channel: str
    label: str
    confidence: float
    threat_score: float
    risk_score: int | None = None
    trust_score: int | None = None
    action_status: str | None = None
    created_at: datetime

    @field_validator("created_at")
    @classmethod
    def mark_utc(cls, v: datetime) -> datetime:
        """Times are stored in UTC without a zone; label them so browsers convert correctly."""
        return v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v


class DashboardCards(BaseModel):
    """Counts for today so far and for yesterday up to the same time (caller's time zone)."""
    total_today: int
    total_yesterday: int
    threats_today: int
    threats_yesterday: int
    safe_today: int
    safe_yesterday: int
    review_today: int
    review_yesterday: int


class DistributionSlice(BaseModel):
    category: str  # Phishing / Spam / Malware
    count: int


class ActivityBucket(BaseModel):
    start: datetime  # start of the hour, UTC
    scans: int
    threats: int


class DashboardOut(BaseModel):
    generated_at: datetime
    cards: DashboardCards
    distribution: list[DistributionSlice]
    activity: list[ActivityBucket]  # 24 hourly buckets, oldest first, ending with the current hour
    recent: list[ScanOut]


class ThreatSignalCounts(BaseModel):
    """How many "towards threat" signals a saved scan has, by strength.

    Strength is relative to the strongest signal of that scan, the same scale as the
    impact bars on the Detection Report: high >= 2/3, medium >= 1/3, low below that.
    """
    high: int
    medium: int
    low: int


class HistoryItemOut(ScanOut):
    """One row of the Historical Reports table."""
    # None for scans saved before full results were stored (no explanation to count)
    threat_signals: ThreatSignalCounts | None = None


class HistoryPageOut(BaseModel):
    """Paginated response wrapper containing scan items and total matching count."""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "items": [
                    {
                        "id": "3f2b8c1e-9a4d-4e6f-8b7a-2c1d0e9f8a7b",
                        "channel": "email",
                        "label": "phishing",
                        "confidence": 0.964,
                        "threat_score": 0.964,
                        "risk_score": 96,
                        "trust_score": 81,
                        "action_status": "AUTOMATED_BLOCK",
                        "created_at": "2026-11-29T14:30:00Z",
                        "threat_signals": {"high": 2, "medium": 0, "low": 1},
                    }
                ],
                "total": 1,
                "limit": 10,
                "offset": 0,
            }
        }
    )

    items: list[HistoryItemOut]
    total: int
    limit: int
    offset: int


class ChannelLabelStat(BaseModel):
    """Aggregated scan count for a single (channel, label) pair."""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "channel": "email",
                "label": "phishing",
                "count": 24,
            }
        }
    )

    channel: str
    label: str
    count: int


class HistorySummaryOut(BaseModel):
    """High-level KPI counters for the scans still kept in history."""
    total_scans: int
    threats_detected: int  # phishing, spam or malware
    safe_scans: int  # legitimate, ham or benign
    needs_review: int  # flagged for human review (low confidence or uncertain)
    by_channel: dict[str, int]


class HealthOut(BaseModel):
    """API status, database connectivity, and which models actually loaded per channel."""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "status": "ok",
                "database": "ok",
                "timestamp": "2026-11-29T15:00:00+00:00",
                "review_threshold": 0.85,
                "configured": {"sms": {"distilbert": 0.5, "tfidf_svm": 0.5}},
                "loaded": {"sms": ["distilbert", "tfidf_svm"]},
            }
        }
    )

    status: str  # "ok", or "degraded" when the database cannot be reached
    database: str
    timestamp: str
    review_threshold: float  # below this ensemble confidence a scan is flagged for review
    configured: dict[str, dict[str, float]]  # channel -> {model key: weight} from config.py
    loaded: dict[str, list[str]]  # channel -> model keys that actually loaded


class ChannelModelInfo(BaseModel):
    """Model metadata and serving status for one detection channel."""
    name: str
    models: list[str]  # configured ensemble members with their voting weights
    loaded: list[str]  # members that actually loaded on this server
    labels: list[str]  # labels this channel can return
    status: str  # "loaded", "partial" or "not loaded"


class ModelInfoOut(BaseModel):
    """Mapping of each detection channel to its deployed model metadata."""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "channels": {
                    "email": {
                        "name": "Phishing Email Classifier",
                        "models": ["DistilBERT (60%)", "TF-IDF + Logistic Regression (40%)"],
                        "loaded": ["DistilBERT", "TF-IDF + Logistic Regression"],
                        "labels": ["legitimate", "phishing"],
                        "status": "loaded",
                    },
                }
            }
        }
    )

    channels: dict[str, ChannelModelInfo]


class FeedbackIn(BaseModel):
    """Body of POST /api/feedback: which scan, the label it should have had, and why."""

    model_config = ConfigDict(json_schema_extra={"examples": [{
        "scan_id": "6947257c-cc27-4563-831c-81980d07afb1",
        "correct_label": "legitimate",
        "comment": "This is our bank's real password-reset email.",
    }]})

    scan_id: str = Field(min_length=36, max_length=36, description="Public scan ID shown on the Detection Report.")
    correct_label: str = Field(min_length=1, max_length=30, description="The label the scan should have had.")
    comment: str | None = Field(
        None, max_length=500, description="Optional reason (up to 500 characters). Do not paste the message itself."
    )


class FeedbackOut(BaseModel):
    """Confirmation that the feedback was saved."""

    id: int
    scan_id: str
    received: bool = True
    message: str
