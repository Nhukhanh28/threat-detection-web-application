import { hasLatinLetters } from '../lib/languageCheck.js';

// Reusable validation rules.
//
// A rule is a function: (value, allValues) => string | null | Promise<string | null>
//   - returns an error message when invalid, or null when valid
//   - "optional" rules (isEmail, notFuture, ...) pass on empty values, so pair
//     them with `required` when the field must be filled in.

const isBlank = (v) => v == null || (typeof v === 'string' && v.trim() === '');

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------- text rules ----------

export const required =
  (message = 'This field is required.') =>
  (v) =>
    isBlank(v) ? message : null;

export const minLength = (min, message) => (v) =>
  isBlank(v) || v.trim().length >= min
    ? null
    : (message ?? `Enter at least ${min} characters.`);

// Uses the raw length (not trimmed) so it matches the live character counter.
export const maxLength = (max, message) => (v) =>
  (v ?? '').length <= max ? null : (message ?? `Too long (max ${max} characters).`);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail =
  (message = 'Enter a valid email address.') =>
  (v) => {
    if (isBlank(v)) return null;
    const s = v.trim();
    return s.length <= 254 && EMAIL_RE.test(s) ? null : message;
  };

const PHONE_RE = /^\+?[\d\s().-]+$/;
const SENDER_ID_RE = /^(?=.*[A-Za-z])[A-Za-z0-9 ._-]{3,11}$/; // alphanumeric sender ID, max 11 chars
const SHORT_CODE_RE = /^\d{3,6}$/;
export const isPhoneOrSenderId =
  (message = 'Enter a phone number like +84 90 123 4567, or a sender name.') =>
  (v) => {
    if (isBlank(v)) return null;
    const s = v.trim();
    if (SHORT_CODE_RE.test(s) || SENDER_ID_RE.test(s)) return null;
    if (PHONE_RE.test(s)) {
      const digits = s.replace(/\D/g, '').length;
      if (digits >= 7 && digits <= 15) return null;
    }
    return message;
  };

// ---------- date rules ----------

export function todayForDateInput() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export const notFuture =
  (message = "Date can't be in the future.") =>
  (v) => {
    if (isBlank(v)) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const [year, month, day] = v.split('-').map(Number);
      const date = new Date(0);
      date.setFullYear(year, month - 1, day);
      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return 'Enter a valid date.';
      }
      return v <= todayForDateInput() ? null : message;
    }
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return 'Enter a valid date.';
    return d.getTime() > Date.now() ? message : null;
  };

// Text written entirely in another alphabet: the English-only models would receive it empty.
// (Latin-script text in another language is allowed but warned about; see lib/languageCheck.js.)
export const hasEnglishLetters = (message) => (v) =>
  isBlank(v) || hasLatinLetters(v) ? null : message;

// ---------- file rules ----------

export const fileExtension = (exts, message) => (file) => {
  if (!file) return null;
  const name = file.name.toLowerCase();
  return exts.some((e) => name.endsWith(e))
    ? null
    : (message ?? `Only ${exts.join(', ')} files are allowed.`);
};

export const notEmptyFile =
  (message = 'The file is empty.') =>
  (file) =>
    !file || file.size > 0 ? null : message;

export const maxFileSize = (maxBytes, message) => (file) =>
  !file || file.size <= maxBytes
    ? null
    : (message ?? `File is too large (max ${formatBytes(maxBytes)}).`);
