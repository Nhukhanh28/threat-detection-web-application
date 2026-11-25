import pytest

COLUMNS = {
    "android": ["access_personal_info", "create_process"],
    "pe": ["GetProcAddress", "CreateFileW"],
}


def result_for(channel, label, threat):
    return {
        "channel": channel,
        "label": label,
        "confidence": max(threat, 1 - threat),
        "threat_score": threat,
        "risk_score": round(threat * 100),
        "trust_score": round(max(threat, 1 - threat) * 100),
        "agreement": 1.0,
        "action_status": "AUTOMATED_BLOCK" if label == "malware" else "AUTOMATED_PASS",
        "models_agree": True,
        "models": [],
        "class_probabilities": {"benign": round(1 - threat, 4), "malware": threat},
        "top_features": [
            {
                "feature": "GetProcAddress",
                "display_name": "GetProcAddress",
                "value": 1.0,
                "contribution": 0.8,
                "direction": "threat",
            }
        ],
        "explained_by": "XGBoost",
    }


@pytest.fixture
def mocked_models(monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(malware_ml_service, "columns", COLUMNS)
    monkeypatch.setattr(
        malware_ml_service, "extract_pe_features", lambda content: {"GetProcAddress": 1.0, "CreateFileW": 0.0}
    )
    monkeypatch.setattr(malware_ml_service, "predict_pe", lambda f: result_for("pe", "malware", 0.94))
    monkeypatch.setattr(
        malware_ml_service,
        "predict_android",
        lambda f: result_for("android", "malware" if f["create_process"] > 0 else "benign",
                             0.9 if f["create_process"] > 0 else 0.1),
    )


def test_batch_scans_every_file_and_csv_row_and_saves_history(client, mocked_models):
    response = client.post(
        "/api/predict/malware/batch",
        files=[
            ("files", ("app.exe", b"MZ fake", "application/octet-stream")),
            ("files", ("phones.csv", "access_personal_info,create_process\n1,0\n3,2\n", "text/csv")),
        ],
        data={"sender": "it@example.com"},
    )

    assert response.status_code == 200
    body = response.json()
    assert (body["total"], body["succeeded"], body["failed"]) == (3, 3, 0)
    assert body["label_counts"] == {"malware": 2, "benign": 1}
    assert [(i["filename"], i["row"]) for i in body["items"]] == [
        ("app.exe", None), ("phones.csv", 1), ("phones.csv", 2)
    ]
    first = body["items"][0]["result"]
    assert first["channel"] == "pe" and first["id"] > 0
    assert first["top_features"][0]["feature"] == "GetProcAddress"

    history = client.get("/api/history").json()
    assert len(history) == 3
    previews = {h["input_preview"] for h in history}
    assert "File: phones.csv (row 2) | Sender: it@example.com" in previews


def test_one_bad_file_or_row_does_not_stop_the_batch(client, mocked_models):
    response = client.post(
        "/api/predict/malware/batch",
        files=[
            ("files", ("song.mp3", b"ID3", "audio/mpeg")),
            ("files", ("phones.csv", "access_personal_info,create_process\n1,0\nabc,1\n", "text/csv")),
        ],
    )

    body = response.json()
    assert response.status_code == 200
    assert (body["total"], body["succeeded"], body["failed"]) == (3, 1, 2)
    errors = {(i["filename"], i["row"]): i["error"] for i in body["items"] if not i["ok"]}
    assert errors[("song.mp3", None)] == "Upload a Windows .exe or a CSV/JSON feature file."
    assert errors[("phones.csv", 2)] == "CSV feature 'access_personal_info' must be numeric."
    assert len(client.get("/api/history").json()) == 1


def test_batch_accepts_a_json_list(client, mocked_models):
    response = client.post(
        "/api/predict/malware/batch",
        files=[(
            "files",
            ("items.json", '[{"features": {"GetProcAddress": 1}}, {"features": {"create_process": 1}}]',
             "application/json"),
        )],
    )

    body = response.json()
    assert body["succeeded"] == 2
    assert [i["result"]["channel"] for i in body["items"]] == ["pe", "android"]


def test_batch_rejects_too_many_files(client, mocked_models, monkeypatch):
    from app.routers import malware

    monkeypatch.setattr(malware, "MAX_BATCH_FILES", 2)
    response = client.post(
        "/api/predict/malware/batch",
        files=[("files", (f"f{i}.exe", b"MZ", "application/octet-stream")) for i in range(3)],
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "Upload at most 2 files per batch."


def test_batch_limits_rows_per_csv(client, mocked_models, monkeypatch):
    from app.routers import malware

    monkeypatch.setattr(malware, "MAX_BATCH_ROWS", 2)
    response = client.post(
        "/api/predict/malware/batch",
        files=[("files", ("big.csv", "create_process\n1\n2\n3\n", "text/csv"))],
    )

    item = response.json()["items"][0]
    assert item["ok"] is False
    assert item["error"] == "CSV batch files are limited to 2 feature rows."


def test_batch_reports_unloaded_models_per_item(client, monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(malware_ml_service, "columns", {})
    response = client.post(
        "/api/predict/malware/batch",
        files=[("files", ("x.csv", "create_process\n1\n", "text/csv"))],
    )

    assert response.status_code == 200
    assert response.json()["items"][0]["error"] == "No malware feature models are loaded."


def test_batch_rejects_future_received_date(client, mocked_models):
    response = client.post(
        "/api/predict/malware/batch",
        files=[("files", ("app.exe", b"MZ", "application/octet-stream"))],
        data={"receivedAt": "2999-01-01T00:00"},
    )

    assert response.status_code == 422


def test_single_file_upload_returns_scores_and_top_features(client, mocked_models):
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("app.exe", b"MZ fake", "application/octet-stream")},
    )

    body = response.json()
    assert response.status_code == 200
    assert body["risk_score"] == 94
    assert body["trust_score"] == 94
    assert body["top_features"][0]["direction"] == "threat"
    assert body["explained_by"] == "XGBoost"


def test_single_csv_upload_still_requires_exactly_one_row(client, mocked_models):
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("two.csv", "create_process\n1\n0\n", "text/csv")},
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "CSV uploads must contain exactly one feature row."
