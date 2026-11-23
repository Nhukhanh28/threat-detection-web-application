import test from 'node:test';
import assert from 'node:assert/strict';
import { submitScan } from '../src/api/scanApi.js';

test('file scan submits the executable as multipart data to the PE file endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 200, json: async () => ({ channel: 'pe' }) };
  };

  try {
    const result = await submitScan('file', {
      file: new File(['MZ'], 'sample.exe'),
      sender: 'sender@example.com',
      receivedAt: '2026-10-06T10:24',
    });

    assert.equal(result.channel, 'pe');
    assert.equal(requestUrl, '/api/predict/pe/file');
    assert.equal(requestOptions.method, 'POST');
    assert.equal(requestOptions.body.get('file').name, 'sample.exe');
    assert.equal(requestOptions.body.get('sender'), 'sender@example.com');
    assert.equal(requestOptions.body.get('receivedAt'), '2026-10-06T10:24');
    assert.equal(requestOptions.body.has('fileType'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('email scan submits JSON to its prediction endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 200, json: async () => ({ channel: 'email' }) };
  };

  try {
    await submitScan('email', { subject: 'Notice', body: 'Review this' });

    assert.equal(requestUrl, '/api/predict/email');
    assert.deepEqual(JSON.parse(requestOptions.body), { subject: 'Notice', body: 'Review this' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
