from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.routers.common import run_prediction
from app.schemas import EmailInput, PredictionResponse, TextInput
from app.services.text_llm_service import text_ml_service

router = APIRouter(prefix="/api/predict", tags=["predict"])


# Plain def (not async): inference blocks, so FastAPI runs it in a thread pool
@router.post("/email", response_model=PredictionResponse)
def predict_email(body: EmailInput, db: Session = Depends(get_db)):
    preview = f"{body.subject}: {body.body}"
    return run_prediction(db, "email", preview, text_ml_service.predict_email, body.subject, body.body)


@router.post("/sms", response_model=PredictionResponse)
def predict_sms(body: TextInput, db: Session = Depends(get_db)):
    return run_prediction(db, "sms", body.text, text_ml_service.predict_sms, body.text)
