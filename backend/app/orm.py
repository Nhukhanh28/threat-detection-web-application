"""SQLAlchemy ỎM model defining the persistent SQlite schema for scan records."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class ScanRecord(Base):
    """One row per prediction, used for the history view and charts."""

    __tablename__ = "scans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    channel: Mapped[str] = mapped_column(String(20), index=True)
    input_preview: Mapped[str] = mapped_column(String(200))
    label: Mapped[str] = mapped_column(String(30))
    confidence: Mapped[float] = mapped_column(Float)
    # Normalized risk score on a 0-100 scale
    threat_score: Mapped[float] = mapped_column(Float)
    # Always store timestamps in UTC regardless of server local timezone
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
