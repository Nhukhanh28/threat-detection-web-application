"""Small stand-in models for the system, acceptance and security tests.

The real model files are large and slow to load, so these tests swap in tiny models
that behave predictably. Everything else is the real application code: input
validation, text cleaning, the soft-voting ensemble, risk and trust scores, the
human-review rule, the language check, explanations, the database and the API.

- Text: each "model" flags a message as harmful when it contains two or more
  threat words. A small TF-IDF + Logistic Regression model explains the result.
- Android: a feature row is malware when it both sends SMS and reads contacts.
"""
import re

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from app.services.ensemble import Member, SoftVotingEnsemble
from app.services.explain import LinearTextExplainer
from app.services.malware_service import malware_ml_service
from app.services.text_llm_service import text_ml_service

THREAT_WORDS = {"win", "free", "cash", "prize", "claim", "urgent", "verify", "account", "password"}
ANDROID_COLUMNS = ["send_sms", "read_contacts", "access_internet", "create_process"]

# Example messages used to train the explainer (1 = harmful, 0 = safe)
TRAINING_TEXTS = [
    ("win a free cash prize claim now", 1),
    ("urgent verify your account password", 1),
    ("claim your prize urgent", 1),
    ("verify account now to win cash", 1),
    ("lunch at noon tomorrow with the team", 0),
    ("the meeting moved to friday", 0),
    ("thanks for the notes see you soon", 0),
    ("can you pick up milk on the way home", 0),
]

HARMFUL = np.array([0.04, 0.96])
SAFE = np.array([0.96, 0.04])


def threat_word_count(text: str) -> int:
    return len(set(re.findall(r"[a-z]+", text.lower())) & THREAT_WORDS)


def keyword_member(key: str, name: str, weight: float, *, flips: bool = False) -> Member:
    """A model that votes harmful for two or more threat words (or the opposite when flips=True)."""
    def predict(prepared: dict) -> np.ndarray:
        harmful = threat_word_count(prepared["classical"]) >= 2
        if flips:
            harmful = not harmful
        return HARMFUL if harmful else SAFE

    return Member(key, name, weight, predict)


def android_member(key: str, name: str, weight: float) -> Member:
    def predict(row) -> np.ndarray:
        harmful = row["send_sms"].iloc[0] > 0 and row["read_contacts"].iloc[0] > 0
        return HARMFUL if harmful else SAFE

    return Member(key, name, weight, predict)


def text_explainer() -> LinearTextExplainer:
    texts, labels = zip(*TRAINING_TEXTS)
    vectorizer = TfidfVectorizer().fit(texts)
    model = LogisticRegression().fit(vectorizer.transform(texts), labels)
    return LinearTextExplainer(vectorizer, model, "TF-IDF + Logistic Regression")


def install(monkeypatch, *, models_disagree: bool = False) -> None:
    """Put the stand-in models into the shared services for one test.

    models_disagree=True makes the second text model vote the other way, so the
    ensemble is unsure and the scan should go to human review.
    """
    explainer = text_explainer()
    for channel, classes in (("sms", ("ham", "spam")), ("email", ("legitimate", "phishing"))):
        members = [
            keyword_member("tfidf_lr", "Keyword model A", 0.5),
            keyword_member("tfidf_svm", "Keyword model B", 0.5, flips=models_disagree),
        ]
        monkeypatch.setitem(text_ml_service.ensembles, channel, SoftVotingEnsemble(channel, classes, members))
        monkeypatch.setitem(text_ml_service.explainers, channel, explainer)

    android = SoftVotingEnsemble(
        "android", ("benign", "malware"),
        [android_member("xgboost", "Permission model A", 0.5), android_member("random_forest", "Permission model B", 0.5)],
    )
    monkeypatch.setitem(malware_ml_service.ensembles, "android", android)
    monkeypatch.setitem(malware_ml_service.columns, "android", ANDROID_COLUMNS)


def android_csv(**values) -> str:
    """One-row Android feature CSV; features not given are 0."""
    row = [str(values.get(column, 0)) for column in ANDROID_COLUMNS]
    return ",".join(ANDROID_COLUMNS) + "\n" + ",".join(row) + "\n"
