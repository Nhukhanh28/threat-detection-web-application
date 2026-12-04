"""English-only models: non-English text is sent for human review, and text with no
English letters at all is rejected with a clear message (services/language_check.py)."""
import numpy as np
import pytest

from app.services.language_check import assess_language, has_latin_letters

ENGLISH = [
    "Your account will be suspended in 24 hours. Click here to verify your details and avoid losing access.",
    "Txt WIN 2 87121 4 ur chance 2 win cash prize",
    "Congratulations! Claim reward voucher today; limited offer expires tonight. Visit link immediately.",
    "Meeting moved to 3pm. Agenda: budget review, Q3 targets, hiring plan, marketing spend.",
    "Thanks for the notes from the meeting, see you at lunch with Maria and Jose tomorrow.",
]
NOT_ENGLISH = [
    "Su cuenta ha sido suspendida. Haga clic aquí para verificar sus datos y evitar perder el acceso.",
    "Tài khoản của bạn đã bị khóa. Vui lòng đăng nhập để xác minh thông tin.",
    "Tai khoan cua ban da bi khoa, vui long dang nhap de xac minh thong tin ngay",
    "Votre compte a été suspendu. Cliquez ici pour vérifier vos informations immédiatement.",
    "您的账户已被暂停，请点击链接验证您的信息。",
    "Ihr Konto wurde gesperrt. Klicken Sie hier, um Ihre Daten zu bestätigen.",
]


@pytest.mark.parametrize("text", ENGLISH)
def test_english_text_is_recognised(text):
    assert assess_language(text) == "english"


@pytest.mark.parametrize("text", NOT_ENGLISH)
def test_other_languages_are_recognised(text):
    assert assess_language(text) == "not_english"


def test_short_text_and_letters_check():
    assert assess_language("Hi there") == "too_short"
    assert not has_latin_letters("您的账户已被暂停 123 https://example.com")
    assert has_latin_letters("Call 0901 now")


@pytest.fixture
def sms_model(monkeypatch):
    from app.services.ensemble import Member, SoftVotingEnsemble
    from app.services.text_llm_service import text_ml_service

    ensemble = SoftVotingEnsemble("sms", ("ham", "spam"), [Member("m", "Model", 1.0, lambda _p: np.array([0.02, 0.98]))])
    monkeypatch.setitem(text_ml_service.ensembles, "sms", ensemble)
    monkeypatch.setattr(text_ml_service, "explainers", {})


def test_english_sms_keeps_its_automatic_recommendation(client, sms_model):
    response = client.post("/api/predict/sms", json={"text": ENGLISH[0]})

    assert response.status_code == 200
    assert response.json()["language_supported"] is True
    assert response.json()["action_status"] == "AUTOMATED_BLOCK"


def test_non_english_sms_is_sent_for_human_review(client, sms_model):
    response = client.post("/api/predict/sms", json={"text": NOT_ENGLISH[0]})

    assert response.status_code == 200
    assert response.json()["language_supported"] is False
    assert response.json()["action_status"] == "FLAGGED_FOR_HUMAN_REVIEW"
    saved = client.get(f"/api/history/{response.json()['id']}").json()
    assert saved["action_status"] == "FLAGGED_FOR_HUMAN_REVIEW"


def test_text_without_english_letters_is_rejected(client, sms_model):
    response = client.post("/api/predict/sms", json={"text": NOT_ENGLISH[4]})

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "text"]
    assert "only understand English" in response.json()["detail"][0]["msg"]
