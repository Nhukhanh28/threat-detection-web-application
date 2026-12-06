import numpy as np
import pandas as pd
import pytest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.svm import LinearSVC

from app.services.explain import LinearTextExplainer, TreeContributionExplainer
from app.services.malware_service import MalwareMLService
from app.services.text_annotations import annotate_text
from app.services.text_llm_service import TextMLService

TEXTS = [
    "verify your account now urltoken",
    "urgent verify password urltoken",
    "claim your prize now urltoken",
    "lunch tomorrow with the team",
    "see you at the meeting tomorrow",
    "thanks for the notes from the meeting",
]
LABELS = [1, 1, 1, 0, 0, 0]


@pytest.fixture(scope="module")
def vectorizer():
    return TfidfVectorizer().fit(TEXTS)


@pytest.mark.parametrize("model_class", [LogisticRegression, LinearSVC])
def test_text_explainer_ranks_threat_terms_first(vectorizer, model_class):
    model = model_class().fit(vectorizer.transform(TEXTS), LABELS)
    explainer = LinearTextExplainer(vectorizer, model, "test model")

    top = explainer.explain("please verify your account urltoken", top_k=3)

    assert len(top) == 3
    assert {item["feature"] for item in top} <= {"verify", "your", "account", "urltoken", "please"}
    assert all(item["direction"] == "threat" for item in top)
    assert all(item["contribution"] > 0 for item in top)
    magnitudes = [abs(item["contribution"]) for item in top]
    assert magnitudes == sorted(magnitudes, reverse=True)


def test_text_explainer_shows_safe_terms_and_readable_tokens(vectorizer):
    model = LogisticRegression().fit(vectorizer.transform(TEXTS), LABELS)
    explainer = LinearTextExplainer(vectorizer, model, "test model")

    safe = explainer.explain("meeting tomorrow", top_k=5)
    assert safe and all(item["direction"] == "safe" for item in safe)

    link = [item for item in explainer.explain("urltoken", top_k=5) if item["feature"] == "urltoken"]
    assert link[0]["display_name"] == "a link"

    number_texts = ["numtoken claim now", "meeting tomorrow", "numtoken urgent", "lunch tomorrow"]
    number_labels = [1, 0, 1, 0]
    number_vectorizer = TfidfVectorizer().fit(number_texts)
    number_model = LogisticRegression().fit(number_vectorizer.transform(number_texts), number_labels)
    number_explainer = LinearTextExplainer(number_vectorizer, number_model, "test model")
    number = [item for item in number_explainer.explain("numtoken", top_k=5) if item["feature"] == "numtoken"]
    assert number[0]["display_name"] == "a number"

def test_text_explainer_hides_pipeline_labels_and_adds_residual(vectorizer):
    model = LogisticRegression().fit(vectorizer.transform(TEXTS), LABELS)
    explainer = LinearTextExplainer(vectorizer, model, "test model")

    items = explainer.explain("subject urgent | body verify account numtoken", top_k=10)
    assert "subject" not in {item["feature"] for item in items}
    assert "body" not in {item["feature"] for item in items}

    summary = explainer.explanation_summary("subject urgent | body verify account numtoken", top_k=10)
    assert summary["unit"] == "log-odds"
    assert summary["top_terms"] + summary["residual"] == pytest.approx(summary["total"], abs=1e-3)


def test_text_explainer_ignores_unknown_words(vectorizer):
    model = LogisticRegression().fit(vectorizer.transform(TEXTS), LABELS)
    assert LinearTextExplainer(vectorizer, model, "test").explain("zzz qqq") == []


def test_text_annotations_map_features_and_rules_to_source_positions():
    source = "Urgent: verify your account at https://bad.example and claim £100."
    features = [
        {"feature": "verify", "direction": "threat", "contribution": 0.4},
        {"feature": "url_token", "direction": "threat", "contribution": 0.3},
        {"feature": "moneytoken", "direction": "safe", "contribution": -0.1},
    ]

    highlights, indicators = annotate_text([("text", source)], features)

    assert any(
        h["field"] == "text" and h["text"] == "verify"
        and source[h["start"]:h["end"]] == h["text"]
        for h in highlights
    )
    assert any(h["text"] == "https://bad.example" and h["feature"] == "url_token" for h in highlights)
    assert any(h["text"] == "£100" and h["feature"] == "moneytoken" for h in highlights)
    assert {item["code"] for item in indicators} == {
        "url_present", "urgency_language", "credential_request", "financial_lure"
    }
    assert all(source[item["start"]:item["end"]] == item["text"] for item in indicators)


