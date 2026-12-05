"""Equivalence partitioning and boundary value analysis (Week 12, Lecture 2).

Equivalence partitioning: each input is split into valid and invalid groups, and one value
is tested from each group (for example: empty text, whitespace only, normal text).
Boundary value analysis: values are tested on each limit and just outside it
(for example: 10,000 characters is accepted, 10,001 is rejected).

The existing tests already check most "just outside" values; these add the values
on and just inside each limit, so both sides of every boundary are covered.
Test IDs (BV-.., EP-..) match the test-case table in the test report.
"""
from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db import purge_expired_scans
from app.orm import ScanRecord
from app.services.language_check import assess_language
from tests import stand_in_models
from tests.stand_in_models import ANDROID_COLUMNS, android_csv
from tests.test_history_api import add_scan


@pytest.fixture
def models(monkeypatch):
    stand_in_models.install(monkeypatch)


def english_text(length: int) -> str:
    """English-looking text of exactly `length` characters."""
    return ("please call me back when you can " * (length // 30 + 1))[:length]


# --- SMS text: 1 to 10,000 characters after trimming -------------------------------------

@pytest.mark.parametrize(
    ("text", "expected_status"),
    [
        pytest.param("", 422, id="EP-01 empty text (invalid)"),
        pytest.param("     ", 422, id="EP-02 whitespace only (invalid)"),
        pytest.param("ok", 200, id="BV-01 shortest real text (valid)"),
        pytest.param(english_text(10_000), 200, id="BV-02 exactly 10000 characters (valid)"),
        pytest.param(english_text(10_001), 422, id="BV-03 10001 characters (invalid)"),
    ],
)
def test_sms_text_length_boundaries(client, models, text, expected_status):
    response = client.post("/api/predict/sms", json={"text": text})
    assert response.status_code == expected_status


# --- Email: subject up to 1,000 and body up to 50,000 characters -------------------------

@pytest.mark.parametrize(
    ("subject", "body", "expected_status"),
    [
        pytest.param("", "see you at lunch tomorrow", 200, id="EP-03 no subject (valid)"),
        pytest.param("x" * 1_000, "see you at lunch tomorrow", 200, id="BV-04 subject of 1000 characters (valid)"),
        pytest.param("x" * 1_001, "see you at lunch tomorrow", 422, id="BV-05 subject of 1001 characters (invalid)"),
        pytest.param("Hello", english_text(50_000), 200, id="BV-06 body of 50000 characters (valid)"),
        pytest.param("Hello", english_text(50_001), 422, id="BV-07 body of 50001 characters (invalid)"),
    ],
)
def test_email_length_boundaries(client, models, subject, body, expected_status):
    response = client.post("/api/predict/email", json={"subject": subject, "body": body})
    assert response.status_code == expected_status


# --- Feature files: 1 to 2,000 features, each value 0 or more ----------------------------

@pytest.mark.parametrize(
    ("feature_count", "expected_status"),
    [
        pytest.param(2_000, 200, id="BV-08 2000 features (valid)"),
        pytest.param(2_001, 422, id="BV-09 2001 features (invalid)"),
    ],
)
def test_feature_count_boundaries(client, models, feature_count, expected_status):
    features = {name: 1 for name in ANDROID_COLUMNS}
    features.update({f"extra_feature_{i}": 0 for i in range(feature_count - len(features))})

    response = client.post("/api/predict/android", json={"features": features})
    assert response.status_code == expected_status


@pytest.mark.parametrize(
    ("value", "expected_status"),
    [
        pytest.param(0, 200, id="BV-10 feature value 0 (valid)"),
        pytest.param(-0.001, 422, id="BV-11 feature value just below 0 (invalid)"),
    ],
)
def test_feature_value_boundaries(client, models, value, expected_status):
    response = client.post("/api/predict/android", json={"features": {"send_sms": value, "read_contacts": 1}})
    assert response.status_code == expected_status


@pytest.mark.parametrize(
    ("size", "expected_status"),
    [
        pytest.param(200, 200, id="BV-12 file exactly at the size limit (valid)"),
        pytest.param(201, 413, id="BV-13 file one byte over the size limit (invalid)"),
    ],
)
def test_upload_size_boundaries(client, models, monkeypatch, size, expected_status):
    """The real limit is 25 MB; a 200-byte limit tests the same comparison without a 25 MB file."""
    from app.routers import malware

    monkeypatch.setattr(malware, "MAX_MALWARE_FILE_BYTES", 200)
    header, row = android_csv(send_sms=1, read_contacts=1).rstrip("\n").split("\n")
    # Pad the last value with leading zeros ("0001" is still 1) to reach the exact size
    values = row.split(",")
    values[-1] = "0" * (size - len(header) - len(row) - 2) + values[-1]
    content = header + "\n" + ",".join(values) + "\n"
    assert len(content) == size

    response = client.post("/api/predict/malware/file", files={"file": ("phone.csv", content, "text/csv")})
    assert response.status_code == expected_status


# --- History filters ---------------------------------------------------------------------

@pytest.mark.parametrize(
    ("params", "expected_status"),
    [
        pytest.param({"limit": 0}, 422, id="BV-14 page size 0 (invalid)"),
        pytest.param({"limit": 1}, 200, id="BV-15 page size 1 (valid)"),
        pytest.param({"limit": 500}, 200, id="BV-16 page size 500 (valid)"),
        pytest.param({"limit": 501}, 422, id="BV-17 page size 501 (invalid)"),
        pytest.param({"offset": -1}, 422, id="BV-18 offset -1 (invalid)"),
        pytest.param({"offset": 0}, 200, id="BV-19 offset 0 (valid)"),
        pytest.param({"hours": 0}, 422, id="BV-20 last 0 hours (invalid)"),
        pytest.param({"hours": 1}, 200, id="BV-21 last 1 hour (valid)"),
        pytest.param({"hours": 720}, 200, id="BV-22 last 720 hours (valid)"),
        pytest.param({"hours": 721}, 422, id="BV-23 last 721 hours (invalid)"),
        pytest.param({"search": "a" * 100}, 200, id="BV-24 search of 100 characters (valid)"),
        pytest.param({"search": "a" * 101}, 422, id="BV-25 search of 101 characters (invalid)"),
    ],
)
def test_history_filter_boundaries(client, params, expected_status):
    add_scan("sms", "spam")
    assert client.get("/api/history", params=params).status_code == expected_status


@pytest.mark.parametrize(
    "offset",
    [pytest.param(-840, id="BV-26 UTC-14 (valid)"), pytest.param(840, id="BV-27 UTC+14 (valid)")],
)
def test_dashboard_accepts_the_furthest_real_time_zones(client, offset):
    """The existing tests reject -841 and 841; these are the last valid values."""
    assert client.get("/api/history/dashboard", params={"tz_offset_minutes": offset}).status_code == 200


def test_feedback_comment_of_exactly_500_characters_is_accepted(client):
    """BV-28. The existing test rejects 501 characters; 500 is the last valid length."""
    scan_id = add_scan("sms", "spam")
    response = client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "ham", "comment": "x" * 500})
    assert response.status_code == 201


