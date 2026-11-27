import numpy as np
import pytest

from app.services.ensemble import Member, SoftVotingEnsemble
from app.services.scoring import member_agreement, risk_score, trust_score


def fixed(probabilities):
    return lambda _inputs: np.array(probabilities)


def ensemble(*members, positive_threshold=None):
    return SoftVotingEnsemble(
        "sms",
        ("ham", "spam"),
        [Member(f"m{i}", f"Model {i}", weight, fixed(p)) for i, (weight, p) in enumerate(members)],
        threshold=0.85,
        positive_threshold=positive_threshold,
    )


@pytest.mark.parametrize(
    ("threat", "expected"),
    [(0.0, 0), (0.874, 87), (0.875, 88), (1.0, 100), (-0.2, 0), (1.3, 100)],
)
def test_risk_score_is_threat_probability_out_of_100(threat, expected):
    assert risk_score(threat) == expected


@pytest.mark.parametrize(
    ("confidence", "agreement", "expected"),
    [
        (0.87, 1.0, 87),  # all models agree: trust equals confidence (Assignment 1 example)
        (0.90, 0.6, 72),  # 40% of the weight disagrees: 0.90 x 0.80
        (0.90, 0.0, 45),  # every model disagrees: confidence is halved
        (0.50, 1.0, 50),
    ],
)
def test_trust_score_reduces_confidence_when_models_disagree(confidence, agreement, expected):
    assert trust_score(confidence, agreement) == expected


def test_member_agreement_is_weighted_share_voting_for_final_label():
    probs = [[0.1, 0.9], [0.8, 0.2]]
    assert member_agreement(probs, [0.6, 0.4], final_index=1) == pytest.approx(0.6)
    assert member_agreement(probs, [0.6, 0.4], final_index=0) == pytest.approx(0.4)


def test_member_agreement_uses_the_channel_threshold():
    # 0.65 is malware by argmax, but benign under a 0.70 malware threshold
    assert member_agreement([[0.35, 0.65]], [1.0], final_index=0, positive_threshold=0.70) == 1.0


def test_member_agreement_rejects_empty_input():
    with pytest.raises(ValueError):
        member_agreement([], [], final_index=0)


def test_agreeing_confident_models_are_blocked_automatically():
    result = ensemble((0.5, [0.04, 0.96]), (0.5, [0.06, 0.94])).predict("text")

    assert result["label"] == "spam"
    assert result["risk_score"] == 95
    assert result["agreement"] == 1.0
    assert result["trust_score"] == 95
    assert result["action_status"] == "AUTOMATED_BLOCK"


def test_safe_verdict_has_low_risk_and_high_trust():
    result = ensemble((0.5, [0.95, 0.05]), (0.5, [0.91, 0.09])).predict("text")

    assert result["label"] == "ham"
    assert result["risk_score"] == 7
    assert result["trust_score"] == 93
    assert result["action_status"] == "AUTOMATED_PASS"


def test_disagreement_sends_a_confident_average_to_human_review():
    # Average spam probability is 0.86 (above 0.85), but the 0.2-weight model says ham
    result = ensemble((0.8, [0.0, 1.0]), (0.2, [0.7, 0.3])).predict("text")

    assert result["label"] == "spam"
    assert result["confidence"] == pytest.approx(0.86)
    assert result["agreement"] == pytest.approx(0.8)
    assert result["trust_score"] == 77  # 0.86 x 0.9
    assert result["models_agree"] is False
    assert result["action_status"] == "FLAGGED_FOR_HUMAN_REVIEW"


def test_scores_stay_within_0_and_100():
    for p in ([1.0, 0.0], [0.0, 1.0], [0.5, 0.5]):
        result = ensemble((1.0, p)).predict("text")
        assert 0 <= result["risk_score"] <= 100
        assert 0 <= result["trust_score"] <= 100
