"""Acceptance tests: user stories (Week 12 workshop, acceptance_tests/test_acceptance.py).

Each test is one user story written as "As a ..., I want ..., so that ...". The steps
are what the user does on the website, sent to the same API the React pages call.
The models are small stand-ins (tests/stand_in_models.py), so the stories check what
the application does with a result, not how accurate the real models are.
"""
import pytest

from tests import stand_in_models

pytestmark = pytest.mark.acceptance

SPAM_SMS = "WIN a FREE cash prize! Claim it now by replying WIN to this number"
SAFE_SMS = "Hi, are we still meeting for lunch tomorrow at the usual place?"
PHISHING_EMAIL = {
    "subject": "Urgent: verify your account",
    "body": "Please verify your password at http://bad.example today or your account will be closed.",
}


@pytest.fixture
def models(monkeypatch):
    stand_in_models.install(monkeypatch)


def test_us01_check_a_suspicious_sms(client, models):
    """US-01: As a bank customer, I want to paste a suspicious SMS and see if it is spam,
    how risky it is and what to do, so that I know whether to trust it."""
    result = client.post("/api/predict/sms", json={"text": SPAM_SMS}).json()

    assert result["label"] == "spam"
    assert 0 <= result["risk_score"] <= 100 and result["risk_score"] >= 50
    assert result["action_status"] == "AUTOMATED_BLOCK"
    assert {"key", "name", "weight", "label", "threat_score"} <= set(result["models"][0])


def test_us02_see_why_an_email_looks_like_phishing(client, models):
    """US-02: As a bank customer, I want to see which words and patterns made an email look
    like phishing, so that I can spot the same tricks next time."""
    result = client.post("/api/predict/email", json=PHISHING_EMAIL).json()

    assert result["label"] == "phishing"
    threat_words = {item["feature"] for item in result["top_features"] if item["direction"] == "threat"}
    assert {"verify", "password"} & threat_words
    assert {"credential_request", "url_present"} <= {item["code"] for item in result["indicators"]}
    # Every highlight points at the exact words in the email that was sent
    for item in result["highlights"]:
        source = PHISHING_EMAIL[item["field"]]
        assert source[item["start"]:item["end"]] == item["text"]


def test_us03_check_an_android_app(client, models):
    """US-03: As a security analyst, I want to upload an Android app's feature file and
    learn whether the app is malware, so that I can decide whether to allow it."""
    harmful = client.post("/api/predict/malware/file", files={
        "file": ("app.csv", stand_in_models.android_csv(send_sms=2, read_contacts=1), "text/csv"),
    }).json()
    harmless = client.post("/api/predict/malware/file", files={
        "file": ("app.csv", stand_in_models.android_csv(access_internet=1), "text/csv"),
    }).json()

    assert (harmful["channel"], harmful["label"], harmful["action_status"]) == ("android", "malware", "AUTOMATED_BLOCK")
    assert (harmless["label"], harmless["action_status"]) == ("benign", "AUTOMATED_PASS")


def test_us04_see_todays_activity_on_the_dashboard(client, models):
    """US-04: As a security analyst, I want the Dashboard to count today's threats and safe
    results by type, so that I can see what is happening at a glance."""
    client.post("/api/predict/sms", json={"text": SPAM_SMS})
    client.post("/api/predict/sms", json={"text": SAFE_SMS})
    client.post("/api/predict/email", json=PHISHING_EMAIL)

    dashboard = client.get("/api/history/dashboard", params={"tz_offset_minutes": 420}).json()

    cards = dashboard["cards"]
    assert (cards["total_today"], cards["threats_today"], cards["safe_today"]) == (3, 2, 1)
    distribution = {item["category"]: item["count"] for item in dashboard["distribution"]}
    assert distribution == {"Phishing": 1, "Spam": 1, "Malware": 0}
    assert len(dashboard["recent"]) == 3
    assert sum(bucket["scans"] for bucket in dashboard["activity"]) == 3


def test_us05_find_and_reopen_a_past_report(client, models):
    """US-05: As a security analyst, I want to filter History to phishing results and reopen
    a report, so that I can review it again later."""
    phishing = client.post("/api/predict/email", json=PHISHING_EMAIL).json()
    client.post("/api/predict/sms", json={"text": SPAM_SMS})

    found = client.get("/api/history", params={"label": "phishing"}).json()

    assert [item["id"] for item in found["items"]] == [phishing["id"]]
    assert client.get(f"/api/history/{phishing['id']}").json()["label"] == "phishing"


def test_us06_report_a_wrong_result(client, models):
    """US-06: As a customer, I want to report a result I think is wrong, so that the team
    can improve the models."""
    scan_id = client.post("/api/predict/sms", json={"text": SPAM_SMS}).json()["id"]

    response = client.post("/api/feedback", json={
        "scan_id": scan_id, "correct_label": "ham", "comment": "This is from my real bank.",
    })

    assert response.status_code == 201
    assert "saved" in response.json()["message"]


def test_us07_warned_when_a_message_is_not_in_english(client, models):
    """US-07: As a customer who pastes a message in another language, I want to be told the
    result is not reliable, so that I do not trust a wrong answer."""
    result = client.post("/api/predict/sms", json={
        "text": "Su cuenta ha sido suspendida. Haga clic aquí para verificar sus datos.",
    }).json()

    assert result["language_supported"] is False
    assert result["action_status"] == "FLAGGED_FOR_HUMAN_REVIEW"


@pytest.mark.parametrize(
    ("request_kwargs", "message_part"),
    [
        pytest.param({"json": {"text": "   "}}, "must not be blank", id="blank SMS"),
        pytest.param({"json": {"text": "您的账户已被暂停"}}, "only understand English", id="no English letters"),
    ],
)
def test_us08_told_what_to_fix_in_a_message(client, models, request_kwargs, message_part):
    """US-08: As a customer, when my message cannot be scanned I want a clear message
    saying what to fix, so that I can try again."""
    response = client.post("/api/predict/sms", **request_kwargs)

    assert response.status_code == 422
    assert message_part in response.json()["detail"][0]["msg"]


def test_us08_told_which_files_are_accepted(client, models):
    """US-08 (files): uploading a PDF explains which files can be scanned."""
    response = client.post("/api/predict/malware/file", files={"file": ("statement.pdf", b"%PDF-1.7", "application/pdf")})

    assert response.status_code == 422
    assert response.json()["detail"] == "Upload a Windows .exe or a CSV/JSON feature file."
