// The server must re-validate everything; client checks are only for convenience.

const API_BASE = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '');
const TEXT_TIMEOUT_MS = 60000;
const FILE_TIMEOUT_MS = 60000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ENDPOINTS = {
  email: '/api/predict/email',
  sms: '/api/predict/sms',
  android: '/api/predict/android',
  pe: '/api/predict/pe',
};

// Backend field name -> form field name, for showing server errors on the right field.
// (receivedAt has the same name on both sides, so it needs no alias.)
const FIELD_ALIASES = {
  text: 'message', // backend SMS "text" is the form's "message"
  subject: 'content', // the Email tab has one "content" box for subject + body
  body: 'content',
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
  if (kind === 'malware') {
    const body = new FormData();
    body.append('file', payload.file);
    if (payload.sender) body.append('sender', payload.sender);
    if (payload.receivedAt) body.append('receivedAt', payload.receivedAt);
    return { endpoint: '/api/predict/malware/file', options: { body } };
  }

  if (kind === 'email') {
    return {
      endpoint: ENDPOINTS.email,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: payload.subject,
          body: payload.body,
          ...(payload.sender !== undefined ? { sender: payload.sender } : {}),
          ...(payload.receivedAt !== undefined ? { receivedAt: payload.receivedAt } : {}),
        }),
      },
    };
  }

  if (kind === 'sms') {
    const smsText = payload?.text ?? payload?.message ?? '';
    return {
      endpoint: ENDPOINTS.sms,
      options: {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: smsText,
          ...(payload?.sender !== undefined ? { sender: payload.sender } : {}),
          ...(payload?.receivedAt !== undefined ? { receivedAt: payload.receivedAt } : {}),
        }),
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

function formatDetailItem(item) {
  if (typeof item === 'string') return item;
  if (item && typeof item === 'object') {
    if (typeof item.msg === 'string') return item.msg;
    if (typeof item.message === 'string') return item.message;
  }
  return 'Invalid value.';
}

function mapFieldErrors(data) {
  if (!data || typeof data !== 'object') return null;

  const mapped = {};

  // 1) Explicit { errors: { fieldName: "message" } }
  if (data.errors && typeof data.errors === 'object' && !Array.isArray(data.errors)) {
    for (const [key, msg] of Object.entries(data.errors)) {
      const formKey = FIELD_ALIASES[key] ?? key;
      mapped[formKey] = typeof msg === 'string' ? msg : formatDetailItem(msg);
    }
    return Object.keys(mapped).length ? mapped : null;
  }

  // 2) FastAPI detail array: [{ loc: ["body", "field"], msg: "..." }]
  if (Array.isArray(data.detail)) {
    for (const item of data.detail) {
      if (!item || typeof item !== 'object') continue;
      const loc = Array.isArray(item.loc) ? item.loc : [];
      const rawField = loc[loc.length - 1];
      if (typeof rawField === 'string' && rawField !== 'body') {
        const formKey = FIELD_ALIASES[rawField] ?? rawField;
        if (!mapped[formKey]) {
          mapped[formKey] = formatDetailItem(item);
        }
      }
    }
    return Object.keys(mapped).length ? mapped : null;
  }

  // 3) Dictionary detail: { detail: { fieldName: "message" } }
  if (data.detail && typeof data.detail === 'object' && !Array.isArray(data.detail)) {
    for (const [key, msg] of Object.entries(data.detail)) {
      const formKey = FIELD_ALIASES[key] ?? key;
      mapped[formKey] = typeof msg === 'string' ? msg : formatDetailItem(msg);
    }
    return Object.keys(mapped).length ? mapped : null;
  }

  return null;
}

function extractValidationMessage(data) {
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    const messages = data.detail
      .map((item) => {
        const msg = formatDetailItem(item);
        const loc = Array.isArray(item?.loc) ? item.loc.filter((part) => part !== 'body') : [];
        const field = loc[loc.length - 1];
        return field ? `${field}: ${msg}` : msg;
      })
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join(' • ');
    }
  }
  return 'The server rejected the submission.';
}

async function handleResponse(response) {
  const data = await readJson(response);
  const { status } = response;

  if (response.ok) {
    if (data == null) {
      throw new ScanError('The server sent an unreadable response.', { kind: 'server', status });
    }
    return data;
  }
  if (status === 413) {
    throw new ScanError('That file is too large for the server. Try a smaller file.', {
      kind: 'too_large',
      status,
    });
  }
  if (status === 400 || status === 422) {
    throw new ScanError(extractValidationMessage(data), {
      kind: 'validation',
      status,
      fieldErrors: mapFieldErrors(data),
    });
  }
  if (status === 429) {
    throw new ScanError('Too many requests. Wait a moment and try again.', {
      kind: 'server',
      status,
    });
  }
  if (status === 404) {
    throw new ScanError('The saved scan result was not found.', {
      kind: 'server',
      status,
    });
  }
  throw new ScanError('The server had a problem. Please try again shortly.', {
    kind: 'server',
    status,
  });
}

async function fetchWithTimeout(url, options, timeoutMs, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abort, { once: true });

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return await handleResponse(response);
  } catch (err) {
    if (err instanceof ScanError) throw err;
    if (err?.name === 'AbortError') {
      throw new ScanError('The scan took too long. Please try again.', { kind: 'timeout' });
    }
    throw new ScanError('Could not reach the server. Check your connection and try again.', {
      kind: 'network',
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function submitScan(
  kind,
  payload,
  { timeoutMs = kind === 'malware' ? FILE_TIMEOUT_MS : TEXT_TIMEOUT_MS, signal } = {},
) {
  const request = await buildRequest(kind, payload);
  return fetchWithTimeout(`${API_BASE}${request.endpoint}`, {
    method: 'POST',
    ...request.options,
  }, timeoutMs, signal);
}

export async function fetchScanResult(scanId, { signal } = {}) {
  const id = typeof scanId === 'string' ? scanId : '';
  if (!UUID_PATTERN.test(id)) {
    throw new ScanError('The scan ID is invalid.', { kind: 'validation' });
  }

  return fetchWithTimeout(`${API_BASE}/api/history/${encodeURIComponent(id)}`, {
    method: 'GET',
  }, TEXT_TIMEOUT_MS, signal);
}

// "Report a wrong result": saves the label the scan should have had (POST /api/feedback).
// Only the scan ID, the chosen label and an optional short reason are sent; never the message.
export async function submitFeedback({ scanId, correctLabel, comment = '' }, { signal } = {}) {
  if (!UUID_PATTERN.test(String(scanId ?? ''))) {
    throw new ScanError('This scan has no ID, so feedback cannot be linked to it.', { kind: 'validation' });
  }
  try {
    return await fetchWithTimeout(`${API_BASE}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scan_id: scanId, correct_label: correctLabel, comment: comment.trim() || null }),
    }, TEXT_TIMEOUT_MS, signal);
  } catch (err) {
    if (err instanceof ScanError && err.status === 404) {
      throw new ScanError('This scan is no longer available. Scans are kept for 24 hours.', { kind: 'server', status: 404 });
    }
    throw err;
  }
}
