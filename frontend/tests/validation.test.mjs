// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  required, isEmail, isPhoneOrSenderId, notFuture,
  fileExtension, notEmptyFile, maxFileSize,
} from '../src/validation/rules.js';
import { emailSchema } from '../src/validation/emailSchema.js';
import { smsSchema } from '../src/validation/smsSchema.js';
import { fileSchema, MAX_FILE_BYTES } from '../src/validation/fileSchema.js';
import { splitEmailContent, joinEmailContent } from '../src/lib/emailContent.js';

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

test('email content: required, needs text after "Subject:", 5000 cap', async () => {
  const content = emailSchema.content;
  assert.match(await firstError(content, '   '), /Paste the email/);
  assert.match(await firstError(content, 'Subject:'), /after the subject line/);
  assert.equal(await firstError(content, 'Subject: Hello'), null);
  assert.equal(await firstError(content, 'a'.repeat(5000)), null);
  assert.ok(await firstError(content, 'a'.repeat(5001)));
});

test('email sender: required and must be an email address', async () => {
  assert.match(await firstError(emailSchema.sender, ''), /Enter the sender/);
  assert.ok(await firstError(emailSchema.sender, 'not-an-email'));
  assert.equal(await firstError(emailSchema.sender, 'security@bank.com'), null);
  assert.ok(await firstError(emailSchema.receivedAt, '2999-01-01T10:00'));
});

test('sms message: required and 5000 cap', async () => {
  assert.ok(await firstError(smsSchema.message, '   '));
  assert.equal(await firstError(smsSchema.message, 'a'.repeat(5000)), null);
  assert.ok(await firstError(smsSchema.message, 'a'.repeat(5001)));
});

test('sms sender: required phone number or sender name; date not in the future', async () => {
  assert.match(await firstError(smsSchema.sender, ' '), /phone number or name/);
  assert.equal(await firstError(smsSchema.sender, '+84 90 123 4567'), null);
  assert.equal(await firstError(smsSchema.sender, 'Vietcombank'), null);
  assert.ok(await firstError(smsSchema.sender, 'abc!!'));
  assert.equal(await firstError(smsSchema.receivedAt, ''), null);
  assert.ok(await firstError(smsSchema.receivedAt, '2999-01-01T10:00'));
});

test('email content is split into subject and body, and joined back', () => {
  assert.deepEqual(splitEmailContent('Subject: Verify now\n\nClick the link'), {
    subject: 'Verify now',
    body: 'Click the link',
  });
  assert.deepEqual(splitEmailContent('  subject:Hi\nBody'), { subject: 'Hi', body: 'Body' });
  assert.deepEqual(splitEmailContent('No subject line here'), { subject: '', body: 'No subject line here' });
  assert.deepEqual(splitEmailContent(''), { subject: '', body: '' });
  assert.equal(joinEmailContent('Verify now', 'Click the link'), 'Subject: Verify now\n\nClick the link');
  assert.equal(joinEmailContent('', 'Only body'), 'Only body');
  const round = splitEmailContent(joinEmailContent('A', 'B'));
  assert.deepEqual(round, { subject: 'A', body: 'B' });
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
  assert.ok(f('garbage'));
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
  assert.match(await firstError(fileSchema.file, new File(['x'], 'notes.pdf')), /Windows executable.*CSV\/JSON/);
  assert.match(await firstError(fileSchema.file, new File([], 'empty.exe')), /empty/);
  assert.equal(await firstError(fileSchema.file, new File(['MZ'], 'sample.exe')), null);
  assert.equal(await firstError(fileSchema.file, new File(['x'], 'features.csv')), null);
  assert.equal(await firstError(fileSchema.file, new File(['{}'], 'features.json')), null);
  assert.equal(MAX_FILE_BYTES, 25 * 1024 * 1024);
  assert.equal(await firstError(fileSchema.sender, 'sender@example.com'), null);
  assert.ok(await firstError(fileSchema.sender, 'x'.repeat(255)));
  assert.ok(await firstError(fileSchema.receivedAt, '2999-01-01T10:00'));
});
