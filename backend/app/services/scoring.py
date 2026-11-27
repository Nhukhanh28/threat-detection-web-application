"""Risk score and trust score shown on the Detection Report.

risk_score  (0-100): how dangerous the input looks. It is P(harmful) x 100.
trust_score (0-100): how much the user can rely on the verdict. It starts from the
                     ensemble's confidence in the chosen label and is reduced when the
                     ensemble members disagree with that label.

    trust = 100 x confidence x (0.5 + 0.5 x agreement)

agreement is the weighted share of members that voted for the final label
(1.0 = all members agree, 0.0 = every member voted the other way). Full
agreement leaves the confidence unchanged; total disagreement halves it.
A trust score below CONFIDENCE_THRESHOLD x 100 sends the scan to human review.
"""
from collections.abc import Sequence

import numpy as np


def _clamp(value: float) -> float:
    return min(1.0, max(0.0, float(value)))


def risk_score(threat: float) -> int:
    """P(harmful) as a 0-100 integer."""
    return round(_clamp(threat) * 100)


def member_agreement(
    member_probs: Sequence[Sequence[float]],
    weights: Sequence[float],
    final_index: int,
    positive_threshold: float | None = None,
) -> float:
    """Weighted share of members whose own decision matches the ensemble's final label.

    Each member decides with the same rule as the ensemble: argmax, or
    P(harmful) >= positive_threshold when the channel uses a custom threshold.
    """
    probs = np.asarray(member_probs, dtype=float)
    w = np.asarray(weights, dtype=float)
    if probs.ndim != 2 or len(probs) == 0 or len(probs) != len(w) or w.sum() <= 0:
        raise ValueError("member_probs and weights must describe at least one member")
    if positive_threshold is None:
        decisions = probs.argmax(axis=1)
    else:
        decisions = (probs[:, 1] >= positive_threshold).astype(int)
    w = w / w.sum()
    return float(w[decisions == final_index].sum())


def trust_score(confidence: float, agreement: float) -> int:
    """0-100 score for how far the verdict can be trusted."""
    return round(trust_fraction(confidence, agreement) * 100)


def trust_fraction(confidence: float, agreement: float) -> float:
    """Unrounded trust in 0-1, used for the human-review decision."""
    return _clamp(confidence) * (0.5 + 0.5 * _clamp(agreement))
