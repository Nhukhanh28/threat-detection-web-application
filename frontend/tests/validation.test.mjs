// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  required, isEmail, isPhoneOrSenderId, notFuture,
  fileExtension, notEmptyFile, maxFileSize, todayForDateInput,
} from '../src/validation/rules.js';
import { emailSchema } from '../src/validation/emailSchema.js';
import { smsSchema } from '../src/validation/smsSchema.js';
import { fileSchema, MAX_FILE_BYTES } from '../src/validation/fileSchema.js';

const firstError = async (rules, value, all = {}) => {
  for (const r of rules) {
    const m = await r(value, all);
    if (m) return m;
  }
  return null;
};

test('required: empty and whitespace-only fail', () => {
  assert.ok(required('x')(''));
  assert.ok(required('x')('   \n '));
  assert.equal(required('x')('a'), null);
  assert.ok(required('x')(null));
});

test('email body: required and backend max boundary', async () => {
  const body = emailSchema.body;
  assert.ok(await firstError(body, ''));
  assert.ok(await firstError(body, '   '));
  assert.equal(await firstError(body, 'Email content'), null);
  assert.equal(await firstError(body, 'a'.repeat(50000)), null);
  assert.ok(await firstError(body, 'a'.repeat(50001)));
});

test('sms message: required and 10000 cap', async () => {
  assert.ok(await firstError(smsSchema.message, '   '));
  assert.equal(await firstError(smsSchema.message, 'a'.repeat(10000)), null);
  assert.ok(await firstError(smsSchema.message, 'a'.repeat(10001)));
});

test('isEmail', () => {
  const f = isEmail();
  assert.equal(f(''), null);
  assert.ok(f('abc@'));
  assert.ok(f('abc'));
  assert.ok(f('a b@c.com'));
  assert.equal(f('security@bank.com'), null);
});

test('isPhoneOrSenderId', () => {
  const f = isPhoneOrSenderId();
  assert.equal(f(''), null);
  assert.equal(f('+84 90 123 4567'), null);
  assert.equal(f('0901234567'), null);
  assert.equal(f('Vietcombank'), null);
  assert.equal(f('8088'), null);
  assert.ok(f('+84 90'));
  assert.ok(f('abc!!'));
  assert.ok(f('ThisIsWayTooLongForSenderId'));
});

test('notFuture', () => {
  const f = notFuture();
  assert.equal(f(''), null);
  assert.equal(f('2020-01-01T10:00'), null);
  assert.ok(f('2999-01-01T10:00'));
  assert.equal(f(todayForDateInput()), null);
  assert.equal(f('2020-01-01'), null);
  assert.ok(f('2999-01-01'));
  assert.ok(f('2025-02-31'));
  assert.ok(f('garbage'));
});

test('email and SMS received dates allow past dates and reject future dates', async () => {
  for (const schema of [emailSchema, smsSchema]) {
    assert.equal(await firstError(schema.receivedAt, '2020-01-01'), null);
    assert.ok(await firstError(schema.receivedAt, '2999-01-01'));
  }
});

test('file basic rules', () => {
  const exts = fileExtension(['.exe']);
  assert.ok(exts(new File(['x'], 'malware.csv')));
  assert.equal(exts(new File(['x'], 'APP.EXE')), null);
  assert.ok(notEmptyFile()(new File([], 'a.exe')));
  assert.ok(maxFileSize(10)(new File(['x'.repeat(11)], 'a.exe')));
  assert.equal(maxFileSize(10)(new File(['x'.repeat(10)], 'a.exe')), null);
});

test('malware file schema validates supported formats and optional context', async () => {
  assert.match(await firstError(fileSchema.file, null), /Choose a file/);
  assert.match(await firstError(fileSchema.file, new File(['x'], 'notes.pdf')), /\.pdf files cannot be scanned.*\.exe.*CSV or JSON/);
  assert.match(await firstError(fileSchema.file, new File([], 'empty.exe')), /empty/);
  assert.equal(await firstError(fileSchema.file, new File(['MZ'], 'sample.exe')), null);
  // CSV and JSON files are also read: a header plus one row of values, and {"features": {...}}
  assert.equal(await firstError(fileSchema.file, new File(['send_sms\n1\n'], 'features.csv')), null);
  assert.match(await firstError(fileSchema.file, new File(['x'], 'features.csv')), /no values/);
  assert.equal(await firstError(fileSchema.file, new File(['{"features": {"send_sms": 1}}'], 'features.json')), null);
  assert.match(await firstError(fileSchema.file, new File(['{}'], 'features.json')), /must look like/);
  assert.equal(MAX_FILE_BYTES, 25 * 1024 * 1024);
  assert.equal(await firstError(fileSchema.sender, 'sender@example.com'), null);
  assert.ok(await firstError(fileSchema.sender, 'x'.repeat(255)));
  assert.ok(await firstError(fileSchema.receivedAt, '2999-01-01'));
});
