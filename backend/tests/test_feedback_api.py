"""POST /api/feedback: the in-app "Report a wrong result" form."""

from app.orm import ScanFeedback
from tests.test_history_api import add_scan


def _saved_feedback():
    from app.db import get_db
    from app.main import app

    db = next(app.dependency_overrides[get_db]())
    try:
        return [(f.scan_id, f.channel, f.predicted_label, f.correct_label, f.comment) for f in db.query(ScanFeedback)]
    finally:
        db.close()


def test_feedback_is_saved_with_labels_from_the_stored_scan(client):
    scan_id = add_scan("email", "phishing")
    response = client.post("/api/feedback", json={
        "scan_id": scan_id, "correct_label": "legitimate", "comment": "  Our real bank email.  ",
    })
    assert response.status_code == 201
    assert response.json()["received"] is True
    assert "Your report has been saved" in response.json()["message"]
    assert _saved_feedback() == [(scan_id, "email", "phishing", "legitimate", "Our real bank email.")]


def test_feedback_for_a_missing_scan_is_404(client):
    response = client.post("/api/feedback", json={
        "scan_id": "00000000-0000-4000-8000-000000000000", "correct_label": "legitimate",
    })
    assert response.status_code == 404
    assert _saved_feedback() == []


def test_feedback_label_must_suit_the_input_type_and_differ_from_the_result(client):
    scan_id = add_scan("sms", "spam")
    wrong_type = client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "benign"})
    same_label = client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "spam"})
    assert wrong_type.status_code == 422
    assert same_label.status_code == 422
    assert _saved_feedback() == []


def test_feedback_comment_is_limited_to_500_characters(client):
    scan_id = add_scan("pe", "malware")
    response = client.post("/api/feedback", json={"scan_id": scan_id, "correct_label": "benign", "comment": "x" * 501})
    assert response.status_code == 422
