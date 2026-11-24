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
        "/api/predict/malware/file",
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
        "/api/predict/malware/file",
        files={"file": ("document.pdf", b"MZtest", "application/octet-stream")},
    )

    assert response.status_code == 422


def test_pe_executable_upload_enforces_size_limit(client, monkeypatch):
    from app.routers import malware

    monkeypatch.setattr(malware, "MAX_MALWARE_FILE_BYTES", 4)
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("large.exe", b"MZ123", "application/octet-stream")},
    )

    assert response.status_code == 413


def test_android_csv_upload_maps_model_features_and_saves_history(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    features = {"access_personal_info": 2.0, "create_process": 0.0}
    result = prediction_result()
    result.update(channel="android", label="benign", class_probabilities={"benign": 0.9, "malware": 0.1})

    monkeypatch.setattr(
        malware_ml_service,
        "columns",
        {
            "android": ["access_personal_info", "create_process"],
            "pe": ["GetProcAddress", "CreateFileW"],
        },
    )

    def predict(submitted):
        assert submitted == features
        return result

    monkeypatch.setattr(malware_ml_service, "predict_android", predict)
    response = client.post(
        "/api/predict/malware/file",
        files={
            "file": (
                "sample.csv",
                "access_personal_info,category,label,create_process\n2,tools,benign,0\n",
                "text/csv",
            )
        },
    )

    assert response.status_code == 200
    assert response.json()["channel"] == "android"
    history = client.get("/api/history", params={"channel": "android"})
    assert history.json()[0]["input_preview"] == "File: sample.csv"


def test_pe_json_feature_upload_uses_pe_model(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    features = {"GetProcAddress": 1.0}
    result = prediction_result()
    result.update(channel="pe", label="benign", class_probabilities={"benign": 0.9, "malware": 0.1})

    monkeypatch.setattr(
        malware_ml_service,
        "columns",
        {"android": ["access_personal_info"], "pe": ["GetProcAddress"]},
    )

    def predict(submitted):
        assert submitted == features
        return result

    monkeypatch.setattr(malware_ml_service, "predict_pe", predict)

    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("sample.json", '{"features": {"GetProcAddress": 1}}', "application/json")},
    )

    assert response.status_code == 200
    assert response.json()["channel"] == "pe"


def test_feature_csv_upload_rejects_multiple_rows(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(
        malware_ml_service,
        "columns",
        {"android": ["access_personal_info"], "pe": ["GetProcAddress"]},
    )
    response = client.post(
        "/api/predict/malware/file",
        files={
            "file": (
                "batch.csv",
                "access_personal_info\n1\n0\n",
                "text/csv",
            )
        },
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "CSV uploads must contain exactly one feature row."


def test_android_upload_rejects_raw_apk(client):
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("sample.apk", b"APK bytes", "application/octet-stream")},
    )

    assert response.status_code == 422


def test_pe_executable_upload_rejects_invalid_pe(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(malware_ml_service, "columns", {"pe": ["GetProcAddress"]})
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("invalid.exe", b"not a PE file", "application/octet-stream")},
    )

    assert response.status_code == 422


def test_feature_json_upload_rejects_ambiguous_feature_names(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(
        malware_ml_service,
        "columns",
        {"android": ["socket", "access_personal_info"], "pe": ["socket", "GetProcAddress"]},
    )
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("sample.json", '{"features": {"socket": 1}}', "application/json")},
    )

    assert response.status_code == 422
    assert "Could not identify one model" in response.json()["detail"]


def test_openapi_exposes_one_malware_upload_route(client):
    document = client.get("/openapi.json").json()
    malware_routes = [
        path
        for path, operations in document["paths"].items()
        for operation in operations.values()
        if "malware" in operation.get("tags", [])
    ]

    assert malware_routes == ["/api/predict/malware/file"]
