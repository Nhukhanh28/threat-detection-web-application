// Read-only requests for the Dashboard and Model Info pages.
const API_BASE = (import.meta.env?.VITE_API_URL ?? '').replace(/\/$/, '');
const TIMEOUT_MS = 10000;

async function getJson(path, { signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener('abort', abortFromCaller);
  try {
    const response = await fetch(`${API_BASE}${path}`, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`The server answered ${response.status}. Is the backend running?`);
    }
    return await response.json();
  } catch (err) {
    if (signal?.aborted) throw err; // the page cancelled the request; not a real error
    if (err?.name === 'AbortError') throw new Error('The server took too long to answer.', { cause: err });
    if (err instanceof TypeError) throw new Error('Could not reach the backend at /api. Start it with uvicorn.', { cause: err });
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}

export function fetchDashboard(options) {
  // Minutes ahead of UTC, so "today" matches the user's clock (UTC+7 -> 420)
  const offset = -new Date().getTimezoneOffset();
  return getJson(`/api/history/dashboard?tz_offset_minutes=${offset}`, options);
}

export function fetchHealth(options) {
  return getJson('/api/health', options);
}
