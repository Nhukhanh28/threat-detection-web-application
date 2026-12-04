// Browser-side checks of uploaded feature files (src/validation/fileContent.js).
// They must catch the same layout mistakes the backend rejects, with a message that says what to fix.
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCsvText, checkFeatureFileContent, checkJsonText, parseCsv } from '../src/validation/fileContent.js';
import { unsupportedTypeMessage } from '../src/validation/fileSchema.js';

test('parseCsv handles quotes, doubled quotes and Windows line endings', () => {
  assert.deepEqual(parseCsv('a,"b,c",d\r\n1,"say ""hi""",3\r\n'), [['a', 'b,c', 'd'], ['1', 'say "hi"', '3']]);
});

test('a header and exactly one row of values passes', () => {
  assert.equal(checkCsvText('send_sms,get_device_id\n3,1\n\n'), null);
});

test('two rows of values are rejected with the count', () => {
  const message = checkCsvText('send_sms,get_device_id\n3,1\n0,2\n');
  assert.match(message, /has 2 rows of values/);
  assert.match(message, /exactly one row of values/);
});

test('CSV layout mistakes each get their own message', () => {
  assert.match(checkCsvText(''), /This CSV is empty/);
  assert.match(checkCsvText('send_sms,\n1,2\n'), /needs a feature name/);
  assert.match(checkCsvText('send_sms,send_sms\n1,2\n'), /"send_sms" appears twice/);
  assert.match(checkCsvText('send_sms,get_device_id\n'), /no values/);
  assert.match(checkCsvText('send_sms,get_device_id\n1\n'), /has 1 values but the header has 2 names/);
});

test('JSON files need {"features": {...}} with numbers of 0 or more', () => {
  assert.equal(checkJsonText('{"features": {"send_sms": 3}}'), null);
  assert.match(checkJsonText('{"features": {"send_sms": 3}'), /cannot be read/);
  assert.match(checkJsonText('{"send_sms": 3}'), /must look like/);
  assert.match(checkJsonText('{"features": {}}'), /is empty/);
  assert.match(checkJsonText('{"features": {"send_sms": -1}}'), /"send_sms" must be a number of 0 or more/);
  assert.match(checkJsonText('{"features": {"send_sms": "3"}}'), /"send_sms" must be a number/);
});

test('an .exe must start with the Windows program header', async () => {
  assert.equal(await checkFeatureFileContent(new File(['MZ rest of program'], 'tool.exe')), null);
  assert.match(await checkFeatureFileContent(new File(['hello'], 'tool.exe')), /not a Windows program file/);
});

test('files that are not UTF-8 text are reported', async () => {
  const latin1 = new File([new Uint8Array([0x61, 0x2c, 0x62, 0x0a, 0xff, 0x2c, 0x31])], 'features.csv');
  assert.match(await checkFeatureFileContent(latin1), /not saved as UTF-8/);
});

test('unsupported types say what was chosen and what to upload instead', () => {
  assert.match(unsupportedTypeMessage('report.pdf'), /^\.pdf files cannot be scanned/);
  assert.match(unsupportedTypeMessage('app.apk'), /Extract the app's features/);
  assert.match(unsupportedTypeMessage('README'), /^Files without an extension/);
});
