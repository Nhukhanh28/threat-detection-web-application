// The server must re-validate everything; client checks are only for convenience.

const API_BASE = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '');
const TIMEOUT_MS = 15000;
const FILE_TIMEOUT_MS = 60000;

const ENDPOINTS = {
  email: '/api/predict/email',
  sms: '/api/predict/sms',
  file: '/api/predict/pe/file',
};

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
  if (kind === 'file') {
    const body = new FormData();
    body.append('file', payload.file);
    if (payload.sender) body.append('sender', payload.sender);
    if (payload.receivedAt) body.append('receivedAt', payload.receivedAt);
    return { endpoint: ENDPOINTS.file, options: { body } }; // browser supplies the multipart boundary
  }

  if (kind === 'email') {
    return {
      endpoint: ENDPOINTS.email,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: payload.subject, body: payload.body }),
      },
    };
  }

  if (kind === 'sms') {
    return {
      endpoint: ENDPOINTS.sms,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: payload.message }),
      },
    };
  }
  throw new ScanError('Unsupported scan type.', { kind: 'validation' });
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

export async function submitScan(kind, payload, { timeoutMs = kind === 'file' ? FILE_TIMEOUT_MS : TIMEOUT_MS } = {}) {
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
