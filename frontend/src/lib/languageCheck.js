// English-language check for the Email and SMS forms.
//
// The email and SMS models were trained on English text only. This is the same heuristic as the
// backend (backend/app/services/language_check.py), so the form can warn before scanning:
//   - links, email addresses and numbers are ignored
//   - "too_short": fewer than 12 letters, not enough text to judge
//   - "not_english": more than 30% of the letters are outside a-z (Chinese, Thai, Cyrillic,
//     heavily accented text), or the text uses at least two very common words of another
//     language and more of them than common English words
// Keep both word lists in step with the backend file.

const IGNORED_RE = /(?:https?:\/\/|www\.)\S+|\S+@\S+|\d+/gi;
const WORD_RE = /\p{L}+/gu;

const ENGLISH_WORDS = new Set(`a about after all also am an and any are as at be been but by can could did do does for
  from get got had has have he her here him his how i if in into is it its just me more my no
  not now of on one only or our out please so some than that the their them then there these
  they this to up us was we were what when where which who will with would you your
  u ur r im pls plz txt msg ok`.split(/\s+/));

const OTHER_LANGUAGE_WORDS = new Set(`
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
`.split(/\s+/).filter((word) => word && !ENGLISH_WORDS.has(word)));

const MIN_LETTERS = 12;
const MAX_NON_LATIN_SHARE = 0.3;
const MIN_OTHER_LANGUAGE_WORDS = 2;

export const NOT_ENGLISH_WARNING = 'This does not look like English. The models were trained on English '
  + 'messages only, so the result will not be reliable and will be sent for human review.';
export const NO_ENGLISH_LETTERS = 'The models only understand English, and this text has no English '
  + 'letters. Submit the message in English.';

// True when the text has at least one letter a-z (links, emails and numbers removed)
export function hasLatinLetters(text) {
  return /[a-z]/i.test(String(text ?? '').replace(IGNORED_RE, ' '));
}

// Returns "english", "not_english" or "too_short"
export function assessLanguage(text) {
  const cleaned = String(text ?? '').replace(IGNORED_RE, ' ');
  const letters = cleaned.match(/\p{L}/gu) ?? [];
  if (letters.length < MIN_LETTERS) return 'too_short';

  const latin = letters.filter((ch) => /[a-z]/i.test(ch)).length;
  // Count the non-Latin letters directly: 1 - 14/20 is 0.30000000000000004, which would
  // wrongly put exactly 30% over the limit
  if ((letters.length - latin) / letters.length > MAX_NON_LATIN_SHARE) return 'not_english';

  const words = cleaned.toLowerCase().match(WORD_RE) ?? [];
  const english = words.filter((word) => ENGLISH_WORDS.has(word)).length;
  const other = words.filter((word) => OTHER_LANGUAGE_WORDS.has(word)).length;
  return other >= MIN_OTHER_LANGUAGE_WORDS && other > english ? 'not_english' : 'english';
}
