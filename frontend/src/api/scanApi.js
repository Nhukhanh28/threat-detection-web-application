const API_BASE = import.meta.env.VITE_API_URL ?? '/api';
const TIMEOUT_MS = 15000;

const ENDPOINTS = { email: '/predict/email', sms: '/predict/sms' };

export class ScanError extends Error {
  constructor(message, { kind = 'unknown', status = null, fieldErrors = null } = {}) {
    super(message);
    this.name = 'ScanError';
    this.kind = kind; // timeout | network | too_large | validation | server | unknown
    this.status = status;
    this.fieldErrors = fieldErrors; // { formFieldName: message } or null
  }
}

async function getFeatureNames(fileType) {
  const response = await fetch(API_BASE + `/features/${fileType}`);
  const data = await readJson(response);
  if (!response.ok || !Array.isArray(data?.features)) {
    throw new ScanError('Could not load the feature schema for this file type.', { kind: 'server', status: response.status });
  }
  return data.features;
}

function parseCsv(text) {
  const rows = text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => line.split(',').map((cell) => cell.trim()));
  if (rows.length === 0) throw new Error('The file has no data.');

  const hasHeader = rows[0].some((cell) => cell !== '' && Number.isNaN(Number(cell)));
  const header = hasHeader ? rows[0] : null;
  const data = hasHeader ? rows.slice(1) : rows;
  if (data.length === 0) throw new Error('The file has a header but no data rows.');
  return { header, row: data[0] };
}

async function buildFileFeatures(payload) {
  const names = await getFeatureNames(payload.fileType);
  const text = await payload.file.text();

  if (payload.file.name.toLowerCase().endsWith('.json')) {
    const data = JSON.parse(text);
    const item = Array.isArray(data) ? (data.length > 0 ? data[0] : null) : data;
    if (item && typeof item === 'object' && !Array.isArray(item) && !Object.keys(item).every((key) => /^-?\d+$/.test(key))) {
      return { features: Object.fromEntries(Object.entries(item).map(([key, value]) => [key, Number(value)])) };
    }
    const values = Array.isArray(item) ? item : Object.values(item ?? {});
    if (values.length !== names.length && values.length > names.length) {
      throw new Error(`This file contains too many features (maximum ${names.length}).`);
    }
    return { features: Object.fromEntries(names.slice(0, values.length).map((name, index) => [name, Number(values[index])])) };
  }

  const { header, row } = parseCsv(text);
  if (header && header.every((name) => names.includes(name))) {
    return { features: Object.fromEntries(header.map((name, index) => [name, Number(row[index])])) };
  }
  if (row.length > names.length) throw new Error(`This file contains too many features (maximum ${names.length}).`);
  return { features: Object.fromEntries(names.slice(0, row.length).map((name, index) => [name, Number(row[index])])) };
}

async function buildRequest(kind, payload) {
  try {
    let body;
    if (kind === 'email') {
      body = { subject: payload.subject, body: payload.body };
    } else if (kind === 'sms') {
      body = { text: payload.message };
    } else if (kind === 'file') {
      body = await buildFileFeatures(payload);
    } else {
      throw new ScanError(`Unknown scan type: ${kind}`);
    }
    return {
      endpoint: kind === 'file' ? `/predict/${payload.fileType}` : ENDPOINTS[kind],
      options: { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    };
  } catch (err) {
    if (err instanceof ScanError) throw err;
    throw new ScanError(err instanceof Error ? err.message : 'Could not read the feature file.', {
      kind: 'validation',
    });
  }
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
