// The last data the Dashboard and Historical Reports loaded, kept so that going back to a page
// shows its numbers straight away while fresh data loads in the background (no flash of zeros).
// - Kept in memory only (not localStorage), so it is gone when the browser tab is closed or reloaded.
// - Holds only what the pages already show: counts and scan records, never submitted text or files.
// - Cleared when a scan finishes or is deleted, so a page never opens on numbers known to be out of date.
import { subscribeToScans } from './scanEvents.js';

const MAX_ENTRIES = 30; // each filter combination on History is one entry
const entries = new Map();

export function readCache(key) {
  return entries.get(key) ?? null;
}

export function writeCache(key, value) {
  entries.delete(key); // re-insert so the newest entry is last
  entries.set(key, value);
  if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value); // drop the oldest
}

// Forget every entry whose key starts with prefix (all entries when no prefix is given)
export function forgetCache(prefix = '') {
  for (const key of [...entries.keys()]) {
    if (key.startsWith(prefix)) entries.delete(key);
  }
}

if (typeof window !== 'undefined') subscribeToScans(() => forgetCache());
