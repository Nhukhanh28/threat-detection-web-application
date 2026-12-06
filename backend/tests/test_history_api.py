"""Tests for the Historical Reports endpoints and the monitoring router."""
import json
from datetime import datetime, timedelta, timezone

from app.orm import ScanRecord
from app.routers.history import count_threat_signals


def add_scan(channel, label, *, hours_ago=1, action_status="AUTOMATED_PASS", top_features=None, saved=True):
    """Insert one stored scan straight into the test database."""
    from app.db import get_db
    from app.main import app

    result = {"label": label, "top_features": top_features or []}
    db = next(app.dependency_overrides[get_db]())
    record = ScanRecord(
        channel=channel, input_preview="[not retained]", label=label, confidence=0.9,
        threat_score=0.9, risk_score=90, trust_score=80, action_status=action_status,
        result_json=json.dumps(result) if saved else None,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=hours_ago),
    )
    db.add(record)
    db.commit()
    public_id = record.public_id
    db.close()
    return public_id


def feature(name, contribution, direction):
    return {"feature": name, "contribution": contribution, "direction": direction}


def test_history_is_paginated_newest_first(client):
    for hours in (3, 2, 1):
        add_scan("sms", "spam", hours_ago=hours)

    body = client.get("/api/history", params={"limit": 2}).json()

    assert body["total"] == 3
    assert (body["limit"], body["offset"]) == (2, 0)
    assert len(body["items"]) == 2
    first, second = (datetime.fromisoformat(item["created_at"]) for item in body["items"])
    assert first > second
    assert len(client.get("/api/history", params={"limit": 2, "offset": 2}).json()["items"]) == 1


def test_file_filter_covers_android_and_pe(client):
    add_scan("email", "phishing")
    add_scan("android", "malware")
    add_scan("pe", "benign")

    body = client.get("/api/history", params={"channel": "file"}).json()

    assert body["total"] == 2
    assert {item["channel"] for item in body["items"]} == {"android", "pe"}


def test_unknown_channel_is_rejected(client):
    assert client.get("/api/history", params={"channel": "url"}).status_code == 422


def test_search_matches_label_and_scan_id_not_content(client):
    add_scan("email", "phishing")
    sms_id = add_scan("sms", "ham")

    assert client.get("/api/history", params={"search": "PHISH"}).json()["total"] == 1
    by_id = client.get("/api/history", params={"search": sms_id[:8]}).json()
    assert [item["id"] for item in by_id["items"]] == [sms_id]


def test_hours_filter_keeps_only_recent_scans(client):
    add_scan("sms", "spam", hours_ago=1)
    add_scan("sms", "spam", hours_ago=10)

    assert client.get("/api/history", params={"hours": 6}).json()["total"] == 1
    assert client.get("/api/history", params={"hours": 24}).json()["total"] == 2


def test_time_range_filter_used_by_the_risk_timeline_brush(client):
    add_scan("sms", "spam", hours_ago=1)
    add_scan("sms", "spam", hours_ago=5)
    add_scan("sms", "spam", hours_ago=10)
    now = datetime.now(timezone.utc)

    window = {"start": (now - timedelta(hours=6)).isoformat(), "end": (now - timedelta(hours=2)).isoformat()}
    assert client.get("/api/history", params=window).json()["total"] == 1
    assert client.get("/api/history", params={"start": window["start"]}).json()["total"] == 2
    # A naive time is read as UTC, the same as stored times
    naive = (now - timedelta(hours=6)).replace(tzinfo=None).isoformat()
    assert client.get("/api/history", params={"start": naive}).json()["total"] == 2


def test_time_range_must_end_after_it_starts(client):
    now = datetime.now(timezone.utc)
    response = client.get("/api/history", params={"start": now.isoformat(), "end": (now - timedelta(hours=1)).isoformat()})
    assert response.status_code == 422


