from app.services.text_indicators import analyze_text_indicators


def test_email_indicators_explain_matching_evidence_and_safe_actions():
    indicators = analyze_text_indicators(
        subject="ACTION REQUIRED: Your mailbox will be suspended in 2 hours",
        body=(
            "Verify your credentials at https://login.example.com/auth "
            "within the next 2 hours or pay a fee."
        ),
    )

    by_kind = {item["kind"]: item for item in indicators}
    assert set(by_kind) == {
        "link",
        "urgency",
        "account_threat",
        "credential_request",
        "payment_request",
    }
    assert by_kind["account_threat"]["location"] == "subject"
    assert by_kind["account_threat"]["evidence"] == "mailbox will be suspended"
    assert by_kind["link"]["evidence"] == "https://login.example.com/auth"
    assert "does not verify" in by_kind["link"]["explanation"]
    assert by_kind["credential_request"]["location"] == "body"
    assert by_kind["credential_request"]["evidence"] == "Verify your credentials"
    assert by_kind["payment_request"]["recommendation"]


def test_sms_urgency_is_reported_as_message_evidence():
    indicators = analyze_text_indicators(message="Act now or your offer expires today.")

    assert indicators == [
        {
            "kind": "urgency",
            "title": "The message creates urgency",
            "explanation": "A short deadline can pressure you to act before checking whether the request is genuine.",
            "evidence": "Act now",
            "location": "message",
            "recommendation": "Pause and verify the request through a separate, trusted channel.",
        }
    ]


def test_common_business_terms_alone_do_not_create_indicators():
    assert analyze_text_indicators(
        subject="Monthly account statement",
        body="Your account activity summary is available.",
    ) == []
