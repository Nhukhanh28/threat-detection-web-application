"""Database engine, session factory, and request-scoped session dependency."""

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import DATABASE_URL

# Disable SQLite's same-threat restriction so FastAPI worker threads can share the connection
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
# Session factory bound to the SQLite engine with explicit flush control
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    """Base declarative class inherited by all SQLAlchemy ORM models."""
    pass


def get_db():
    """Yield a database session per request and always close it.
    
    Yields:
        Session: Active SQLalchemy session for the current HTTP request.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        # Ensure the database connection is always released after the request completes
        db.close()
