"""English-language check for email and SMS text.

The email and SMS models were trained on English datasets only (CEAS_08 and the UCI/Kaggle
SMS spam collections), and the TF-IDF cleaning step keeps only the letters a-z. Text in
another language reaches the models mostly empty or as unfamiliar words, so the prediction
cannot be trusted.

assess_language() is a lightweight heuristic (no extra libraries or downloads):
  1. links, email addresses and numbers are ignored;
  2. "too_short": fewer than 12 letters are left, not enough text to judge;
  3. "not_english": more than 30% of the letters are outside a-z
     (Chinese, Thai, Arabic, Cyrillic, heavily accented text such as Vietnamese);
  4. "not_english": the text uses at least two very common words of another language
     (Spanish, French, German, Portuguese, Italian, Dutch, Indonesian, Vietnamese) and more of
     them than common English words. Short English spam with no small words ("Claim reward
     voucher today") stays English, because it has no foreign words either.
Otherwise the text is treated as English. The frontend applies the same rules
(frontend/src/lib/languageCheck.js) to warn the user before scanning.
"""
import re

IGNORED_RE = re.compile(r"(?:https?://|www\.)\S+|\S+@\S+|\d+", re.I)
WORD_RE = re.compile(r"[^\W\d_]+")  # runs of letters in any alphabet

# Very common English words, plus SMS shorthand ("u", "ur", "txt")
ENGLISH_WORDS = frozenset(
    """a about after all also am an and any are as at be been but by can could did do does for
    from get got had has have he her here him his how i if in into is it its just me more my no
    not now of on one only or our out please so some than that the their them then there these
    they this to up us was we were what when where which who will with would you your
    u ur r im pls plz txt msg ok""".split()
)

# Very common words of other languages likely to be pasted in. Words that are also common in
# English (or are frequent English names) are left out so English text is not misjudged.
OTHER_LANGUAGE_WORDS = frozenset(
    """
    de la que el en y los se del las un por con una su para es al lo como pero sus ya este
    porque esta entre cuando muy sin sobre hasta hay donde desde todo nos usted cuenta haga clic aquí
    le les des du une et est qui pour pas sur au avec ce dans il elle vous nous votre vos ne
    sa ses ou cette ici cliquez compte été
    der das und ist nicht ein eine zu den von mit sich auf für im dem ich sie es wir ihr ihre
    hier bitte konto wurde sind oder auch
    os um uma da dos das em na não você está são seu sua mais
    il gli di della che è sono questo questa tuo tua
    het een ik je dat niet op voor zijn uw
    yang dan di ke dari ini itu untuk dengan tidak akan anda kami adalah atau ada
    của bạn đã bị và là không các những được tôi với một này sẽ để vui lòng
    cua ban da bi va la khong cac nhung duoc toi voi mot nay se vui long xin
    """.split()
) - ENGLISH_WORDS

MIN_LETTERS = 12
MAX_NON_LATIN_SHARE = 0.3
MIN_OTHER_LANGUAGE_WORDS = 2


def has_latin_letters(text: str) -> bool:
    """True when the text has at least one letter a-z (links, emails and numbers removed)."""
    return bool(re.search(r"[a-z]", IGNORED_RE.sub(" ", text or ""), re.I))


def assess_language(text: str) -> str:
    """Return "english", "not_english" or "too_short" for one piece of text."""
    cleaned = IGNORED_RE.sub(" ", text or "")
    letters = [ch for ch in cleaned if ch.isalpha()]
    if len(letters) < MIN_LETTERS:
        return "too_short"

    latin = sum(1 for ch in letters if "a" <= ch.lower() <= "z")
    # Count the non-Latin letters directly: 1 - 14/20 gives 0.30000000000000004, which would
    # wrongly put exactly 30% over the limit
    if (len(letters) - latin) / len(letters) > MAX_NON_LATIN_SHARE:
        return "not_english"

    words = WORD_RE.findall(cleaned.lower())
    english = sum(1 for word in words if word in ENGLISH_WORDS)
    other = sum(1 for word in words if word in OTHER_LANGUAGE_WORDS)
    if other >= MIN_OTHER_LANGUAGE_WORDS and other > english:
        return "not_english"
    return "english"
