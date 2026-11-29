import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
MODELS_DIR = BACKEND_DIR / "models"

# Folder names must match backend/models/ exactly (case matters on Linux hosts)
PATHS = {
    "email_distilbert": MODELS_DIR / "phishing_email_distilbert_model",
    "email_classical": MODELS_DIR / "Phishing_models",
    "sms_distilbert": MODELS_DIR / "sms_distilbert_model",
    "sms_classical": MODELS_DIR / "SMS_models",
    "android": MODELS_DIR / "android_malware_model",
    "pe": MODELS_DIR / "basic_malware_model",
}

# SQLite file for scan history
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'scans.db'}")

# Frontend origins allowed to call the API (add the Vercel domain after deploying)
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",")

# Below this ensemble confidence a scan is flagged for human review (from the Assignment 2 test notebook)
CONFIDENCE_THRESHOLD = 0.85
PE_MALWARE_THRESHOLD = 0.70

# Number of top contributing features returned with each prediction (explainability chart)
EXPLAIN_TOP_K = 10
SCAN_RETENTION_HOURS = 24

# Tokeniser limits for DistilBERT inference
MAX_TOKENS = {"email": 512, "sms": 128}

# Ensembles combine configured models by weighted soft voting. Weights are normalised
# over the members that actually load. Available keys per channel:
#   email:   distilbert, tfidf_lr, tfidf_nb
#   sms:     distilbert, tfidf_svm, tfidf_lr
#   android: xgboost, random_forest, logistic_regression
#   pe:      xgboost
ENSEMBLES = {
    "email": {"distilbert": 0.6, "tfidf_lr": 0.4},
    "sms": {"distilbert": 0.5, "tfidf_svm": 0.5},
    "android": {"xgboost": 0.5, "random_forest": 0.5},
    "pe": {"xgboost": 1.0},
}
