from app.services.text_preprocessing import (
    prepare_email_classical,
    prepare_email_light,
    prepare_sms_classical,
    prepare_sms_light,
)


def test_email_preparation_matches_assignment_notebook():
    subject = "<b>WINNER</b>"
    body = "Visit https://example.com/pay now — £100 on 25/11/2026"

    assert prepare_email_light(subject, body) == (
        "subject: WINNER | body: Visit https://example.com/pay now — £100 on 25/11/2026"
    )
    assert prepare_email_classical(subject, body) == (
        "subject winner body visit urltoken now moneytoken on numtoken numtoken numtoken"
    )

def test_sms_has_separate_distilbert_and_tfidf_preparation():
    text = "FREE Prize!\nVisit https://example.com NOW £10"

    assert prepare_sms_light(text) == "FREE Prize! Visit https://example.com NOW 10"
    assert prepare_sms_classical(text) == "free prize! visit url token now 10"
