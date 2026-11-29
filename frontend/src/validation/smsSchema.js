import { required, maxLength, isPhoneOrSenderId, notFuture } from './rules.js';

export const SMS_LIMITS = {
  max: 5000, // matches the Figma counter
  warnAt: 500, // the SMS model reads ~128 tokens, roughly 500-600 characters
};

export const smsSchema = {
  message: [
    required('Paste the SMS text to scan.'),
    maxLength(SMS_LIMITS.max, `SMS text is too long (max ${SMS_LIMITS.max} characters).`),
  ],
  sender: [
    required("Enter the sender's phone number or name."),
    isPhoneOrSenderId(),
  ],
  receivedAt: [notFuture()],
};
