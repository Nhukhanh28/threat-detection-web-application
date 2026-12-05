"""Shared test setup.

Test levels follow the Week 12 testing lecture (unit, integration, system, acceptance).
Run one level with, for example, `python -m pytest -m unit`.
- Tests that call the API through the `client` fixture are tagged `integration`;
  every other test without a level is tagged `unit`.
- System and acceptance test files set their own level with `pytestmark`.
"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    test_session = sessionmaker(bind=engine, autoflush=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = test_session()
        try:
            yield db
        finally:
            db.close()

    original_overrides = app.dependency_overrides.copy()
    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        test_client.close()
        app.dependency_overrides.clear()
        app.dependency_overrides.update(original_overrides)
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


LEVELS = ("unit", "integration", "system", "acceptance")
MARKERS = {
    "unit": "one function or class on its own, no database or API",
    "integration": "API routes working with the database and services",
    "system": "complete workflows through the API, from scan to deletion",
    "acceptance": "user stories: what a user can do with the application",
    "security": "security testing: injection, CORS, error details, stored data",
    "performance": "response time with many stored scans",
    "model": "uses the real model files in backend/models (skipped if missing)",
}


def pytest_addoption(parser):
    parser.addoption(
        "--run-models", action="store_true", default=False,
        help="also run the slow tests that load the real model files (tests/test_real_models.py)",
    )


def pytest_configure(config):
    """Register the markers so `pytest -m <marker>` works without warnings."""
    for name, description in MARKERS.items():
        config.addinivalue_line("markers", f"{name}: {description}")


def pytest_collection_modifyitems(config, items):
    """Give every test a level, without editing the existing test files, and skip the
    real-model tests unless --run-models is given."""
    skip_models = pytest.mark.skip(reason="loads the real models; add --run-models to run")
    for item in items:
        if item.get_closest_marker("model"):
            if not config.getoption("--run-models"):
                item.add_marker(skip_models)
            if not item.get_closest_marker("system"):
                item.add_marker(pytest.mark.system)
            continue
        if any(item.get_closest_marker(level) for level in LEVELS):
            continue
        level = "integration" if "client" in item.fixturenames else "unit"
        item.add_marker(getattr(pytest.mark, level))
