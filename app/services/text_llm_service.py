import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
from pathlib import Path
from src.config import PATHS


class DistilBERTTextMLService:
    def __init__(self):
        self.email_tokenizer = None
        self.email_model = None
        self.sms_tokenizer = None
        self.sms_model = None
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    def load_models(self):
        """Loads DistilBERT email and SMS models and tokenizers into memory once at startup."""
        print(f"Loading DistilBERT models into memory on device: {self.device}...")

        # 1. Load Phishing Email DistilBERT
        email_dir = PATHS["email_distilbert"]
        if email_dir.exists() and any(email_dir.iterdir()):
            self.email_tokenizer = AutoTokenizer.from_pretrained(email_dir)
            self.email_model = AutoModelForSequenceClassification.from_pretrained(
                email_dir
            )
            self.email_model.to(self.device)
            self.email_model.eval()
            print("Email DistilBERT loaded successfully!")
        else:
            print("Email DistilBERT directory not found or empty.")

        # 2. Load SMS Spam DistilBERT
        sms_dir = PATHS["sms_distilbert"]
        if sms_dir.exists() and any(sms_dir.iterdir()):
            self.sms_tokenizer = AutoTokenizer.from_pretrained(sms_dir)
            self.sms_model = AutoModelForSequenceClassification.from_pretrained(sms_dir)
            self.sms_model.to(self.device)
            self.sms_model.eval()
            print("SMS DistilBERT loaded successfully!")
        else:
            print("SMS DistilBERT directory not found or empty.")

    def _predict(self, text: str, tokenizer, model, channel_name: str):
        if not tokenizer or not model:
            raise RuntimeError("Model or tokenizer is not loaded.")
        
        # Ensure labels match how your classes were encoded (e.g., ham/spam or safe/phishing)
        classes = ["ham", "spam"]  
        
        inputs = tokenizer(
            text, 
            padding=True, 
            truncation=True, 
            max_length=512, 
            return_tensors="pt"
        ).to(self.device)

        with torch.no_grad():
            outputs = model(**inputs)
            logits = outputs.logits
            probs = torch.softmax(logits, dim=-1)[0].tolist()
            best = torch.argmax(logits, dim=-1).item()

        return {
            "channel": channel_name,
            "label": classes[best],
            "confidence": round(float(probs[best]), 4),
            "class_probabilities": {c: round(float(p), 4) for c, p in zip(classes, probs)}
        }

    def predict_email(self, text: str):
        return self._predict(text, self.email_tokenizer, self.email_model, channel_name="email")

    def predict_sms(self, text: str):
        return self._predict(text, self.sms_tokenizer, self.sms_model, channel_name="sms")



# Singleton instance across the FastAPI app
text_ml_service = DistilBERTTextMLService()
