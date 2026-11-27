"""Text cleaning that mirrors the Assignment 2 preprocessing notebooks exactly,
so the models see the same kind of input at inference as they did in training."""
import html
import re
import unicodedata

# ---- Email (Kaggle_Phishing_Email_Processing notebook) ----
STYLE_RE = re.compile(r"<(script|style)\b.*?</\1>", re.I | re.S)
TAG_RE = re.compile(r"<[^>]+>")
URL_RE = re.compile(r"(?:https?://|www\.)\S+", re.I)
MONEY_RE = re.compile(
    r"(?:[£$€¥]\s*\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)*\s*(?:usd|gbp|eur|aud|cad)\b|[£$€¥])",
    re.I,
)
NUM_RE = re.compile(r"\b\d+(?:[.,]\d+)*\b")

ENCODING_FIXES = {
    "å£": "£", "Â£": "£", "â‚¬": "€", "ï¿½": " ", "\ufffd": " ",
    "â€™": "'", "â€œ": '"', "â€\x9d": '"', "â€“": "-", "â€”": "-",
}


def _fix_encoding(text: str) -> str:
    text = str(text or "")
    for bad, good in ENCODING_FIXES.items():
        text = text.replace(bad, good)
    return html.unescape(text)


def _field(val) -> str:
    s = "" if val is None else str(val).strip()
    return s or "unknown"


def _combine(subject, body) -> str:
    sub, bdy = _field(subject), _field(body)
    if sub == "unknown" and bdy == "unknown":
        return ""
    return f"subject: {sub} | body: {bdy}"[:50000]


def prepare_email_light(subject, body) -> str:
    """For DistilBERT: fix encoding, strip HTML, keep case, URLs and numbers."""
    text = _fix_encoding(_combine(subject, body))
    text = STYLE_RE.sub(" ", text)
    text = TAG_RE.sub(" ", text)
    return re.sub(r"\s+", " ", text).strip()


def prepare_email_classical(subject, body) -> str:
    """For TF-IDF models: lowercase, replace URLs/money/numbers with tokens, letters only."""
    text = _fix_encoding(_combine(subject, body))
    text = STYLE_RE.sub(" ", text)
    text = TAG_RE.sub(" ", text)
    text = text.lower()
    text = URL_RE.sub(" urltoken ", text)
    text = MONEY_RE.sub(" moneytoken ", text)
    text = NUM_RE.sub(" numtoken ", text)
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = re.sub(r"[^a-z\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


# ---- SMS (NhuKhanh_SMS_Spam_Preprocessing notebook) ----
def _repair_mojibake(text: str) -> str:
    """Apply the same latin1 -> utf-8 repair used in the SMS preprocessing notebook."""
    try:
        return text.encode("latin1", errors="ignore").decode("utf-8", errors="ignore")
    except Exception:
        return text


def prepare_sms_light(text) -> str:
    """Light cleaning used for the DistilBERT SMS model."""
    if not isinstance(text, str) or not text.strip():
        return ""
    text = _repair_mojibake(text)
    text = re.sub(r"<.*?>", "", text)
    text = re.sub(r"[\r\n\t]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def prepare_sms_classical(text) -> str:
    """Aggressive cleaning used by the TF-IDF SMS models."""
    if not isinstance(text, str) or not text.strip():
        return ""
    text = _repair_mojibake(text)
    text = text.lower()
    text = re.sub(r"http\S+|www\S+|https\S+", "url_token", text, flags=re.MULTILINE)
    text = re.sub(r"[^a-z0-9\s£€¥!]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def prepare_sms(text) -> str:
    """Backward-compatible alias for the light/DistilBERT SMS representation."""
    return prepare_sms_light(text)
