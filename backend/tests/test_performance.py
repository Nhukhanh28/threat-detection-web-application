"""Performance testing (Week 12, Lecture 1: non-functional testing; marking scheme:
"Visualization Performance and Loading").

Load test: the Dashboard and History endpoints feed the charts, so they must stay fast
with a full day of scans. 1,000 scans in 24 hours is far more than the demo will make.
The time limits are generous so the tests pass on a slow laptop; they still catch a
query that scans the table once per row or a page that returns everything at once.
"""
import json
import time
from datetime import datetime, timedelta, timezone

import pytest

from app.db import get_db
from app.main import app
from app.orm import ScanRecord
from tests import stand_in_models

pytestmark = pytest.mark.performance

SCAN_COUNT = 1_000
LABELS = [("email", "phishing"), ("email", "legitimate"), ("sms", "spam"), ("sms", "ham"), ("android", "malware")]


@pytest.fixture
def full_day(client):
    """1,000 stored scans spread over the last 24 hours."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    db = next(app.dependency_overrides[get_db]())
    db.add_all(
        ScanRecord(
            channel=channel, input_preview="[not retained]", label=label, confidence=0.9,
            threat_score=0.9, risk_score=90, trust_score=90, action_status="AUTOMATED_BLOCK",
            result_json=json.dumps({"label": label, "top_features": []}),
            created_at=now - timedelta(minutes=i * 1.4),
        )
        for i, (channel, label) in enumerate(LABELS[i % len(LABELS)] for i in range(SCAN_COUNT))
    )
    db.commit()
    db.close()
    return client


def timed_get(client, url, **params):
    start = time.perf_counter()
    response = client.get(url, params=params)
    return response, time.perf_counter() - start


def test_perf01_dashboard_loads_quickly_with_a_full_day(full_day):
    response, seconds = timed_get(full_day, "/api/history/dashboard", tz_offset_minutes=420)

    assert response.status_code == 200
    assert response.json()["cards"]["total_today"] + response.json()["cards"]["total_yesterday"] <= SCAN_COUNT
    assert seconds < 2.0, f"Dashboard took {seconds:.2f} s"


def test_perf02_history_returns_one_page_not_every_scan(full_day):
    response, seconds = timed_get(full_day, "/api/history", limit=10)

    body = response.json()
    assert (body["total"], len(body["items"])) == (SCAN_COUNT, 10)
    assert seconds < 1.0, f"History page took {seconds:.2f} s"


def test_perf03_a_batch_of_20_files_is_scanned_in_time(client, monkeypatch):
    """20 files is the most one batch may hold (MAX_BATCH_FILES)."""
    stand_in_models.install(monkeypatch)
    files = [("files", (f"app{i}.csv", stand_in_models.android_csv(send_sms=i % 2, read_contacts=1), "text/csv"))
             for i in range(20)]

    start = time.perf_counter()
    response = client.post("/api/predict/malware/batch", files=files)
    seconds = time.perf_counter() - start

    assert response.status_code == 200
    assert all(item["ok"] for item in response.json()["items"])
    assert seconds < 5.0, f"Batch took {seconds:.2f} s"
