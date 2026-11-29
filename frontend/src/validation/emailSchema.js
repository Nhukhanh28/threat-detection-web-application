import { required, maxLength, isEmail, notFuture } from './rules.js';
import { splitEmailContent } from '../lib/emailContent.js';

// Limits are exported so the UI (counter, warnings) uses the same numbers.
// 5,000 matches the Figma counter; the email model only reads about the first
// 2,500 characters (512 tokens), so longer emails get a warning from that point.
export const EMAIL_LIMITS = {
  contentMax: 5000,
  contentWarnAt: 2500,
  sender: 254,
};

// "Subject:" with nothing after it would reach the backend as an empty email.
const hasMessageText = (v) => {
  const { subject, body } = splitEmailContent(v);
  return subject || body ? null : 'Add the email text after the subject line.';
};

// field name -> ordered rules (first failure wins)
export const emailSchema = {
  content: [
    required('Paste the email content to scan.'),
    hasMessageText,
    maxLength(EMAIL_LIMITS.contentMax, `Email content is too long (max ${EMAIL_LIMITS.contentMax} characters).`),
  ],
  sender: [
    required("Enter the sender's email address."),
    isEmail('Enter a valid email address, e.g. sender@domain.com.'),
    maxLength(EMAIL_LIMITS.sender),
  ],
  receivedAt: [notFuture()],
};
