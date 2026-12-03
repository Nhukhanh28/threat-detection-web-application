"""An empty email subject reaches the model as the word "unknown" (as in the training data);
the report must label that signal in plain words."""
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from app.services.ensemble import Member, SoftVotingEnsemble
from app.services.explain import LinearTextExplainer
from app.services.text_llm_service import TextMLService

TEXTS = ["subject unknown body verify account", "subject unknown body claim prize now",
         "subject lunch body see you tomorrow", "subject notes body thanks for the meeting"]


def make_service():
    vectorizer = TfidfVectorizer().fit(TEXTS)
    model = LogisticRegression().fit(vectorizer.transform(TEXTS), [1, 1, 0, 0])
    service = TextMLService()
    service.ensembles["email"] = SoftVotingEnsemble(
        "email", ("legitimate", "phishing"), [Member("lr", "LR", 1.0, lambda _p: np.array([0.2, 0.8]))]
    )
    service.explainers["email"] = LinearTextExplainer(vectorizer, model, "TF-IDF + Logistic Regression")
    return service


def test_empty_subject_signal_is_labelled_in_plain_words():
    result = make_service().predict_email("", "Verify your account now")

    unknown = [item for item in result["top_features"] if item["feature"] == "unknown"]
    assert unknown and unknown[0]["display_name"] == "(no subject)"


def test_a_real_subject_keeps_its_own_words():
    result = make_service().predict_email("Unknown sender", "Verify your account now")

    unknown = [item for item in result["top_features"] if item["feature"] == "unknown"]
    assert all(item["display_name"] == "unknown" for item in unknown)


def test_unknown_written_in_the_body_is_not_relabelled():
    result = make_service().predict_email("", "Unknown sender: verify your account now")

    unknown = [item for item in result["top_features"] if item["feature"] == "unknown"]
    assert all(item["display_name"] == "unknown" for item in unknown)


def test_highlights_and_indicators_still_returned_with_an_empty_subject():
    result = make_service().predict_email("", "Verify your account now http://bad.example")

    assert any(item["field"] == "body" for item in result["highlights"])
    assert any(item["code"] == "url_present" for item in result["indicators"])
