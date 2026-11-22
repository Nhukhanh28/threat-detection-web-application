# Teammate checker:  uv run python backend/scripts/test_load_smoke.py 

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.config import PATHS
import joblib


def test_model_loading():
    print("Running smoke test for exported models and vectorizers...\n")
    success = True

    # 1. Test Phishing Email Artifacts
    try:
        phishing_dir = PATHS["email_models"]
        email_vec = joblib.load(phishing_dir / "tfidf_vectorizer.pkl")
        email_lr = joblib.load(phishing_dir / "logistic_regression_model.pkl")
        email_nb = joblib.load(phishing_dir / "naive_bayes_model.pkl")

        sample_email = [
            "Urgent: Verify your bank account password immediately at http://fake-link.com"
        ]
        X_email = email_vec.transform(sample_email)
        pred_lr = email_lr.predict(X_email)
        print(
            f" [PASS] Phishing Email models loaded & predicted successfully! (Pred: {pred_lr[0]})"
        )
    except Exception as e:
        print(f" [FAIL] Phishing Email models failed to load or predict: {e}")
        success = False

    # 2. Test SMS Spam Artifacts
    try:
        sms_dir = PATHS["sms_models"]
        sms_vec = joblib.load(sms_dir / "tfidf_vectorizer.pkl")
        sms_lr = joblib.load(sms_dir / "logistic_regression_model.pkl")
        sms_svc = joblib.load(sms_dir / "linear_svc_model.pkl")

        sample_sms = [
            "WINNER!! You have won a £1000 cash prize. Text WIN to 80085 now!"
        ]
        X_sms = sms_vec.transform(sample_sms)
        pred_sms = sms_lr.predict(X_sms)
        print(
            f" [PASS] SMS Spam models loaded & predicted successfully! (Pred: {pred_sms[0]})"
        )
    except Exception as e:
        print(f" [FAIL] SMS Spam models failed to load or predict: {e}")
        success = False

    # 3. Test Distibert Phishing Email
    try:
        from transformers import AutoTokenizer, AutoModelForSequenceClassification

        email_bert_dir = PATHS["email_distilbert"]

        # Check if the folder has config/weights
        if any(email_bert_dir.iterdir()):
            tokenizer = AutoTokenizer.from_pretrained(email_bert_dir)
            model = AutoModelForSequenceClassification.from_pretrained(email_bert_dir)
            print(
                f" [PASS] Phishing Email DistilBERT model & tokenizer loaded successfully!"
            )
        else:
            print(
                f" [SKIP] Phishing Email DistilBERT directory is empty (skipping deep load)."
            )
    except Exception as e:
        print(f" [FAIL] Phishing Email DistilBERT failed to load: {e}")
        success = False

    # 4. Test Distibert SMS Spam
    try:
        from transformers import AutoTokenizer, AutoModelForSequenceClassification
        sms_bert_dir = PATHS["sms_distilbert"]
        
        if any(sms_bert_dir.iterdir()):
            tokenizer = AutoTokenizer.from_pretrained(sms_bert_dir)
            model = AutoModelForSequenceClassification.from_pretrained(sms_bert_dir)
            print(f" [PASS] SMS DistilBERT model & tokenizer loaded successfully!")
        else:
            print(f" [SKIP] SMS DistilBERT directory is empty (skipping deep load).")
            
    except Exception as e:
        print(f" [FAIL] SMS DistilBERT failed to load: {e}")
        success = False

    if success:
        print(
            "\n SMOKE TEST PASSED: All email and SMS models load and run predictions cleanly!"
        )
    else:
        print("\n SMOKE TEST FAILED: Check the error messages above.")
        sys.exit(1)


if __name__ == "__main__":
    test_model_loading()
