"""Security testing (Week 12, Lecture 1: non-functional testing).

The lecture lists SQL injection, cross-site scripting, data protection and denial of
service. The application has no user accounts, so authentication is not tested.
"""
import json

import pytest
from fastapi.testclient import TestClient

from app.config import ALLOWED_ORIGINS
from app.db import get_db
from app.main import app
from app.orm import ScanRecord
from tests import stand_in_models
from tests.test_history_api import add_scan

pytestmark = pytest.mark.security

INJECTIONS = ["' OR '1'='1", "spam'; DROP TABLE scans; --", '" OR 1=1 --']


@pytest.fixture
def models(monkeypatch):
    stand_in_models.install(monkeypatch)


def stored_scans():
    db = next(app.dependency_overrides[get_db]())
    try:
        return db.query(ScanRecord).all()
    finally:
        db.close()


@pytest.mark.parametrize("text", INJECTIONS)
def test_sec01_sql_injection_in_history_filters_is_treated_as_text(client, text):
    add_scan("sms", "spam")
    add_scan("email", "phishing")

    for params in ({"search": text}, {"label": text}):
        response = client.get("/api/history", params=params)
        assert response.status_code == 200
        assert response.json()["total"] == 0  # matched nothing, did not return every row
    assert len(stored_scans()) == 2  # nothing was dropped or changed


@pytest.mark.parametrize("scan_id", INJECTIONS)
def test_sec02_sql_injection_in_a_scan_id_finds_nothing(client, scan_id):
    add_scan("sms", "spam")

    assert client.get(f"/api/history/{scan_id}").status_code == 404
    assert client.delete(f"/api/history/{scan_id}").status_code == 404
    assert len(stored_scans()) == 1


def test_sec03_script_in_a_message_is_returned_as_data_not_a_page(client, models):
    """Cross-site scripting: the API only ever answers with JSON, so a <script> in a message
    cannot run as a web page; React then shows any text as plain text."""
    response = client.post("/api/predict/sms", json={"text": "<script>alert('hi')</script> WIN a FREE cash prize now"})

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/json"


def test_sec04_the_submitted_message_is_not_stored(client, models):
    """Data protection: only the result is kept, never the whole message."""
    text = "My card number is 4111 1111 1111 1111, please WIN a FREE cash prize for me"
    client.post("/api/predict/sms", json={"text": text})

    (record,) = stored_scans()
    assert record.input_preview == "[not retained]"
    assert text not in (record.result_json or "")
    assert "4111 1111 1111 1111" not in (record.result_json or "")


def test_sec05_errors_do_not_reveal_how_the_server_works(client, monkeypatch):
    """An unexpected error returns a short message, not a stack trace or file paths."""
    from app.services.text_llm_service import text_ml_service

    def broken(_text):
        raise KeyError("internal_column_name")

    monkeypatch.setattr(text_ml_service, "predict_sms", broken)
    quiet_client = TestClient(app, raise_server_exceptions=False)

    response = quiet_client.post("/api/predict/sms", json={"text": "Hello, are we meeting today?"})

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert "Traceback" not in response.text and "internal_column_name" not in response.text


def test_sec06_only_the_frontend_origin_may_call_the_api(client):
    """CORS (Week 11): the browser may call the API only from the allowed frontend address."""
    allowed = client.get("/api/health", headers={"Origin": ALLOWED_ORIGINS[0]})
    other = client.get("/api/health", headers={"Origin": "https://evil.example"})

    assert allowed.headers.get("access-control-allow-origin") == ALLOWED_ORIGINS[0]
    assert "access-control-allow-origin" not in other.headers


def test_sec06b_a_request_cannot_set_its_own_verdict(client, models):
    """Extra fields such as a label are rejected, so a request cannot choose its result."""
    response = client.post("/api/predict/sms", json={"text": "WIN a FREE cash prize", "label": "ham"})
    assert response.status_code == 422


def test_sec07_text_scan_response_is_immediate_but_saved_report_is_redacted(client, models):
    response = client.post(
        "/api/predict/sms",
        json={"text": "Claim your FREE cash prize at http://win-prize.example/claim?id=55"},
    )
    assert response.status_code == 200
    immediate = response.json()
    assert "win-prize.example" in str(immediate["indicators"])
    assert any("cash" in feature["feature"] for feature in immediate["top_features"])
    assert response.json()["top_features"]

    (record,) = stored_scans()
    saved = record.result_json
    assert saved is not None
    assert "win-prize.example" not in saved
    assert "Claim" not in saved and "cash" not in saved and "prize" not in saved
    saved_result = json.loads(saved)
    assert saved_result["highlights"] == []
    assert saved_result["indicators"] == []
    assert all(
        feature["feature"].startswith("redacted_text_feature_")
        for feature in saved_result["top_features"]
    )
    assert any(feature["direction"] == "threat" for feature in saved_result["top_features"])


@pytest.mark.parametrize("search", ["%", "_", "\\"])
def test_sec08_search_like_metacharacters_are_treated_as_text(client, search):
    add_scan("sms", "spam")
    add_scan("email", "phishing")

    assert client.get("/api/history", params={"search": search}).json()["total"] == 0
