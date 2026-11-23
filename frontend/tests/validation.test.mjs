// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  required, minLength, maxLength, isEmail, isPhoneOrSenderId, notFuture,
  fileExtension, notEmptyFile, maxFileSize,
} from '../src/validation/rules.js';
import { emailSchema } from '../src/validation/emailSchema.js';
import { smsSchema } from '../src/validation/smsSchema.js';
import { fileSchema, featureFileContent, buildSampleCsv } from '../src/validation/fileSchema.js';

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

test('email body: min/max boundaries', async () => {
  const body = emailSchema.body;
  assert.ok(await firstError(body, ''));
  assert.ok(await firstError(body, 'a'.repeat(9)));            // one under the minimum
  assert.equal(await firstError(body, 'a'.repeat(10)), null);   // at minimum
  assert.equal(await firstError(body, 'a'.repeat(5000)), null); // exactly at limit
  assert.ok(await firstError(body, 'a'.repeat(5001)));          // one over
});

test('sms message: required and 1000 cap', async () => {
  assert.ok(await firstError(smsSchema.message, '   '));
  assert.equal(await firstError(smsSchema.message, 'a'.repeat(1000)), null);
  assert.ok(await firstError(smsSchema.message, 'a'.repeat(1001)));
});

test('isEmail', () => {
  const f = isEmail();
  assert.equal(f(''), null); // optional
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
  const exts = fileExtension(['.csv', '.json']);
  assert.ok(exts(new File(['x'], 'malware.exe')));
  assert.equal(exts(new File(['x'], 'DATA.CSV')), null);
  assert.ok(notEmptyFile()(new File([], 'a.csv')));
  assert.ok(maxFileSize(10)(new File(['x'.repeat(11)], 'a.csv')));
  assert.equal(maxFileSize(10)(new File(['x'.repeat(10)], 'a.csv')), null);
});

test('file schema: no file / wrong ext / empty / right type', async () => {
  const v = { fileType: 'android' };
  assert.match(await firstError(fileSchema.file, null, v), /Choose a file/);
  assert.match(await firstError(fileSchema.file, new File(['x'], 'a.exe'), v), /\.csv or \.json/);
  assert.match(await firstError(fileSchema.file, new File([], 'a.csv'), v), /empty/);
});

test('feature file content: CSV', async () => {
  const android = (name, text) => featureFileContent(new File([text], name), { fileType: 'android' });
  const pe = (name, text) => featureFileContent(new File([text], name), { fileType: 'pe' });

  const sample = buildSampleCsv('android');
  assert.equal(await android('a.csv', sample), null);
  assert.match(await pe('a.csv', sample), /Expected 1000 feature columns/); // same file, wrong type

  assert.match(await android('a.csv', '1,2,3\n'), /Expected 455/);
  const row = (n, bad) => Array.from({ length: n }, (_, i) => (i === 0 && bad !== undefined ? bad : 1)).join(',');
  assert.match(await android('a.csv', row(455, -1) + '\n'), /non-negative/);
  assert.match(await android('a.csv', row(455, 'abc') + '\n' + row(455, 'x') + '\n'), /non-negative/);
  const header = Array.from({ length: 455 }, (_, i) => `f${i}`).join(',');
  assert.match(await android('a.csv', header + '\n'), /no data rows/);
  assert.equal(await android('a.csv', row(455) + '\r\n' + row(455) + '\r\n'), null); // headerless, CRLF
});

test('feature file content: JSON', async () => {
  const android = (text) => featureFileContent(new File([text], 'a.json'), { fileType: 'android' });
  const obj = Object.fromEntries(Array.from({ length: 455 }, (_, i) => [`f${i}`, i]));
  assert.equal(await android(JSON.stringify(obj)), null);
  assert.equal(await android(JSON.stringify([obj, obj])), null);
  assert.equal(await android(JSON.stringify(Object.values(obj))), null);
  assert.match(await android('{bad json'), /Invalid JSON/);
  assert.match(await android(JSON.stringify({ a: 1 })), /expected 455/);
  assert.match(await android(JSON.stringify({ ...obj, f0: -5 })), /non-negative/);
  assert.match(await android(JSON.stringify({ ...obj, f0: '5' })), /non-negative/);
});

test('large CSV: partial last line of the sampled chunk is ignored', async () => {
  const row = Array.from({ length: 455 }, () => 1).join(',');
  const big = Array.from({ length: 400 }, () => row).join('\n') + '\n'; // > 64 KB
  assert.ok(big.length > 64 * 1024);
  assert.equal(await featureFileContent(new File([big], 'big.csv'), { fileType: 'android' }), null);
});

test('missing file type does not crash the content check', async () => {
  assert.equal(await featureFileContent(new File(['1'], 'a.csv'), { fileType: '' }), null);
});
