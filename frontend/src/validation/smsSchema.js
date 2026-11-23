import { required, maxLength, isPhoneOrSenderId, notFuture } from './rules.js';

export const SMS_LIMITS = {
  max: 1000,
  warnAt: 500, // the SMS model reads ~128 tokens, roughly 500-600 characters
};

export const smsSchema = {
  message: [
    required('Paste the SMS text to scan.'),
    maxLength(SMS_LIMITS.max, `SMS text is too long (max ${SMS_LIMITS.max} characters).`),
  ],
  sender: [isPhoneOrSenderId('Enter a phone number like +84 90 123 4567, or a sender name.')],
  receivedDate: [notFuture()],
};
