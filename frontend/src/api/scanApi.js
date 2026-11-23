// Backend contract (adjust to your server):
//   POST {API}/scan/email  JSON  { subject, body, sender, receivedAt }
//   POST {API}/scan/sms    JSON  { message, sender, receivedAt }
//   POST {API}/scan/file   multipart  fileType = "android" | "pe", file
//   200 -> JSON result.   400/422 -> { message?, errors?: { fieldName: "message" } }
// The server must re-validate everything; client checks are only for convenience.

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, ''); 
const TIMEOUT_MS = 15000;

const ENDPOINTS = {
  email: '/api/predict/email',
  sms: '/api/predict/sms',
  android: '/api/predict/android',
  pe: '/api/predict/pe',
};

const FIELD_ALIASES = { receivedAt: 'receivedDate', text: 'message' }; // server name -> form field name

export class ScanError extends Error {
  constructor(message, { kind = 'unknown', status = null, fieldErrors = null } = {}) {
    super(message);
    this.name = 'ScanError';
    this.kind = kind; // timeout | network | too_large | validation | server | unknown
    this.status = status;
    this.fieldErrors = fieldErrors; // { formFieldName: message } or null
  }
}

function buildRequest(kind, payload) {
  const endpoint = ENDPOINTS[kind];
  if (!endpoint) {
    throw new ScanError(`Unknown scan type: "${String(kind)}"`, { kind: 'unknown' });
  }

  if (kind === 'email') {
    return {
      endpoint,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: payload.subject ?? '',
          body: payload.body,
        }),
      },
    };
  }

  if (kind === 'sms') {
    return {
      endpoint,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: payload.message,
        }),
      },
    };
  }

  if (kind === 'android' || kind === 'pe') {
    const body =
      payload && typeof payload === 'object' && 'features' in payload
        ? payload
        : { features: payload };

    return {
      endpoint,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    };
  }

  return {
    endpoint,
    options: {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  };
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function mapFieldErrors(errors) {
  if (!errors || typeof errors !== 'object') return null;
  const mapped = {};
  for (const [key, msg] of Object.entries(errors)) mapped[key] = msg;
  return mapped;
}

async function handleResponse(response) {
  const data = await readJson(response);
  const { status } = response;

  if (response.ok) {
    if (data == null) throw new ScanError('The server sent an unreadable response.', { kind: 'server', status });
    return data;
  }
  if (status === 413) {
    throw new ScanError('That file is too large for the server. Try a smaller file.', { kind: 'too_large', status });
  }
  if (status === 400 || status === 422) {
    const detail = typeof data?.detail === 'string'
      ? data.detail
      : data?.detail?.[0]?.msg;
    throw new ScanError(detail ?? data?.message ?? 'The server rejected the submission.', {
      kind: 'validation',
      status,
      fieldErrors: mapFieldErrors(data?.errors),
    });
  }
  if (status === 429) {
    throw new ScanError('Too many requests. Wait a moment and try again.', { kind: 'server', status });
  }
  throw new ScanError('The server had a problem. Please try again shortly.', { kind: 'server', status });
}

export async function submitScan(kind, payload, { timeoutMs = TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const request = await buildRequest(kind, payload);
    const response = await fetch(API_BASE + request.endpoint, {
      method: 'POST',
      signal: controller.signal,
      ...request.options,
    });
    return await handleResponse(response);
  } catch (err) {
    if (err instanceof ScanError) throw err;
    if (err.name === 'AbortError') {
      throw new ScanError('The scan took too long. Please try again.', { kind: 'timeout' });
    }
    throw new ScanError('Could not reach the server. Check your connection and try again.', { kind: 'network' });
  } finally {
    clearTimeout(timer);
  }
}
