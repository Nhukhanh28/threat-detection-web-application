import { hasEnglishLetters, required, maxLength, notFuture } from './rules.js';
import { NO_ENGLISH_LETTERS } from '../lib/languageCheck.js';

export const SMS_LIMITS = {
  max: 10000,
  warnAt: 500, // the SMS model reads ~128 tokens, roughly 500-600 characters
};

export const smsSchema = {
  message: [
    required('Paste the SMS text to scan.'),
    maxLength(SMS_LIMITS.max, `SMS text is too long (max ${SMS_LIMITS.max} characters).`),
    hasEnglishLetters(NO_ENGLISH_LETTERS), // the backend returns the same message (routers/predict.py)
  ],
  receivedAt: [notFuture()],
};
