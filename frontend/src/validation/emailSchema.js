import { maxLength, notFuture, required } from './rules.js';

// Limits are exported so the UI (counter, warnings) uses the same numbers.
export const EMAIL_LIMITS = {
  subject: 1000,
  bodyMax: 50000,
  bodyWarnAt: 2500,
};

// field name -> ordered rules (first failure wins)
export const emailSchema = {
  subject: [maxLength(EMAIL_LIMITS.subject, `Subject is too long (max ${EMAIL_LIMITS.subject}).`)],
  body: [
    required('Paste the email body to scan.'),
    maxLength(EMAIL_LIMITS.bodyMax, `Email body is too long (max ${EMAIL_LIMITS.bodyMax} characters).`),
  ],
  receivedAt: [notFuture()],
};
