"""Tests with the real model files (Week 12 objective: adapt testing for ML models).

The other tests use stand-in models, so they check the application, not the models. These
load the real files from backend/models and check what matters for an ML model in an app:
- known examples get the expected label (sanity check);
- every result keeps its contract: probabilities add up to 1, scores stay in 0-100;
- the same input always gives the same result (deterministic inference);
- harmless changes (extra spaces, line breaks) do not change the verdict (invariance);
- unusual input (very long text, empty feature rows) still returns a result.

They are slow (DistilBERT takes a while to load), so they only run when asked:
    python -m pytest -m model --run-models
Without --run-models, or when the model files are missing, they are skipped.
"""
import pytest

from app.config import EXPLAIN_TOP_K
from app.services.malware_service import MalwareMLService
from app.services.text_llm_service import TextMLService

pytestmark = pytest.mark.model

# The same examples as tests/test_email_model.py and tests/test_api.py
PHISHING_EMAIL = ("Urgent account verification", "Click https://example.com/verify now and enter $500")
SAFE_EMAIL = ("Team meeting", "Hi, the project meeting is at 10am on Friday.")
SPAM_SMS = "WIN a FREE £1000 cash prize! Text WIN to 87121 now"
SAFE_SMS = "Hi, are we still meeting for lunch tomorrow?"


@pytest.fixture(scope="module")
def text_models():
    """A separate service, so the shared one used by the other tests stays unloaded."""
    service = TextMLService()
    service.load_models()
    if service.ensembles["email"] is None or service.ensembles["sms"] is None:
        pytest.skip("Email or SMS model files are not available")
    return service


@pytest.fixture(scope="module")
def malware_models():
    service = MalwareMLService()
    service.load_models()
    if service.ensembles["android"] is None or service.ensembles["pe"] is None:
        pytest.skip("Android or PE model files are not available")
    return service


def check_contract(result):
    """What the Detection Report relies on, whatever the input."""
    assert sum(result["class_probabilities"].values()) == pytest.approx(1, abs=1e-3)
    assert 0 <= result["risk_score"] <= 100
    assert 0 <= result["trust_score"] <= 100
    assert result["action_status"] in {"AUTOMATED_BLOCK", "AUTOMATED_PASS", "FLAGGED_FOR_HUMAN_REVIEW"}
    assert result["models"], "at least one model voted"
    assert len(result["top_features"]) <= EXPLAIN_TOP_K


@pytest.mark.parametrize(
    ("email", "expected_label"),
    [pytest.param(PHISHING_EMAIL, "phishing", id="ML-01 phishing email"),
     pytest.param(SAFE_EMAIL, "legitimate", id="ML-02 work email")],
)
def test_known_emails_get_the_expected_label(text_models, email, expected_label):
    result = text_models.predict_email(*email)
    assert result["label"] == expected_label
    check_contract(result)


@pytest.mark.parametrize(
    ("text", "expected_label"),
    [pytest.param(SPAM_SMS, "spam", id="ML-03 prize SMS"), pytest.param(SAFE_SMS, "ham", id="ML-04 lunch SMS")],
)
def test_known_sms_get_the_expected_label(text_models, text, expected_label):
    result = text_models.predict_sms(text)
    assert result["label"] == expected_label
    check_contract(result)


def test_ml05_same_input_gives_the_same_result(text_models):
    first = text_models.predict_sms(SPAM_SMS)
    second = text_models.predict_sms(SPAM_SMS)
    assert first["class_probabilities"] == second["class_probabilities"]
    assert first["top_features"] == second["top_features"]


@pytest.mark.parametrize(
    "variant",
    [pytest.param("  " + SPAM_SMS + "  ", id="ML-06 surrounding spaces"),
     pytest.param(SPAM_SMS.replace(" ", "  "), id="ML-07 double spaces"),
     pytest.param(SPAM_SMS.replace("! ", "!\n"), id="ML-08 line break")],
)
def test_harmless_formatting_does_not_change_the_verdict(text_models, variant):
    assert text_models.predict_sms(variant)["label"] == text_models.predict_sms(SPAM_SMS)["label"]


def test_ml09_a_very_long_email_is_cut_to_the_model_limit_not_rejected(text_models):
    """DistilBERT reads at most 512 tokens; a 50,000-character body must still be scanned."""
    body = ("Please review the attached quarterly report before the meeting. " * 800)[:50_000]
    check_contract(text_models.predict_email("Quarterly report", body))


@pytest.mark.parametrize("channel", [pytest.param("android", id="ML-10 Android"), pytest.param("pe", id="ML-11 PE")])
def test_a_row_of_zeros_still_gets_a_result(malware_models, channel):
    """Error guessing: a file where every feature is 0 (nothing detected) must not crash."""
    first_column = malware_models.columns[channel][0]
    result = getattr(malware_models, f"predict_{channel}")({first_column: 0})
    check_contract(result)


@pytest.mark.parametrize("channel", [pytest.param("android", id="ML-12 Android"), pytest.param("pe", id="ML-13 PE")])
def test_malware_models_are_deterministic(malware_models, channel):
    features = {name: 1 for name in malware_models.columns[channel][:20]}
    predict = getattr(malware_models, f"predict_{channel}")
    assert predict(features)["class_probabilities"] == predict(features)["class_probabilities"]
