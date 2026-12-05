"""Decision table testing (Week 12, Lecture 2): the recommendation shown for every scan.

Conditions                         | DT-01 | DT-02 | DT-03  | DT-04  | DT-05  | DT-06
-----------------------------------|-------|-------|--------|--------|--------|-------
Verdict is harmful                 |  Yes  |  No   |  Yes   |  No    |  Yes   |  No
Trust score at least 85            |  Yes  |  Yes  |  No    |  No    |  Yes   |  Yes
Text looks like English            |  Yes  |  Yes  |  Yes   |  Yes   |  No    |  No
-----------------------------------|-------|-------|--------|--------|--------|-------
Action: AUTOMATED_BLOCK            |   X   |       |        |        |        |
Action: AUTOMATED_PASS             |       |   X   |        |        |        |
Action: FLAGGED_FOR_HUMAN_REVIEW   |       |       |   X    |   X    |   X    |   X

The two remaining combinations (low trust and not English) also lead to human review, so
they are merged into DT-03/DT-04, as in the lecture's login example.
DT-07 and DT-08 test the trust condition right at its boundary (85 exactly, just under).
"""
import numpy as np
import pytest

from app.services.ensemble import STATUS_BLOCK, STATUS_PASS, STATUS_REVIEW, Member, SoftVotingEnsemble
from tests import stand_in_models

HARMFUL_ENGLISH = "WIN a FREE cash prize! Claim it now by replying to this message"
SAFE_ENGLISH = "Hi, are we still meeting for lunch tomorrow at the usual place?"
HARMFUL_SPANISH = "Gane un premio cash prize: haga clic aquí para su cuenta y para el premio free"
SAFE_SPANISH = "Hola, nos vemos mañana en la oficina para la reunión de las diez"


@pytest.mark.parametrize(
    ("text", "models_disagree", "expected_label", "expected_action"),
    [
        pytest.param(HARMFUL_ENGLISH, False, "spam", STATUS_BLOCK, id="DT-01 harmful, high trust, English"),
        pytest.param(SAFE_ENGLISH, False, "ham", STATUS_PASS, id="DT-02 safe, high trust, English"),
        pytest.param(HARMFUL_ENGLISH, True, "spam", STATUS_REVIEW, id="DT-03 harmful, low trust, English"),
        pytest.param(SAFE_ENGLISH, True, "ham", STATUS_REVIEW, id="DT-04 safe, low trust, English"),
        pytest.param(HARMFUL_SPANISH, False, "spam", STATUS_REVIEW, id="DT-05 harmful, high trust, not English"),
        pytest.param(SAFE_SPANISH, False, "ham", STATUS_REVIEW, id="DT-06 safe, high trust, not English"),
    ],
)
def test_recommendation_follows_the_decision_table(
    client, monkeypatch, text, models_disagree, expected_label, expected_action
):
    stand_in_models.install(monkeypatch, models_disagree=models_disagree)

    result = client.post("/api/predict/sms", json={"text": text}).json()

    assert result["action_status"] == expected_action
    if not models_disagree:
        # With both models agreeing, the verdict itself must not change
        assert result["label"] == expected_label
        assert result["trust_score"] >= 85
    else:
        assert result["trust_score"] < 85


def fixed_member(probabilities):
    return Member("fixed", "Fixed model", 1.0, lambda _inputs: np.array(probabilities))


@pytest.mark.parametrize(
    ("probabilities", "expected_action"),
    [
        pytest.param([0.15, 0.85], STATUS_BLOCK, id="DT-07 trust exactly 85 (automatic block)"),
        pytest.param([0.151, 0.849], STATUS_REVIEW, id="DT-08 trust just under 85 (human review)"),
    ],
)
def test_trust_condition_at_its_boundary(probabilities, expected_action):
    """One model, so agreement is 100% and trust equals the confidence."""
    ensemble = SoftVotingEnsemble("sms", ("ham", "spam"), [fixed_member(probabilities)])
    assert ensemble.predict({})["action_status"] == expected_action
