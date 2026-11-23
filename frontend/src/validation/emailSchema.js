import { required, minLength, maxLength, isEmail, notFuture } from './rules.js';

// Limits are exported so the UI (counter, warnings) uses the same numbers.
export const EMAIL_LIMITS = {
  subject: 200,
  bodyMin: 10,
  bodyMax: 5000,
  bodyWarnAt: 2500, // ~512 tokens: text past this is likely truncated by the model
};

// field name -> ordered rules (first failure wins)
export const emailSchema = {
  subject: [maxLength(EMAIL_LIMITS.subject, `Subject is too long (max ${EMAIL_LIMITS.subject}).`)],
  body: [
    required('Paste the email body to scan.'),
    minLength(EMAIL_LIMITS.bodyMin, `The email body is too short to analyse (min ${EMAIL_LIMITS.bodyMin} characters).`),
    maxLength(EMAIL_LIMITS.bodyMax, `Email body is too long (max ${EMAIL_LIMITS.bodyMax} characters).`),
  ],
  sender: [isEmail('Enter a valid email address.')],
  receivedDate: [notFuture()],
};