def test_text_explainer_rejects_models_without_coefficients(vectorizer):
    with pytest.raises(ValueError):
        LinearTextExplainer(vectorizer, object(), "no coefficients")


def test_tree_explainer_contributions_add_up_to_the_model_output():
    xgb = pytest.importorskip("xgboost")
    rng = np.random.default_rng(42)
    columns = ["GetProcAddress", "VirtualAlloc", "WriteFile", "Sleep"]
    X = pd.DataFrame(rng.integers(0, 2, size=(200, 4)), columns=columns)
    y = ((X["GetProcAddress"] == 1) & (X["VirtualAlloc"] == 1)).astype(int)
    model = xgb.XGBClassifier(n_estimators=20, max_depth=3).fit(X, y)
    explainer = TreeContributionExplainer(model, "XGBoost")

    row = pd.DataFrame([[1, 1, 0, 0]], columns=columns)
    top = explainer.explain(row, top_k=4)

    assert top[0]["feature"] in {"GetProcAddress", "VirtualAlloc"}
    assert top[0]["direction"] == "threat"
    matrix = xgb.DMatrix(row.astype(float))
    margin = float(model.get_booster().predict(matrix, output_margin=True)[0])
    contributions = model.get_booster().predict(matrix, pred_contribs=True)[0]
    assert contributions.sum() == pytest.approx(margin, abs=1e-4)
    assert {item["feature"] for item in top} <= set(columns)


def test_text_service_returns_explanation_with_prediction(vectorizer):
    from app.services.ensemble import Member, SoftVotingEnsemble

    model = LogisticRegression().fit(vectorizer.transform(TEXTS), LABELS)
    service = TextMLService()
    service.ensembles["sms"] = SoftVotingEnsemble(
        "sms", ("ham", "spam"), [Member("lr", "LR", 1.0, lambda _p: np.array([0.1, 0.9]))]
    )
    service.explainers["sms"] = LinearTextExplainer(vectorizer, model, "TF-IDF + Logistic Regression")

    source = "Verify your account now http://bad.example"
    result = service.predict_sms(source)

    assert result["explained_by"] == "TF-IDF + Logistic Regression"
    assert result["top_features"]
    assert result["top_features"][0]["direction"] == "threat"
    assert any(
        item["text"].lower() == "verify"
        and source[item["start"]:item["end"]] == item["text"]
        for item in result["highlights"]
    )
    assert any(item["code"] == "url_present" for item in result["indicators"])


def test_text_service_keeps_rule_indicators_without_explainer():
    from app.services.ensemble import Member, SoftVotingEnsemble

    service = TextMLService()
    service.ensembles["sms"] = SoftVotingEnsemble(
        "sms", ("ham", "spam"), [Member("lr", "LR", 1.0, lambda _p: np.array([0.1, 0.9]))]
    )

    result = service.predict_sms("Verify your account now http://bad.example")

    assert result["top_features"] == []
    assert result["highlights"] == []
    assert {item["code"] for item in result["indicators"]} == {
        "url_present", "credential_request"
    }


def test_prediction_still_works_when_explainer_fails():
    from app.services.ensemble import Member, SoftVotingEnsemble

    class Broken:
        name = "broken"

        def explain(self, *_args):
            raise RuntimeError("boom")

    service = MalwareMLService()
    service.columns["pe"] = ["GetProcAddress"]
    service.ensembles["pe"] = SoftVotingEnsemble(
        "pe", ("benign", "malware"), [Member("xgboost", "XGBoost", 1.0, lambda _x: np.array([0.05, 0.95]))],
        positive_threshold=0.70,
    )
    service.explainers["pe"] = Broken()

    result = service.predict_pe({"GetProcAddress": 1})

    assert result["label"] == "malware"
    assert result["top_features"] == []
    assert result["explained_by"] is None
