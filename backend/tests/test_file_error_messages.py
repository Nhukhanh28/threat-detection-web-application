"""Rejected feature files return one readable sentence, not Pydantic's technical error text.

The frontend shows this message in the scanning popup and under the file field, so it has
to tell the user what to fix in the file.
"""
import pytest


@pytest.fixture
def feature_models(monkeypatch):
    from app.services.malware_service import malware_ml_service

    monkeypatch.setattr(
        malware_ml_service,
        "columns",
        {"android": ["access_personal_info", "send_sms"], "pe": ["GetProcAddress"]},
    )


def upload_json(client, body: str):
    return client.post(
        "/api/predict/malware/file",
        files={"file": ("features.json", body, "application/json")},
    )


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        ('{"send_sms": 1}', 'JSON feature files must look like {"features": {"feature_name": 1, ...}}.'),
        ('{"features": {}}', "The file contains no feature values."),
        ('{"features": {"send_sms": "many"}}', "Feature 'send_sms' must be a number."),
        ('{"features": {"send_sms": -2}}', "Feature values must be numbers of 0 or more. Check: send_sms."),
    ],
)
def test_json_feature_errors_are_readable(client, feature_models, body, expected):
    response = upload_json(client, body)

    assert response.status_code == 422
    assert response.json()["detail"] == expected


def test_negative_csv_value_is_explained(client, feature_models):
    response = client.post(
        "/api/predict/malware/file",
        files={"file": ("features.csv", "access_personal_info,send_sms\n1,-3\n", "text/csv")},
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "Feature values must be numbers of 0 or more. Check: send_sms."
