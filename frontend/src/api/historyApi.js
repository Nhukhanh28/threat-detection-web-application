// Requests for the Historical Reports page (GET /api/history and DELETE /api/history/{id}).
// Errors are ScanError objects so the shared ErrorBanner can show them.
import { ScanError } from './scanApi.js';

const API_BASE = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '');
const TIMEOUT_MS = 10000;

async function request(path, { method = 'GET', signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(`${API_BASE}${path}`, { method, signal: controller.signal });
    if (response.status === 404) throw new ScanError('That scan no longer exists. It may have expired.', { kind: 'server' });
    if (!response.ok) throw new ScanError(`The server answered ${response.status}. Please try again.`, { kind: 'server' });
    return await response.json();
  } catch (err) {
    if (err instanceof ScanError || signal?.aborted) throw err;
    if (err?.name === 'AbortError') throw new ScanError('The server took too long to answer.', { kind: 'timeout' });
    throw new ScanError('Could not reach the backend. Is it running?', { kind: 'network' });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

// One page of stored scans. channel: email | sms | file; hours: only scans from the last N hours;
// start/end (ms or Date): an exact time range, set by brushing the risk timeline.
export function fetchHistory({ limit = 10, offset = 0, channel = '', search = '', hours = null, start = null, end = null, signal } = {}) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (channel) params.set('channel', channel);
  if (search.trim()) params.set('search', search.trim());
  if (hours) params.set('hours', String(hours));
  if (start != null) params.set('start', new Date(start).toISOString());
  if (end != null) params.set('end', new Date(end).toISOString());
  return request(`/api/history?${params}`, { signal });
}

export function deleteScanRecord(id) {
  return request(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
