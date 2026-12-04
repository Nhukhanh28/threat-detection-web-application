import re
from pathlib import Path

import joblib
import numpy as np

from app.config import EXPLAIN_TOP_K, MAX_TOKENS, PATHS
from app.services.ensemble import SoftVotingEnsemble, build_members
from app.services.explain import LinearTextExplainer
from app.services.text_annotations import annotate_text
from app.services.text_preprocessing import (
    prepare_email_classical,
    prepare_email_light,
    prepare_sms_classical,
    prepare_sms_light,
)


def _sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def _distilbert_fn(path: Path, max_length: int):
    """Load a fine-tuned DistilBERT checkpoint; returns [P(safe), P(harmful)] for one text."""
    import torch  # imported here so a missing torch only disables this member
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    if not (path.exists() and any(path.iterdir())):
        raise FileNotFoundError(path)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    tokenizer = AutoTokenizer.from_pretrained(path)
    model = AutoModelForSequenceClassification.from_pretrained(path).to(device).eval()

    def predict(prepared: dict) -> np.ndarray:
        enc = tokenizer(
            prepared["light"], truncation=True, max_length=max_length, return_tensors="pt"
        ).to(device)
        with torch.inference_mode():
            return torch.softmax(model(**enc).logits, dim=-1)[0].cpu().numpy()

    return predict


def _tfidf_proba_fn(vectorizer, model):
    return lambda prepared: model.predict_proba(vectorizer.transform([prepared["classical"]]))[0]


def _tfidf_svm_fn(vectorizer, model):
    """LinearSVC has no probabilities; squash the decision score with a sigmoid."""
    def predict(prepared: dict) -> np.ndarray:
        spam = float(_sigmoid(model.decision_function(vectorizer.transform([prepared["classical"]]))[0]))
        return np.array([1.0 - spam, spam])

    return predict


class TextMLService:
    """Email and SMS detection. Each channel is a weighted ensemble of two models."""

    # Linear TF-IDF model used to explain each channel: (folder key, model file, display name)
    EXPLAINERS = {
        "email": ("email_classical", "logistic_regression_model.pkl", "TF-IDF + Logistic Regression"),
        "sms": ("sms_classical", "linear_svc_model.pkl", "TF-IDF + Linear SVM"),
    }

    def __init__(self):
        self.ensembles: dict[str, SoftVotingEnsemble | None] = {"email": None, "sms": None}
        self.explainers: dict[str, LinearTextExplainer] = {}

    def load_models(self):
        self._load_email()
        self._load_sms()
        for channel in self.EXPLAINERS:
            self._load_explainer(channel)

    def _load_explainer(self, channel: str):
        folder, filename, name = self.EXPLAINERS[channel]
        cdir = PATHS[folder]
        try:
            self.explainers[channel] = LinearTextExplainer(
                joblib.load(cdir / "tfidf_vectorizer.pkl"), joblib.load(cdir / filename), name
            )
            print(f"[{channel}] loaded explainer: {name}")
        except Exception as e:  # noqa: BLE001 - explanations are optional
            print(f"[{channel}] explainer NOT loaded: {name} ({type(e).__name__}: {e})")

    def _explain(
        self, channel: str, classical_text: str, fields: list[tuple[str, str]], result: dict
    ) -> dict:
        """Add model highlights and rule matches without blocking the prediction."""
        explainer = self.explainers.get(channel)
        result["top_features"] = []
        result["explained_by"] = None
        result["explanation_summary"] = None
        if explainer is not None:
            try:
                result["top_features"] = explainer.explain(classical_text, EXPLAIN_TOP_K)
                result["explanation_summary"] = explainer.explanation_summary(classical_text, EXPLAIN_TOP_K)
                result["explained_by"] = explainer.name
            except Exception as e:  # noqa: BLE001
                print(f"[{channel}] explanation failed ({type(e).__name__}: {e})")
        result["highlights"], result["indicators"] = annotate_text(
            fields, result["top_features"]
        )
        return result

    def _load_email(self):
        cdir = PATHS["email_classical"]
        vec = lambda: joblib.load(cdir / "tfidf_vectorizer.pkl")  # noqa: E731
        factories = {
            "distilbert": ("DistilBERT", lambda: _distilbert_fn(PATHS["email_distilbert"], MAX_TOKENS["email"])),
            "tfidf_lr": ("TF-IDF + Logistic Regression", lambda: _tfidf_proba_fn(vec(), joblib.load(cdir / "logistic_regression_model.pkl"))),
            "tfidf_nb": ("TF-IDF + Naive Bayes", lambda: _tfidf_proba_fn(vec(), joblib.load(cdir / "naive_bayes_model.pkl"))),
        }
        members = build_members("email", factories)
        if members:
            self.ensembles["email"] = SoftVotingEnsemble("email", ("legitimate", "phishing"), members)

    def _load_sms(self):
        cdir = PATHS["sms_classical"]
        vec = lambda: joblib.load(cdir / "tfidf_vectorizer.pkl")  # noqa: E731
        factories = {
            "distilbert": ("DistilBERT", lambda: _distilbert_fn(PATHS["sms_distilbert"], MAX_TOKENS["sms"])),
            "tfidf_svm": ("TF-IDF + Linear SVM", lambda: _tfidf_svm_fn(vec(), joblib.load(cdir / "linear_svc_model.pkl"))),
            "tfidf_lr": ("TF-IDF + Logistic Regression", lambda: _tfidf_proba_fn(vec(), joblib.load(cdir / "logistic_regression_model.pkl"))),
        }
        members = build_members("sms", factories)
        if members:
            self.ensembles["sms"] = SoftVotingEnsemble("sms", ("ham", "spam"), members)

    def _ensemble(self, channel: str) -> SoftVotingEnsemble:
        ens = self.ensembles[channel]
        if ens is None:
            raise RuntimeError(f"No {channel} models are loaded")
        return ens

    def predict_email(self, subject: str, body: str) -> dict:
        ens = self._ensemble("email")
        light = prepare_email_light(subject, body)
        classical = prepare_email_classical(subject, body)
        if not light or not classical:
            raise ValueError("Email is empty after cleaning")
        result = ens.predict({"light": light, "classical": classical})
        result = self._explain(
            "email", classical, [("subject", subject), ("body", body)], result
        )
        if not subject.strip() and not re.search(r"\bunknown\b", body, re.IGNORECASE):
            # An empty subject reaches the model as the word "unknown" (as in the training
            # data), so label that signal in plain words instead of showing "unknown"
            for item in result["top_features"]:
                if item["feature"] == "unknown":
                    item["display_name"] = "(no subject)"
        return result

    def predict_sms(self, text: str) -> dict:
        ens = self._ensemble("sms")
        light = prepare_sms_light(text)
        classical = prepare_sms_classical(text)
        if not light or not classical:
            raise ValueError("Message is empty after cleaning")
        result = ens.predict({"light": light, "classical": classical})
        return self._explain("sms", classical, [("text", text)], result)

    def status(self) -> dict:
        return {ch: (e.member_keys if e else []) for ch, e in self.ensembles.items()}


# Single shared instance for the whole FastAPI app
text_ml_service = TextMLService()
