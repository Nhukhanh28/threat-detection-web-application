"""Database engine, session factory, privacy migration and request-scoped session dependency."""

from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import DATABASE_URL, SCAN_RETENTION_HOURS

# Disable SQLite's same-thread restriction so FastAPI worker threads can share the connection
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
# Session factory bound to the SQLite engine with explicit flush control
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    """Base declarative class inherited by all SQLAlchemy ORM models."""
    pass


def get_db():
    """Yield a database session per request and always close it.
    
    Yields:
        Session: Active SQLAlchemy session for the current HTTP request.
    """
    db = SessionLocal()
    try:
        purge_expired_scans(db)
        yield db
    finally:
        # Ensure the database connection is always released after the request completes
        db.close()


def migrate_scan_privacy(bind=engine) -> tuple[int, int]:
    """Assign opaque IDs and redact previews from databases created by older versions."""
    inspector = inspect(bind)
    if not inspector.has_table("scans"):
        return 0, 0

    columns = {column["name"] for column in inspector.get_columns("scans")}
    with bind.begin() as conn:
        if "public_id" not in columns:
            conn.execute(text('ALTER TABLE "scans" ADD COLUMN "public_id" VARCHAR(36)'))
        rows = conn.execute(
            text("SELECT id FROM scans WHERE public_id IS NULL OR public_id = ''")
        ).scalars().all()
        for row_id in rows:
            conn.execute(
                text("UPDATE scans SET public_id = :public_id WHERE id = :id"),
                {"public_id": str(uuid4()), "id": row_id},
            )
        conn.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_scans_public_id ON scans (public_id)"
        ))
        redacted = conn.execute(
            text("UPDATE scans SET input_preview = '[not retained]' "
                 "WHERE input_preview IS NOT NULL AND input_preview != '[not retained]'")
        ).rowcount
    return len(rows), int(redacted or 0)


def purge_expired_scans(db=None, *, now: datetime | None = None) -> int:
    """Delete scan summaries after the configured retention period."""
    owns_session = db is None
    session = db or SessionLocal()
    try:
        from app.orm import ScanRecord

        current = now or datetime.now(timezone.utc)
        if current.tzinfo is not None:
            current = current.astimezone(timezone.utc).replace(tzinfo=None)
        cutoff = current - timedelta(hours=SCAN_RETENTION_HOURS)
        deleted = session.query(ScanRecord).filter(ScanRecord.created_at < cutoff).delete(
            synchronize_session=False
        )
        if deleted:
            session.commit()
        return int(deleted)
    except Exception:
        session.rollback()
        raise
    finally:
        if owns_session:
            session.close()


def add_missing_columns(bind=engine) -> list[str]:
    """Add new nullable columns to tables that already exist.

    create_all() creates missing tables but never changes existing ones, so a scans.db
    made before a column was added would fail with "no such column". Only nullable
    columns are added, so existing rows keep working with NULL in the new fields.
    """
    inspector = inspect(bind)
    added = []
    with bind.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not inspector.has_table(table.name):
                continue
            existing = {col["name"] for col in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing or not column.nullable:
                    continue
                col_type = column.type.compile(dialect=bind.dialect)
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {col_type}'))
                added.append(f"{table.name}.{column.name}")
    return added
