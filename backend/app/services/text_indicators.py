import re


_RULES = (
    {
        "kind": "link",
        "title": "A web link is included",
        "pattern": re.compile(r"(?:https?://|www\.)[^\s<>\"']+", re.IGNORECASE),
        "explanation": (
            "A link in an unexpected message can lead to a fake sign-in page. "
            "This check identifies the link but does not verify where it leads."
        ),
        "recommendation": "If you need to check your account, open the official app or type its address yourself.",
    },
    {
        "kind": "urgency",
        "title": "The message creates urgency",
        "pattern": re.compile(
            r"\b(?:urgent(?:ly)?|immediately|asap|act now|"
            r"within\s+(?:(?:the\s+)?next\s+)?\d+\s+(?:minutes?|hours?|days?)|"
            r"in\s+(?:(?:the\s+)?next\s+)?\d+\s+(?:minutes?|hours?|days?)|"
            r"within\s+the\s+next\s+(?:few|several)\s+(?:minutes?|hours?|days?)|"
            r"(?:expires?|deadline)\s+(?:today|soon))\b",
            re.IGNORECASE,
        ),
        "explanation": "A short deadline can pressure you to act before checking whether the request is genuine.",
        "recommendation": "Pause and verify the request through a separate, trusted channel.",
    },
    {
        "kind": "account_threat",
        "title": "The message threatens account access",
        "pattern": re.compile(
            r"\b(?:account|mailbox|access|service)\b[^.!?\n]{0,60}\b"
            r"(?:suspend(?:ed|ing)?|suspension|deactivat(?:e|ed|ion)|clos(?:e|ed|ure)|lock(?:ed|out))\b"
            r"|\b(?:suspend(?:ed|ing)?|suspension|deactivat(?:e|ed|ion)|clos(?:e|ed|ure)|lock(?:ed|out))\b"
            r"[^.!?\n]{0,60}\b(?:account|mailbox|access|service)\b",
            re.IGNORECASE,
        ),
        "explanation": "Threatening to suspend or lock an account can pressure you to follow the message's instructions.",
        "recommendation": "Check your account using its official app or website, not a link in the message.",
    },
    {
        "kind": "credential_request",
        "title": "The message asks you to verify an account or sign-in detail",
        "pattern": re.compile(
            r"\b(?:verify|confirm|validate|update|reset|provide|enter|share)\b"
            r"[^.!?\n]{0,50}?\b(?:password|credentials?|login|sign[ -]?in|identity|account details|account)\b"
            r"|\b(?:password|credentials?|login|sign[ -]?in)\b"
            r"[^.!?\n]{0,40}?\b(?:verify|confirm|update|provide|enter|share)\b",
            re.IGNORECASE,
        ),
        "explanation": "Requests to verify account or sign-in details should be treated carefully.",
        "recommendation": "Do not enter passwords or personal details from a message link; use the official app or website.",
    },
    {
        "kind": "payment_request",
        "title": "The message uses money or payment language",
        "pattern": re.compile(
            r"\b(?:payment|pay|transfer|wire transfer|fee|invoice|gift card|bank details)\b",
            re.IGNORECASE,
        ),
        "explanation": "Payment-related wording may be routine, but unexpected requests for money should be verified.",
        "recommendation": "Verify payment requests with the person or organization using contact details you already trust.",
    },
)


def _find_indicator(rule: dict, subject: str, body: str, message: str) -> dict | None:
    sources = (("subject", subject), ("body", body), ("message", message))
    for location, text in sources:
        if not text:
            continue
        match = rule["pattern"].search(text)
        if not match:
            continue
        evidence = match.group(0).rstrip(".,!?;:)]}")
        if not evidence:
            continue
        return {
            "kind": rule["kind"],
            "title": rule["title"],
            "explanation": rule["explanation"],
            "evidence": evidence,
            "location": location,
            "recommendation": rule["recommendation"],
        }
    return None


def analyze_text_indicators(
    *, subject: str = "", body: str = "", message: str = ""
) -> list[dict]:
    """Return transparent, pattern-based clues without claiming a link is malicious."""
    indicators = []
    for rule in _RULES:
        indicator = _find_indicator(rule, subject, body, message)
        if indicator:
            indicators.append(indicator)
    return indicators
