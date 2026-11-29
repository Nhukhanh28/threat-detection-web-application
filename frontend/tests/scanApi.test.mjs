import test from 'node:test';
import assert from 'node:assert/strict';
import { submitScan } from '../src/api/scanApi.js';

test('malware scan submits an executable to the unified malware endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 200, json: async () => ({ channel: 'pe' }) };
  };

  try {
    const result = await submitScan('malware', {
      file: new File(['MZ'], 'sample.exe'),
      sender: 'sender@example.com',
      receivedAt: '2026-10-06T10:24',
    });

    assert.equal(result.channel, 'pe');
    assert.equal(requestUrl, '/api/predict/malware/file');
    assert.equal(requestOptions.method, 'POST');
    assert.equal(requestOptions.body.get('file').name, 'sample.exe');
    assert.equal(requestOptions.body.get('sender'), 'sender@example.com');
    assert.equal(requestOptions.body.get('receivedAt'), '2026-10-06T10:24');
    assert.equal(requestOptions.body.has('fileType'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('malware scan sends a CSV feature file to the unified malware endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 200, json: async () => ({ channel: 'android' }) };
  };

  try {
    const result = await submitScan('malware', {
      file: new File(['access_personal_info\n1\n'], 'features.csv'),
    });

    assert.equal(result.channel, 'android');
    assert.equal(requestUrl, '/api/predict/malware/file');
    assert.equal(requestOptions.body.get('file').name, 'features.csv');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('malware scan sends a JSON feature file to the unified malware endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return { ok: true, status: 200, json: async () => ({ channel: 'pe' }) };
  };

  try {
    await submitScan('malware', {
      file: new File(['{"features":{"GetProcAddress":1}}'], 'features.json'),
    });

    assert.equal(requestUrl, '/api/predict/malware/file');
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

test('SMS scan includes optional sender and received date in its request', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 200, json: async () => ({ channel: 'sms' }) };
  };

  try {
    await submitScan('sms', {
      message: 'Your package is waiting.',
      sender: 'Delivery Support',
      receivedAt: '2026-11-27T10:24',
    });

    assert.equal(requestUrl, '/api/predict/sms');
    assert.deepEqual(JSON.parse(requestOptions.body), {
      text: 'Your package is waiting.',
      sender: 'Delivery Support',
      receivedAt: '2026-11-27T10:24',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
