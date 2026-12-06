from dataclasses import dataclass
from typing import Any, Callable

import numpy as np

from app.config import CONFIDENCE_THRESHOLD, ENSEMBLES
from app.services.scoring import member_agreement, risk_score, trust_fraction, trust_score

STATUS_PASS = "AUTOMATED_PASS"
STATUS_BLOCK = "AUTOMATED_BLOCK"
STATUS_REVIEW = "FLAGGED_FOR_HUMAN_REVIEW"


@dataclass
class Member:
    key: str
    name: str
    weight: float
    predict_proba: Callable[[Any], np.ndarray]  # returns [P(safe), P(harmful)]


def build_members(channel: str, factories: dict) -> list[Member]:
    """Build the models configured for a channel.

    factories maps key -> (display name, function returning a predict_proba callable).
    A member that fails to load (missing file, missing library) is skipped, so the
    ensemble degrades to the remaining models instead of crashing the server.
    """
    members = []
    for key, weight in ENSEMBLES[channel].items():
        name, factory = factories[key]
        try:
            members.append(Member(key, name, weight, factory()))
            print(f"[{channel}] loaded: {name}")
        except Exception as e:  # noqa: BLE001 - any load failure should skip, not crash
            print(f"[{channel}] NOT loaded: {name} ({type(e).__name__}: {e})")
    return members


class SoftVotingEnsemble:
    """Weighted average of member probabilities, with a review threshold."""

    def __init__(
        self,
        channel,
        class_names,
        members,
        threshold=CONFIDENCE_THRESHOLD,
        positive_threshold: float | None = None,
    ):
        if positive_threshold is not None and (
            len(class_names) != 2 or not 0.0 < positive_threshold < 1.0
        ):
            raise ValueError("A positive threshold requires two classes and must be between 0 and 1")
        self.channel = channel
        self.class_names = class_names  # (safe_label, harmful_label)
        self.members = members
        self.threshold = threshold
        self.positive_threshold = positive_threshold

    @property
    def member_keys(self) -> list[str]:
        return [m.key for m in self.members]

    def predict(self, inputs) -> dict:
        probs = np.stack([np.asarray(m.predict_proba(inputs), dtype=float) for m in self.members])
        weights = np.array([m.weight for m in self.members], dtype=float)
        weights = weights / weights.sum()
        avg = np.average(probs, axis=0, weights=weights)

        candidate = int(avg.argmax())
        best = candidate
        if self.positive_threshold is not None:
            best = int(avg[1] >= self.positive_threshold)
        confidence = float(avg[best])
        threat = float(avg[1])

        # Trust = confidence in the verdict, reduced when members disagree (see scoring.py)
        agreement = member_agreement(probs, weights, best, self.positive_threshold)
        if trust_fraction(confidence, agreement) < self.threshold:
            status = STATUS_REVIEW
        else:
            status = STATUS_BLOCK if best == 1 else STATUS_PASS

        votes = [
            {
                "key": m.key,
                "name": m.name,
                "weight": round(float(w), 4),
                "label": self.class_names[int(p.argmax())],
                "threat_score": round(float(p[1]), 4),
            }
            for m, w, p in zip(self.members, weights, probs)
        ]
        return {
            "channel": self.channel,
            "label": self.class_names[best],
            "candidate_label": self.class_names[candidate],
            "confidence": round(confidence, 4),
            "threat_score": round(threat, 4),
            "risk_score": risk_score(threat),
            "trust_score": trust_score(confidence, agreement),
            "agreement": round(agreement, 4),
            "action_status": status,
            "models_agree": len({int(p.argmax()) for p in probs}) == 1,
            "models": votes,
            "class_probabilities": {
                self.class_names[0]: round(float(avg[0]), 4),
                self.class_names[1]: round(float(avg[1]), 4),
            },
        }
