"""Pydantic schemas for request validation, ML prediction payloads, and API responses."""

import math
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class TextInput(BaseModel):
    """SMS input."""
    # Reject unknown payload keys instead of silently ignoring them
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=10000)

    @field_validator("text")
    @classmethod
    def not_blank(cls, v: str) -> str:
        """Strip surrounding whitespace and reject whitespace-only strings."""
        v = v.strip()
        if not v:
            raise ValueError("Text must not be blank")
        return v


class EmailInput(BaseModel):
    """Email input requiring at least a subject or a body."""
    model_config = ConfigDict(extra="forbid")

    subject: str = Field("", max_length=1000)
    body: str = Field("", max_length=50000)

    # Run after field parsing so both subject and body can be stripped and checked together
    @model_validator(mode="after")
    def not_empty(self):
        """Ensure at least one of subject or body contains non-whitespace text."""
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
        """Reject negative, NaN, or infinite feature values before inference."""
        # Guard against NaN/Inf values that would break scikit-learn/XGBoost arrays
        bad = [k for k, x in v.items() if x < 0 or not math.isfinite(x)]
        if bad:
            raise ValueError(f"Values must be finite and non-negative: {bad[:5]}")
        return v


class ModelVote(BaseModel):
    """Individual classifier contribution inside an ensemble prediction."""
    key: str
    name: str
    weight: float
    label: str
    threat_score: float


class PredictionResponse(BaseModel):
    """Unified prediction response returned by text and malware scan endpoints."""
    id: int
    channel: str
    label: str
    confidence: float
    threat_score: float
    trust_score: int  # 0-100, higher means safer
    action_status: str  # AUTOMATED_PASS / AUTOMATED_BLOCK / FLAGGED_FOR_HUMAN_REVIEW
    models_agree: bool
    models: list[ModelVote]
    class_probabilities: dict[str, float]


class MalwareResponse(PredictionResponse):
    """Extended prediction response including malware family classification metadata."""
    category: str | None = None
    category_probabilities: dict[str, float] | None = None
    candidate_label: str | None = None
    unknown_features: list[str] = []


class ScanOut(BaseModel):
    """Serialized historical scan record returned by history endpoints."""
    # Allow Pydantic to read attributes directly from SQLAlchemy ScanRecord ORM objects
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": 12,
                "channel": "email", 
                "input_preview": "Urgent: Verify your bank account immediately at http://secure-login-update.com", 
                "label": "phishing",
                "confidence": 0.964,
                "threat_score": 96.4,
                "trust_score": 4,
                "action_status": "AUTOMATED_BLOCK",
                "result_json": None,
                "created_at": "2026-11-26T14:30:00Z",
            }
        },
    )

    id: int
    channel: str
    input_preview: str
    label: str
    confidence: float
    threat_score: float
    trust_score: int | None = None
    action_status: str | None = None 
    result_json: str | None = None
    created_at: datetime

class HistoryPageOut(BaseModel):
    """Paginated response wrapper containing scan items and total matching count."""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "items": [
                    {
                        "id": 12,
                        "channel": "email",
                        "input_preview": "Urgent: Verify your bank account immediately...",
                        "label": "phishing",
                        "confidence": 0.964,
                        "threat_score": 96.4,
                        "trust_score": 4,
                        "action_status": "AUTOMATED_BLOCK",
                        "result_json": None,
                        "created_at": "2026-11-26T14:30:00Z",
                    }
                ],
                "total": 1,
                "limit": 10,
                "offset": 0,
            }
        }
    )

    items: list[ScanOut]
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
    """High-level KPI couonters used to populate dashboard summary cards."""
    total_scans: int
    threats_detected: int
    safe_scans: int
    by_channel: dict[str, int]

class HealthOut(BaseModel):
    """System health payload reporting API status, DB connectivity and UTC timestamp."""
    status: str
    database: str
    timestamp: str

class ChannelModelInfo(BaseModel):
    """Model architecture metadata and serving status for one detection channel."""
    name: str
    models: list[str]
    labels: list[str]
    status: str

class ModelInfoOut(BaseModel):
    """Mapping of each detection channel to its deployed model metadata."""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "channels": {
                    "email": {
                        "name": "Phishing Email Classifier",
                        "models": ["TF-IDF + Logistic Regression / Linear SVC"],
                        "labels": ["ham", "phishing"],
                        "status": "loaded",
                    },
                    "sms": {
                        "name": "SMS Spam Detector",
                        "models": ["TF-IDF + Multinomial Naive Bayes / SVC"],
                        "labels": ["ham", "spam"],
                        "status": "loaded",
                    },
                }
            }
        }
    )

    channels: dict[str, ChannelModelInfo]