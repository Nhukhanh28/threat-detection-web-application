// English-only models: the browser check must judge text like the backend does
// (src/lib/languageCheck.js and backend/app/services/language_check.py use the same rules).
import assert from 'node:assert/strict';
import test from 'node:test';
import { assessLanguage, hasLatinLetters } from '../src/lib/languageCheck.js';
import { decisionSummary } from '../src/dashboard/metrics.js';
import { emailSchema } from '../src/validation/emailSchema.js';

const ENGLISH = [
  "Your account will be suspended in 24 hours. Click here to verify your details and avoid losing access.",
  "WINNER!! As a valued network customer you have been selected to receivea £900 prize reward! To claim call 09061701461. Claim code KL341. Valid 12 hours only.",
  "Free entry in 2 a wkly comp to win FA Cup final tkts 21st May 2005. Text FA to 87121 to receive entry question(std txt rate)T&C's apply 08452810075over18's",
  "Txt WIN 2 87121 4 ur chance 2 win cash prize",
  "Invoice INV-2024 for ACME Corp: total due USD amount attached",
  "URGENT! Your Mobile No. was awarded £2000 Bonus Caller Prize on 5/9/03 This is our final try to contact U! Call from Landline 09064019788 BOX42WR29C, 150PPM",
  "Ok lar... Joking wif u oni...",
  "Nah I don't think he goes to usf, he lives around here though",
  "Dear Customer, Your parcel delivery failed. Reschedule delivery: https://example.com/parcel",
  "Meeting moved to 3pm. Agenda: budget review, Q3 targets, hiring plan, marketing spend.",
  "Congratulations! Claim reward voucher today; limited offer expires tonight. Visit link immediately.",
  "Hi Dan, the van will be at the depot at 9. Le Mans trip is on, see you there!",
  "Your package is waiting. Pay a small delivery fee now: https://example.com/parcel",
  "Thanks for the notes from the meeting, see you at lunch with Maria and Jose tomorrow."
];

const NOT_ENGLISH = [
  "Su cuenta ha sido suspendida. Haga clic aquí para verificar sus datos y evitar perder el acceso.",
  "Tài khoản của bạn đã bị khóa. Vui lòng đăng nhập để xác minh thông tin.",
  "Tai khoan cua ban da bi khoa, vui long dang nhap de xac minh thong tin ngay",
  "Votre compte a été suspendu. Cliquez ici pour vérifier vos informations immédiatement.",
  "您的账户已被暂停，请点击链接验证您的信息。",
  "Ihr Konto wurde gesperrt. Klicken Sie hier, um Ihre Daten zu bestätigen und Zugang zu behalten.",
  "บัญชีของคุณถูกระงับ กรุณาคลิกลิงก์เพื่อยืนยันข้อมูล",
  "Ваш аккаунт заблокирован. Нажмите на ссылку, чтобы подтвердить данные.",
  "Akun anda telah diblokir. Silakan klik tautan ini untuk verifikasi data anda dengan segera.",
  "Sua conta foi suspensa. Clique aqui para confirmar seus dados e não perder o acesso.",
  "Il tuo account è stato sospeso. Clicca qui per verificare i tuoi dati."
];

test('English emails and SMS, including short spam, are treated as English', () => {
  for (const text of ENGLISH) assert.notEqual(assessLanguage(text), 'not_english', text);
});

test('Spanish, Vietnamese, French, Chinese, German, Thai, Russian, Indonesian, Portuguese and Italian are flagged', () => {
  for (const text of NOT_ENGLISH) assert.equal(assessLanguage(text), 'not_english', text);
});

test('very short text is not judged, and text with no English letters is blocked', async () => {
  assert.equal(assessLanguage('Hi there'), 'too_short');
  assert.equal(hasLatinLetters('您的账户已被暂停 123 https://example.com'), false);
  const [required, , englishLetters] = emailSchema.body;
  assert.equal(required('Call me'), null);
  assert.match(englishLetters('您的账户已被暂停，请点击链接验证您的信息。'), /only understand English/);
  assert.equal(englishLetters('Su cuenta ha sido suspendida'), null); // allowed, but warned about
});

test('a scan held because of the language says so, not that trust was too low', () => {
  const summary = decisionSummary({
    label: 'phishing', action_status: 'FLAGGED_FOR_HUMAN_REVIEW', trust_score: 96, language_supported: false,
  }, 0.85);
  assert.equal(summary.title, 'Human review needed');
  assert.match(summary.text, /Probably phishing, but the result is not reliable/);
  assert.match(summary.text, /does not look like English/);
  assert.doesNotMatch(summary.text, /trust/);
});


test('exactly 30% non-Latin letters is still English; 35% is not', () => {
  assert.equal(assessLanguage('a'.repeat(14) + 'ж'.repeat(6)), 'english');
  assert.equal(assessLanguage('a'.repeat(13) + 'ж'.repeat(7)), 'not_english');
});