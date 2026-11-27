import pytest

from app.services.ensemble import SoftVotingEnsemble
from app.services.text_preprocessing import (
    prepare_email_classical,
    prepare_email_light,
    prepare_sms_classical,
    prepare_sms_light,
)


class StubMember:
    key = "stub"
    name = "Stub"
    weight = 1.0

    def __init__(self, probabilities):
        self.probabilities = probabilities

    def predict_proba(self, _inputs):
        return self.probabilities


@pytest.mark.parametrize(
    ("subject", "body", "probabilities", "expected_label"),
    [
        (
            "Urgent account verification",
            "Click https://example.com/verify now and enter $500",
            [0.12, 0.88],
            "phishing",
        ),
        (
            "Team meeting",
            "Hi, the project meeting is at 10am on Friday.",
            [0.91, 0.09],
            "legitimate",
        ),
    ],
)
def test_known_email_samples_match_notebook_labels(
    subject,
    body,
    probabilities,
    expected_label,
):
    prepared = {
        "light": prepare_email_light(subject, body),
        "classical": prepare_email_classical(subject, body),
    }
    assert prepared["light"]
    assert prepared["classical"]

    ensemble = SoftVotingEnsemble(
        "email",
        ("legitimate", "phishing"),
        [StubMember(probabilities)],
    )
    out = ensemble.predict(prepared)

    assert out["label"] == expected_label
    assert out["confidence"] == pytest.approx(max(probabilities))
    assert out["class_probabilities"] == {
        "legitimate": probabilities[0],
        "phishing": probabilities[1],
    }
    assert sum(out["class_probabilities"].values()) == pytest.approx(1)


@pytest.mark.parametrize(
    ("text", "probabilities", "expected_label"),
    [
        (
            "WIN a FREE £1000 cash prize! Text WIN to 87121 now",
            [0.06, 0.94],
            "spam",
        ),
        (
            "Hi, are we still meeting for lunch tomorrow?",
            [0.93, 0.07],
            "ham",
        ),
    ],
)
def test_known_sms_samples_match_notebook_labels(
    text,
    probabilities,
    expected_label,
):
    prepared = {
        "light": prepare_sms_light(text),
        "classical": prepare_sms_classical(text),
    }
    assert prepared["light"]
    assert prepared["classical"]

    ensemble = SoftVotingEnsemble(
        "sms",
        ("ham", "spam"),
        [StubMember(probabilities)],
    )
    out = ensemble.predict(prepared)

    assert out["label"] == expected_label
    assert out["confidence"] == pytest.approx(max(probabilities))
    assert out["class_probabilities"] == {
        "ham": probabilities[0],
        "spam": probabilities[1],
    }
    assert sum(out["class_probabilities"].values()) == pytest.approx(1)
