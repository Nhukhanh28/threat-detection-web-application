import math
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class TextInput(BaseModel):
    """SMS input."""
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=10000)
    sender: str | None = None
    received_at: str | None = Field(None, alias="receivedAt")

    @field_validator("text")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Text must not be blank")
        return v


class EmailInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject: str = Field("", max_length=1000)
    body: str = Field("", max_length=50000)
    sender: str | None = None
    received_at: str | None = Field(None, alias="receivedAt")

    @model_validator(mode="after")
    def not_empty(self):
        self.subject = self.subject.strip()
        self.body = self.body.strip()
        if not (self.subject or self.body):
            raise ValueError("Provide an email subject or body")
        return self


class FeatureInput(BaseModel):
    """Malware input: {feature_name: count}. Missing features default to 0."""
    model_config = ConfigDict(extra="forbid")

    features: dict[str, float] = Field(min_length=1, max_length=2000)

    @field_validator("features")
    @classmethod
    def valid_values(cls, v: dict[str, float]) -> dict[str, float]:
        bad = [k for k, x in v.items() if x < 0 or not math.isfinite(x)]
        if bad:
            raise ValueError(f"Values must be finite and non-negative: {bad[:5]}")
        return v


class ModelVote(BaseModel):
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


class TextHighlight(BaseModel):
    """A model-contributing text span; end is exclusive and offsets are field-relative."""
    field: Literal["text", "subject", "body"]
    start: int
    end: int
    text: str
    feature: str
    direction: Literal["threat", "safe"]
    contribution: float


class TextIndicator(BaseModel):
    """A deterministic rule match in the submitted text."""
    code: str
    label: str
    severity: Literal["low", "medium", "high"]
    field: Literal["text", "subject", "body"]
    start: int
    end: int
    text: str


class PredictionResponse(BaseModel):
    id: int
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
    explained_by: str | None = None  # model that produced top_features
    highlights: list[TextHighlight] = Field(default_factory=list)
    indicators: list[TextIndicator] = Field(default_factory=list)


class MalwareResponse(PredictionResponse):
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
    model_config = ConfigDict(from_attributes=True)

    id: int
    channel: str
    input_preview: str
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
