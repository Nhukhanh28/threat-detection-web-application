from uuid import UUID

import pytest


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


@pytest.mark.parametrize(
    ("text", "label", "probabilities"),
    [
        ("WIN a FREE £1000 cash prize! Text WIN to 87121 now", "spam", [0.06, 0.94]),
        ("Hi, are we still meeting for lunch tomorrow?", "ham", [0.93, 0.07]),
    ],
)
def test_known_sms_samples_are_returned_and_saved(
    client,
    monkeypatch,
    text,
    label,
    probabilities,
):
    from app.services.text_llm_service import text_ml_service

    result = prediction_result()
    result.update(
        label=label,
        confidence=max(probabilities),
        threat_score=probabilities[1],
        trust_score=round((1 - probabilities[1]) * 100),
        action_status="AUTOMATED_BLOCK" if label == "spam" else "AUTOMATED_PASS",
        class_probabilities={"ham": probabilities[0], "spam": probabilities[1]},
        highlights=[{
            "field": "text",
            "start": 0,
            "end": 3,
            "text": text[:3],
            "feature": "win",
            "direction": "threat",
            "contribution": 0.5,
        }],
        indicators=[{
            "field": "text",
            "start": 0,
            "end": 3,
            "text": text[:3],
            "code": "urgency_language",
            "label": "Urgency language",
            "severity": "medium",
        }],
    )
    monkeypatch.setattr(text_ml_service, "predict_sms", lambda _text: result)

    response = client.post("/api/predict/sms", json={"text": text})

    assert response.status_code == 200
    returned = response.json()
    assert returned["label"] == label
    assert returned["confidence"] == max(probabilities)
    assert returned["class_probabilities"] == {
        "ham": probabilities[0],
        "spam": probabilities[1],
    }
    assert returned["highlights"][0]["text"] == text[:3]
    assert returned["indicators"][0]["code"] == "urgency_language"
    assert sum(returned["class_probabilities"].values()) == pytest.approx(1)
    UUID(returned["id"])

    history = client.get("/api/history", params={"channel": "sms"})

    assert history.status_code == 200
    items = history.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == returned["id"]
    assert "input_preview" not in items[0]

    reopened = client.get(f"/api/history/{returned['id']}")

    assert reopened.status_code == 200
    saved = reopened.json()
    assert saved["id"] == returned["id"]
    assert saved["label"] == returned["label"]
    assert saved["confidence"] == returned["confidence"]
    assert saved["class_probabilities"] == returned["class_probabilities"]
    assert saved["highlights"] == []
    assert saved["indicators"] == []


def test_history_result_returns_404_for_unknown_scan(client):
    response = client.get("/api/history/999999")

    assert response.status_code == 404


def test_email_prediction_returns_label_confidence_and_probabilities(client, monkeypatch):
    from app.services.text_llm_service import text_ml_service

    result = prediction_result()
    result.update(
        channel="email",
        label="phishing",
        class_probabilities={"legitimate": 0.12, "phishing": 0.88},
        confidence=0.88,
        threat_score=0.88,
    )
    monkeypatch.setattr(
        text_ml_service,
        "predict_email",
        lambda _subject, _body: result,
    )

    response = client.post(
        "/api/predict/email",
        json={
            "subject": "Urgent account verification",
            "body": "Click the link now",
            "sender": "security@example.com",
            "receivedAt": "2026-10-06T10:24",
        },
    )

    assert response.status_code == 200
    returned = response.json()
    UUID(returned["id"])
    assert returned["label"] == "phishing"
    assert returned["confidence"] == 0.88
    assert returned["class_probabilities"] == {
        "legitimate": 0.12,
        "phishing": 0.88,
    }
    assert sum(returned["class_probabilities"].values()) == pytest.approx(1)


def test_scan_ids_are_opaque_and_history_delete_uses_uuid(client, monkeypatch):
    from app.services.text_llm_service import text_ml_service

    monkeypatch.setattr(text_ml_service, "predict_sms", lambda _text: prediction_result())
    response = client.post("/api/predict/sms", json={"text": "Test message"})
    scan_id = response.json()["id"]
    UUID(scan_id)

    deleted = client.delete(f"/api/history/{scan_id}")
    assert deleted.status_code == 200
    assert deleted.json() == {"deleted": scan_id}
    assert client.delete("/api/history/1").status_code == 404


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
    assert "input_preview" not in history.json()["items"][0]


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
    assert "input_preview" not in history.json()["items"][0]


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