# --- 24-hour retention -------------------------------------------------------------------

@pytest.mark.parametrize(
    ("age", "kept"),
    [
        pytest.param(timedelta(hours=23, minutes=59), True, id="BV-29 23h59m old (kept)"),
        pytest.param(timedelta(hours=24), True, id="BV-30 exactly 24h old (kept)"),
        pytest.param(timedelta(hours=24, seconds=1), False, id="BV-31 24h and 1s old (deleted)"),
    ],
)
def test_retention_boundary(age, kept):
    engine = create_engine("sqlite://")
    ScanRecord.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    now = datetime(2026, 12, 1, 12, 0)
    session.add(ScanRecord(
        channel="sms", input_preview="[not retained]", label="ham",
        confidence=0.9, threat_score=0.1, created_at=now - age,
    ))
    session.commit()

    purge_expired_scans(session, now=now)

    assert (session.query(ScanRecord).count() == 1) is kept
    session.close()
    engine.dispose()


# --- Language check limits -----------------------------------------------------------------

@pytest.mark.parametrize(
    ("text", "expected"),
    [
        pytest.param("abcdefghijk", "too_short", id="BV-32 11 letters (too short to judge)"),
        pytest.param("abcdefghijkl", "english", id="BV-33 12 letters (judged)"),
        pytest.param("a" * 14 + "ж" * 6, "english", id="BV-34 30% non-Latin letters (English)"),
        pytest.param("a" * 13 + "ж" * 7, "not_english", id="BV-35 35% non-Latin letters (not English)"),
        pytest.param("donde xyzzyq plughs foobar", "english", id="BV-36 one foreign word (English)"),
        pytest.param("donde cuenta xyzzyq plughs", "not_english", id="BV-37 two foreign words (not English)"),
        pytest.param("donde cuenta the you xyzzyq", "english", id="BV-38 two foreign and two English words"),
    ],
)
def test_language_check_thresholds(text, expected):
    assert assess_language(text) == expected
