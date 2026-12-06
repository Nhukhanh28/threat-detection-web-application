"""System tests: the life of one scan, tested with state transition testing (Week 12, Lecture 2).

These run complete workflows through the API, with the real application code and small
stand-in models (tests/stand_in_models.py).

States:  NEW (not scanned yet) -> SAVED -> REPORTED (feedback given) -> DELETED
                                     \\-> EXPIRED (older than 24 hours)

Transition                      | From              | To        | Test
--------------------------------|-------------------|-----------|------
Scan a message                  | NEW               | SAVED     | ST-01
Reopen the report               | SAVED             | SAVED     | ST-01
Report a wrong result           | SAVED             | REPORTED  | ST-02
Delete the scan                 | SAVED / REPORTED  | DELETED   | ST-02, ST-03
24 hours pass                   | SAVED             | EXPIRED   | ST-04
Reopen, report or delete again  | DELETED / EXPIRED | (refused) | ST-03, ST-04 (invalid transitions)

Every state is visited and every transition is run once (1-switch coverage).
"""
from datetime import timedelta

import pytest

from app.db import get_db, purge_expired_scans
from app.main import app
from app.orm import ScanRecord
from tests import stand_in_models

pytestmark = pytest.mark.system

SPAM = "URGENT! You won a FREE cash prize. Claim it today by replying WIN"


@pytest.fixture
def models(monkeypatch):
    stand_in_models.install(monkeypatch)


def scan_sms(client, text=SPAM):
    response = client.post("/api/predict/sms", json={"text": text})
    assert response.status_code == 200
    return response.json()


def is_listed(client, scan_id):
    items = client.get("/api/history", params={"limit": 500}).json()["items"]
    return any(item["id"] == scan_id for item in items)


def test_st01_new_scan_is_saved_and_can_be_reopened(client, models):
    """NEW -> SAVED, then SAVED -> SAVED (reopen gives a redacted report)."""
    result = scan_sms(client)

    assert result["label"] == "spam"
    assert result["action_status"] == "AUTOMATED_BLOCK"
    assert is_listed(client, result["id"])
    reopened = client.get(f"/api/history/{result['id']}").json()
    assert reopened["id"] == result["id"]
    assert reopened["label"] == result["label"]
    assert reopened["confidence"] == result["confidence"]
    assert reopened["highlights"] == []
    assert reopened["indicators"] == []
    assert all(feature["feature"].startswith("redacted_text_feature_") for feature in reopened["top_features"])
    assert [
        (feature["direction"], feature["contribution"])
        for feature in reopened["top_features"]
    ] == [
        (feature["direction"], feature["contribution"])
        for feature in result["top_features"]
    ]

    dashboard = client.get("/api/history/dashboard", params={"tz_offset_minutes": 0}).json()
    assert dashboard["cards"]["total_today"] == 1
    assert dashboard["cards"]["threats_today"] == 1
    assert [scan["id"] for scan in dashboard["recent"]] == [result["id"]]


def test_st02_report_then_delete(client, models):
    """SAVED -> REPORTED -> DELETED."""
    scan_id = scan_sms(client)["id"]

    feedback = client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "ham"})
    assert feedback.status_code == 201

    deleted = client.delete(f"/api/history/{scan_id}")
    assert deleted.status_code == 200
    assert deleted.json() == {"deleted": scan_id}
    assert not is_listed(client, scan_id)


def test_st03_a_deleted_scan_refuses_every_action(client, models):
    """Invalid transitions out of DELETED: reopen, report and delete all answer 404."""
    scan_id = scan_sms(client)["id"]
    client.delete(f"/api/history/{scan_id}")

    assert client.get(f"/api/history/{scan_id}").status_code == 404
    assert client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "ham"}).status_code == 404
    assert client.delete(f"/api/history/{scan_id}").status_code == 404

    dashboard = client.get("/api/history/dashboard", params={"tz_offset_minutes": 0}).json()
    assert dashboard["cards"]["total_today"] == 0
    assert dashboard["recent"] == []


def test_st04_an_expired_scan_is_removed_after_24_hours(client, models):
    """SAVED -> EXPIRED, then the same invalid transitions as a deleted scan."""
    scan_id = scan_sms(client)["id"]

    db = next(app.dependency_overrides[get_db]())
    try:
        record = db.query(ScanRecord).filter(ScanRecord.public_id == scan_id).one()
        record.created_at -= timedelta(hours=25)  # pretend the scan was made yesterday
        db.commit()
        assert purge_expired_scans(db) == 1
    finally:
        db.close()

    assert not is_listed(client, scan_id)
    assert client.get(f"/api/history/{scan_id}").status_code == 404
    assert client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "ham"}).status_code == 404


def test_st05_every_input_type_goes_through_the_same_life(client, models):
    """Email, SMS and an Android feature file all end up in History and can be deleted."""
    email = client.post("/api/predict/email", json={
        "subject": "Urgent: verify your account", "body": "Verify your password now or lose your account",
    }).json()
    sms = scan_sms(client, "Are we still on for lunch tomorrow at noon?")
    android = client.post("/api/predict/malware/file", files={
        "file": ("phone.csv", stand_in_models.android_csv(send_sms=3, read_contacts=1), "text/csv"),
    }).json()

    assert (email["label"], sms["label"], android["label"]) == ("phishing", "ham", "malware")
    for scan in (email, sms, android):
        assert is_listed(client, scan["id"])
        assert client.delete(f"/api/history/{scan['id']}").status_code == 200
    assert client.get("/api/history").json()["total"] == 0
