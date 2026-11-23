def prediction_result():
    return {
        "channel": "sms",
        "label": "spam",
        "confidence": 0.94,
        "threat_score": 0.94,
        "trust_score": 6,
        "action_status": "AUTOMATED_BLOCK",
        "models_agree": True,
        "models": [
            {
                "key": "test_model",
                "name": "Test model",
                "weight": 1.0,
                "label": "spam",
                "threat_score": 0.94,
            }
        ],
        "class_probabilities": {"ham": 0.06, "spam": 0.94},
    }


def test_sms_prediction_is_returned_and_saved_to_history(client, monkeypatch):
    from app.services.text_llm_service import text_ml_service

    monkeypatch.setattr(
        text_ml_service, "predict_sms", lambda _text: prediction_result()
    )

    response = client.post("/api/predict/sms", json={"text": "Claim your prize"})

    assert response.status_code == 200
    result = response.json()
    assert result["label"] == "spam"
    assert result["id"] > 0

    history = client.get("/api/history", params={"channel": "sms"})

    assert history.status_code == 200
    assert len(history.json()) == 1
    assert history.json()[0]["id"] == result["id"]
    assert history.json()[0]["input_preview"] == "Claim your prize"


def test_sms_prediction_rejects_blank_text(client):
    response = client.post("/api/predict/sms", json={"text": "   "})

    assert response.status_code == 422
