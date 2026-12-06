"""SQLAlchemy ORM model defining the persistent SQLite schema for scan records."""

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class ScanRecord(Base):
    """One row per prediction, used for the history view and charts."""

    __tablename__ = "scans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    public_id: Mapped[str] = mapped_column(
        String(36), unique=True, index=True, default=lambda: str(uuid4()), nullable=False
    )
    channel: Mapped[str] = mapped_column(String(20), index=True)
    input_preview: Mapped[str] = mapped_column(String(200))
    label: Mapped[str] = mapped_column(String(30))
    confidence: Mapped[float] = mapped_column(Float)
    # Probability of the harmful class, 0-1 (risk_score holds the 0-100 version)
    threat_score: Mapped[float] = mapped_column(Float)
    # Added for the Dashboard; nullable so rows saved before this change still load
    risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    trust_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    action_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    result_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Always store timestamps in UTC regardless of server local timezone
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )


class ScanFeedback(Base):
    """A user's report that a scan result was wrong ("Report a wrong result").

    Only labels and an optional short reason are kept: never the message or file.
    scan_id is the public scan ID (no foreign key, so feedback survives the 24-hour scan clean-up).
    """

    __tablename__ = "scan_feedback"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    scan_id: Mapped[str] = mapped_column(String(36), index=True)
    channel: Mapped[str] = mapped_column(String(20))
    predicted_label: Mapped[str] = mapped_column(String(30))
    correct_label: Mapped[str] = mapped_column(String(30))
    comment: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
