from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine, inspect, text

from app.db import add_missing_columns, migrate_scan_privacy, purge_expired_scans
from app.orm import ScanRecord

NOW = datetime(2026, 11, 26, 5, 30)  # 12:30 in UTC+7


def add_scan(client, channel, label, created_at, action_status="AUTOMATED_PASS", risk=10, trust=90):
    from app.db import get_db
    from app.main import app

    db = next(app.dependency_overrides[get_db]())
    db.add(ScanRecord(
        channel=channel, input_preview=f"{channel} {label}", label=label, confidence=0.9,
        threat_score=risk / 100, risk_score=risk, trust_score=trust,
        action_status=action_status, created_at=created_at,
    ))
    db.commit()
    db.close()


def get_dashboard(client, offset=420):
    response = client.get(
        "/api/history/dashboard", params={"tz_offset_minutes": offset, "now": NOW.isoformat()}
    )
    assert response.status_code == 200
    return response.json()


def test_empty_dashboard_has_zero_cards_and_24_hours(client):
    body = get_dashboard(client)

    assert set(body["cards"].values()) == {0}
    assert len(body["activity"]) == 24
    assert body["activity"][-1]["start"].startswith("2026-11-26T05:00:00")
    assert body["recent"] == []
    assert [d["category"] for d in body["distribution"]] == ["Phishing", "Malware", "Spam"]


def test_cards_split_today_and_yesterday_in_the_callers_time_zone(client):
    # Local midnight in UTC+7 is 17:00 UTC the previous day
    add_scan(client, "email", "phishing", datetime(2026, 11, 25, 17, 30), "AUTOMATED_BLOCK", 95, 95)  # today
    add_scan(client, "sms", "ham", datetime(2026, 11, 26, 2, 0))                                      # today
    add_scan(client, "pe", "uncertain", datetime(2026, 11, 26, 3, 0), "FLAGGED_FOR_HUMAN_REVIEW", 65, 30)
    add_scan(client, "sms", "spam", datetime(2026, 11, 25, 1, 0), "AUTOMATED_BLOCK", 90, 90)  # yesterday 08:00
    add_scan(client, "sms", "ham", datetime(2026, 11, 25, 16, 30))  # yesterday 23:30: later than now, skipped
    add_scan(client, "email", "legitimate", datetime(2026, 11, 23, 9, 0))                             # too old

    cards = get_dashboard(client)["cards"]

    assert cards == {
        "total_today": 3, "total_yesterday": 1,
        "threats_today": 1, "threats_yesterday": 1,
        "safe_today": 1, "safe_yesterday": 0,
        "review_today": 1, "review_yesterday": 0,
    }


def test_distribution_counts_todays_threats_by_category(client):
    for channel, label in [("email", "phishing"), ("email", "phishing"), ("pe", "malware"),
                           ("android", "malware"), ("sms", "spam"), ("sms", "ham")]:
        add_scan(client, channel, label, NOW - timedelta(hours=1), "AUTOMATED_BLOCK", 90, 90)

    distribution = {d["category"]: d["count"] for d in get_dashboard(client)["distribution"]}

    assert distribution == {"Phishing": 2, "Malware": 2, "Spam": 1}


def test_activity_buckets_count_scans_and_threats_per_hour(client):
    add_scan(client, "email", "phishing", NOW - timedelta(minutes=10), "AUTOMATED_BLOCK", 90, 90)
    add_scan(client, "sms", "ham", NOW - timedelta(minutes=20))
    add_scan(client, "sms", "spam", NOW - timedelta(hours=5), "AUTOMATED_BLOCK", 90, 90)
    add_scan(client, "sms", "spam", NOW - timedelta(hours=30), "AUTOMATED_BLOCK", 90, 90)  # outside 24h

    activity = get_dashboard(client)["activity"]

    assert (activity[-1]["scans"], activity[-1]["threats"]) == (2, 1)
    assert (activity[-6]["scans"], activity[-6]["threats"]) == (1, 1)
    assert sum(b["scans"] for b in activity) == 3


def test_recent_feed_is_newest_first_with_scores_and_utc_times(client):
    for minutes in range(10):
        add_scan(client, "sms", "ham", NOW - timedelta(minutes=minutes), risk=minutes)

    recent = get_dashboard(client)["recent"]

    assert len(recent) == 8
    assert recent[0]["risk_score"] == 0 and recent[-1]["risk_score"] == 7
    assert recent[0]["created_at"].endswith(("Z", "+00:00"))


def test_prediction_saves_scores_for_the_dashboard(client, monkeypatch):
    from app.services.text_llm_service import text_ml_service

    monkeypatch.setattr(text_ml_service, "predict_sms", lambda _t: {
        "channel": "sms", "label": "spam", "confidence": 0.9, "threat_score": 0.9,
        "risk_score": 90, "trust_score": 88, "action_status": "AUTOMATED_BLOCK",
        "models_agree": True, "models": [], "class_probabilities": {"ham": 0.1, "spam": 0.9},
    })
    client.post("/api/predict/sms", json={"text": "WIN cash now"})

    saved = client.get("/api/history").json()["items"][0]
    assert (saved["risk_score"], saved["trust_score"], saved["action_status"]) == (90, 88, "AUTOMATED_BLOCK")


def test_old_database_gets_the_new_columns_without_losing_rows(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE scans (id INTEGER PRIMARY KEY, channel VARCHAR(20), input_preview VARCHAR(200),"
            " label VARCHAR(30), confidence FLOAT, threat_score FLOAT, created_at DATETIME)"
        ))
        conn.execute(text(
            "INSERT INTO scans VALUES (1, 'sms', 'hi', 'ham', 0.9, 0.1, '2026-11-20 10:00:00')"
        ))

    added = add_missing_columns(engine)

    assert sorted(added) == ["scans.action_status", "scans.result_json", "scans.risk_score", "scans.trust_score"]
    assigned, redacted = migrate_scan_privacy(engine)
    assert (assigned, redacted) == (1, 1)
    columns = {c["name"] for c in inspect(engine).get_columns("scans")}
    assert {"risk_score", "trust_score", "action_status", "public_id"} <= columns
    with engine.connect() as conn:
        row = conn.execute(text(
            "SELECT count(*), max(risk_score), max(public_id), max(input_preview) FROM scans"
        )).one()
        assert row[0:2] == (1, None)
        assert len(row[2]) == 36
        assert row[3] == "[not retained]"
    assert add_missing_columns(engine) == []  # running again changes nothing
    engine.dispose()


def test_scan_summaries_expire_after_24_hours(tmp_path):
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(f"sqlite:///{tmp_path / 'retention.db'}")
    ScanRecord.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    now = datetime(2026, 11, 29, 12, 0)
    session.add_all([
        ScanRecord(
            channel="email", input_preview="[not retained]", label="phishing",
            confidence=0.9, threat_score=0.9, created_at=now - timedelta(hours=25),
        ),
        ScanRecord(
            channel="sms", input_preview="[not retained]", label="ham",
            confidence=0.9, threat_score=0.1, created_at=now - timedelta(hours=23),
        ),
    ])
    session.commit()

    assert purge_expired_scans(session, now=now) == 1
    assert session.query(ScanRecord).count() == 1
    session.close()
    engine.dispose()


@pytest.mark.parametrize("offset", [-841, 841])
def test_dashboard_rejects_impossible_time_zones(client, offset):
    response = client.get("/api/history/dashboard", params={"tz_offset_minutes": offset})
    assert response.status_code == 422