def test_items_count_threat_signals_by_relative_strength(client):
    add_scan("email", "phishing", top_features=[
        feature("verify", 3.0, "threat"),     # 100% of the strongest: high
        feature("account", 2.1, "threat"),    # 70%: high
        feature("click", 1.2, "threat"),      # 40%: medium
        feature("meeting", -0.9, "safe"),     # safe signals are not counted
        feature("urltoken", 0.3, "threat"),   # 10%: low
    ])
    add_scan("sms", "ham", saved=False)

    items = client.get("/api/history").json()["items"]
    signals = {item["channel"]: item["threat_signals"] for item in items}

    assert signals["email"] == {"high": 2, "medium": 1, "low": 1}
    assert signals["sms"] is None  # no saved result to count from
    assert "result_json" not in items[0] and "input_preview" not in items[0]


def test_count_threat_signals_handles_empty_and_safe_only_results():
    assert count_threat_signals(None) is None
    assert count_threat_signals("not json") is None
    assert count_threat_signals(json.dumps({"top_features": []})) == {"high": 0, "medium": 0, "low": 0}
    safe_only = json.dumps({"top_features": [feature("hello", -2.0, "safe")]})
    assert count_threat_signals(safe_only) == {"high": 0, "medium": 0, "low": 0}


def test_summary_counts_threats_safe_and_review_separately(client):
    add_scan("email", "phishing", action_status="AUTOMATED_BLOCK")
    add_scan("sms", "ham")
    add_scan("pe", "uncertain", action_status="FLAGGED_FOR_HUMAN_REVIEW")

    body = client.get("/api/history/summary").json()

    assert body == {
        "total_scans": 3,
        "threats_detected": 1,
        "safe_scans": 1,
        "needs_review": 1,
        "by_channel": {"email": 1, "sms": 1, "android": 0, "pe": 1},
    }


def test_deleted_scan_disappears_from_history(client):
    scan_id = add_scan("sms", "spam")

    assert client.delete(f"/api/history/{scan_id}").json() == {"deleted": scan_id}
    assert client.get("/api/history").json()["total"] == 0
    assert client.delete(f"/api/history/{scan_id}").status_code == 404


def test_health_reports_database_and_loaded_models(client, monkeypatch):
    from app.services.malware_service import malware_ml_service
    from app.services.text_llm_service import text_ml_service

    monkeypatch.setattr(text_ml_service, "status", lambda: {"sms": ["distilbert"], "email": []})
    monkeypatch.setattr(malware_ml_service, "status", lambda: {"pe": ["xgboost"], "android": []})

    body = client.get("/api/health").json()

    assert (body["status"], body["database"]) == ("ok", "ok")
    assert body["review_threshold"] == 0.85
    assert body["loaded"]["sms"] == ["distilbert"]
    assert body["configured"]["pe"] == {"xgboost": 1.0}


def test_health_is_documented_once_under_monitoring(client):
    paths = client.get("/openapi.json").json()["paths"]

    assert list(paths["/api/health"]) == ["get"]
    assert paths["/api/health"]["get"]["tags"] == ["monitoring"]
    assert "/api/stats" not in paths  # duplicate of /api/history/stats, removed


def test_model_info_status_follows_what_actually_loaded(client, monkeypatch):
    from app.services.malware_service import malware_ml_service
    from app.services.text_llm_service import text_ml_service

    monkeypatch.setattr(text_ml_service, "status", lambda: {"email": ["distilbert"], "sms": []})
    monkeypatch.setattr(malware_ml_service, "status", lambda: {"pe": ["xgboost"], "android": []})

    channels = client.get("/api/model-info").json()["channels"]

    assert channels["email"]["status"] == "partial"
    assert channels["email"]["models"] == ["DistilBERT (60%)", "TF-IDF + Logistic Regression (40%)"]
    assert channels["email"]["loaded"] == ["DistilBERT"]
    assert channels["email"]["labels"] == ["legitimate", "phishing"]
    assert channels["sms"]["status"] == "not loaded"
    assert channels["pe"]["status"] == "loaded"
