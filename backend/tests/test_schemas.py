import pytest
from pydantic import ValidationError

from app.schemas import EmailInput, FeatureInput, TextInput


def test_text_input_trims_surrounding_whitespace():
    assert TextInput(text="  hello  ").text == "hello"


def test_text_input_rejects_blank_text():
    with pytest.raises(ValidationError):
        TextInput(text="  ")


def test_email_input_accepts_optional_subject_with_body():
    email = EmailInput(subject="  Account update  ", body="  Email details  ")

    assert email.subject == "Account update"
    assert email.body == "Email details"


def test_email_input_rejects_subject_without_body():
    with pytest.raises(ValidationError):
        EmailInput(subject="Account update")


def test_email_input_rejects_empty_email():
    with pytest.raises(ValidationError):
        EmailInput(subject=" ", body="")


def test_feature_input_rejects_negative_counts():
    with pytest.raises(ValidationError):
        FeatureInput(features={"open": -1})


def test_text_input_rejects_unknown_fields():
    with pytest.raises(ValidationError):
        TextInput(text="hello", unknown_field="unexpected")
