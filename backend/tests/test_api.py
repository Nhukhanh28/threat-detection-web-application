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


def test_pe_executable_upload_is_extracted_scored_and_saved(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    features = {"GetProcAddress": 1.0, "CreateFileW": 0.0}
    result = prediction_result()
    result.update(channel="pe", label="malware", class_probabilities={"benign": 0.06, "malware": 0.94})

    def extract(content):
        assert content == b"MZtest executable"
        return features

    def predict(submitted):
        assert submitted == features
        return result

    monkeypatch.setattr(malware_ml_service, "extract_pe_features", extract)
    monkeypatch.setattr(malware_ml_service, "predict_pe", predict)

    response = client.post(
        "/api/predict/pe/file",
        files={"file": ("sample.exe", b"MZtest executable", "application/octet-stream")},
        data={"sender": "sender@example.com", "receivedAt": "2026-10-06T10:24"},
    )

    assert response.status_code == 200
    assert response.json()["channel"] == "pe"
    assert response.json()["label"] == "malware"
    history = client.get("/api/history", params={"channel": "pe"})
    assert history.status_code == 200
    assert history.json()[0]["input_preview"] == (
        "File: sample.exe | Sender: sender@example.com | Received: 2026-10-06T10:24"
    )


def test_pe_executable_upload_rejects_non_exe_extension(client):
    response = client.post(
        "/api/predict/pe/file",
        files={"file": ("document.pdf", b"MZtest", "application/octet-stream")},
    )

    assert response.status_code == 422


def test_pe_executable_upload_enforces_size_limit(client, monkeypatch):
    from app.routers import malware

    monkeypatch.setattr(malware, "MAX_PE_FILE_BYTES", 4)
    response = client.post(
        "/api/predict/pe/file",
        files={"file": ("large.exe", b"MZ123", "application/octet-stream")},
    )

    assert response.status_code == 413


def test_pe_executable_upload_rejects_invalid_pe(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(malware_ml_service, "columns", {"pe": ["GetProcAddress"]})
    response = client.post(
        "/api/predict/pe/file",
        files={"file": ("invalid.exe", b"not a PE file", "application/octet-stream")},
    )

    assert response.status_code == 422
