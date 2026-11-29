"""Map text-model features and deterministic risk rules to source-text spans."""
import re

from app.services.text_preprocessing import MONEY_RE, NUM_RE, URL_RE

HIGHLIGHT_PATTERNS = {
    "urltoken": URL_RE,
    "url_token": URL_RE,
    "moneytoken": MONEY_RE,
    "numtoken": NUM_RE,
}

INDICATOR_RULES = (
    ("url_present", "Contains a URL", "low", URL_RE),
    (
        "urgency_language",
        "Urgency language",
        "medium",
        re.compile(r"\b(?:urgent|immediately|act now|limited time|expires today)\b", re.I),
    ),
    (
        "credential_request",
        "Account or credential request",
        "high",
        re.compile(
            r"\b(?:verify|confirm|reset|update)\b.{0,40}\b"
            r"(?:account|password|login|credentials)\b"
            r"|\b(?:account|password|login|credentials)\b.{0,40}\b"
            r"(?:verify|confirm|reset|update)\b",
            re.I,
        ),
    ),
    (
        "financial_lure",
        "Prize or money offer",
        "medium",
        re.compile(r"\b(?:prize|winner|reward|cash|claim(?:\s+your)?)\b", re.I),
    ),
)


def _feature_pattern(feature: str):
    special = HIGHLIGHT_PATTERNS.get(feature.lower())
    if special is not None:
        return special
    return re.compile(rf"(?<!\w){re.escape(feature)}(?!\w)", re.I)


def annotate_text(fields: list[tuple[str, str]], top_features: list[dict]):
    """Return original-text highlight positions and rule matches for text fields."""
    highlights = []
    indicators = []

    for field, source in fields:
        for feature in top_features:
            for match in _feature_pattern(feature["feature"]).finditer(source):
                highlights.append({
                    "field": field,
                    "start": match.start(),
                    "end": match.end(),
                    "text": match.group(),
                    "feature": feature["feature"],
                    "direction": feature["direction"],
                    "contribution": feature["contribution"],
                })

        for code, label, severity, pattern in INDICATOR_RULES:
            for match in pattern.finditer(source):
                indicators.append({
                    "code": code,
                    "label": label,
                    "severity": severity,
                    "field": field,
                    "start": match.start(),
                    "end": match.end(),
                    "text": match.group(),
                })

    field_order = {field: index for index, (field, _) in enumerate(fields)}
    highlights.sort(key=lambda item: (field_order[item["field"]], item["start"], item["end"]))
    indicators.sort(
        key=lambda item: (
            field_order[item["field"]], item["start"], item["end"], item["code"]
        )
    )
    return highlights, indicators
