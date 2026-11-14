"""Central place for every file path used by the project.

Why: the notebooks were written in Google Colab with Drive paths. Locally, every
notebook must import paths from here so it works on any computer.
Usage in a notebook:   from src.config import PATHS, ROOT
"""
from pathlib import Path

# Project root = the folder that contains README.md (one level above src/)
ROOT = Path(__file__).resolve().parents[1]

DATA = ROOT / "Data"
PROCESSED = DATA / "processed"
MODELS = ROOT / "Models"
FIGURES = ROOT / "Visualizations"

PATHS = {
    # --- processed datasets (final data used by the models) ---
    "email_train": PROCESSED / "Phishing_Email_Dataset" / "email_train_shared.csv",
    "email_test": PROCESSED / "Phishing_Email_Dataset" / "email_test_shared.csv",
    "sms_train": PROCESSED / "SMS_Spam_Collection" / "train.csv",
    "sms_test": PROCESSED / "SMS_Spam_Collection" / "test.csv",
    "android_train": PROCESSED / "malware" / "android" / "train.csv",
    "android_test": PROCESSED / "malware" / "android" / "test.csv",
    "pe_train": PROCESSED / "malware" / "basic" / "pe_train.csv",
    "pe_test": PROCESSED / "malware" / "basic   " / "pe_test.csv",
    
    # --- model folders ---
    "email_distilbert": MODELS / "phishing_email_distilbert_model",
    "sms_distilbert": MODELS / "sms_distilbert_model",
    "email_models": MODELS / "Phishing_models",
    "sms_models": MODELS / "SMS_models",
    "android_models": MODELS / "android_malware_model",
    "pe_models": MODELS / "basic_malware_model",
}

# Make sure output folders exist so saving never fails for a silly reason
for _p in (FIGURES, MODELS):
    _p.mkdir(parents=True, exist_ok=True)
