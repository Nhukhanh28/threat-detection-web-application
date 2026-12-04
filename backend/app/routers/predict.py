from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import run_prediction
from app.schemas import EmailInput, PredictionResponse, TextInput
from app.services.language_check import assess_language, has_latin_letters
from app.services.text_llm_service import text_ml_service

router = APIRouter(prefix="/api/predict", tags=["predict"])

# The email and SMS models were trained on English text only (see services/language_check.py)
NO_ENGLISH_MESSAGE = (
    "The models only understand English, and this text has no English letters. "
    "Submit the message in English."
)


def _require_latin_text(text: str, field: str) -> None:
    """Reject text written entirely in another alphabet (Chinese, Thai, Arabic, ...).

    The TF-IDF cleaning keeps only the letters a-z, so such text would reach the models empty.
    Returns HTTP 422 with the field name, so the form shows the message under that field.
    """
    if not has_latin_letters(text):
        raise HTTPException(status_code=422, detail=[{"loc": ["body", field], "msg": NO_ENGLISH_MESSAGE}])


def _with_language_check(predict_fn, text: str):
    """Wrap a prediction so its result says whether the text looks like English.

    Non-English text is still scanned, but the prediction is not reliable, so the
    recommendation becomes "human review" instead of an automatic block or allow.
    """
    def run(*args):
        result = predict_fn(*args)
        supported = assess_language(text) != "not_english"
        result["language_supported"] = supported
        if not supported:
            result["action_status"] = "FLAGGED_FOR_HUMAN_REVIEW"
        return result
    return run


# Plain def (not async): inference blocks, so FastAPI runs it in a thread pool
@router.post("/email", response_model=PredictionResponse)
def predict_email(body: EmailInput, db: Session = Depends(get_db)):
    _require_latin_text(f"{body.subject} {body.body}", "body")
    preview = f"{body.subject}: {body.body}"
    predict = _with_language_check(text_ml_service.predict_email, f"{body.subject}\n{body.body}")
    return run_prediction(db, "email", preview, predict, body.subject, body.body)


@router.post("/sms", response_model=PredictionResponse)
def predict_sms(body: TextInput, db: Session = Depends(get_db)):
    _require_latin_text(body.text, "text")
    predict = _with_language_check(text_ml_service.predict_sms, body.text)
    return run_prediction(db, "sms", body.text, predict, body.text)
