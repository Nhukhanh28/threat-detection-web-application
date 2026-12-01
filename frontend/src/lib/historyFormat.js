// Pure helpers for the Historical Reports page and its exports.
// No React here, so they can be unit tested with node --test.
import { resultBadge } from '../dashboard/metrics.js';

// Figma shows one "File" source for uploads; the backend keeps the two file types apart
const SOURCE = {
  email: { label: 'Email', icon: 'email' },
  sms: { label: 'SMS', icon: 'sms' },
  android: { label: 'File', icon: 'malware', detail: 'Android features' },
  pe: { label: 'File', icon: 'malware', detail: 'Windows PE' },
};

export const SOURCE_FILTERS = [
  { value: '', label: 'All Sources' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'file', label: 'File' },
];

// Scans are deleted after 24 hours (SCAN_RETENTION_HOURS in backend/app/config.py),
// so longer ranges would show the same rows as "Last 24 hours".
export const TIME_FILTERS = [
  { value: 24, label: 'Last 24 hours' },
  { value: 6, label: 'Last 6 hours' },
  { value: 1, label: 'Last hour' },
];

// Starting filters from a link such as #/history?source=file&search=malware (from the
// Dashboard donut). Unknown sources are ignored and the search is trimmed to the API limit.
export function filtersFromHash(hash) {
  const query = String(hash ?? '').split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  const source = params.get('source') ?? '';
  return {
    channel: SOURCE_FILTERS.some((option) => option.value === source) ? source : '',
    search: (params.get('search') ?? '').trim().slice(0, 100),
  };
}

export function sourceInfo(channel) {
  return SOURCE[channel] ?? { label: String(channel ?? 'Unknown'), icon: null };
}

// Status column: everything stored has completed; flagged scans need a person to check them
export function statusBadge(scan) {
  return scan?.action_status === 'FLAGGED_FOR_HUMAN_REVIEW' || scan?.label === 'uncertain'
    ? { text: 'Needs review', tone: 'review' }
    : { text: 'Completed', tone: 'safe' };
}

// A saved scan reopened from History or the Dashboard feed, in the shape the Detection Report
// expects. Message content is never stored, so the report shows the verdict only.
export function savedReport(scan, result) {
  return {
    result,
    input: null,
    channel: result?.channel ?? scan?.channel,
    scannedAt: scan?.created_at,
  };
}

// "Sep 18, 2026" and "10:24 AM" on two lines, as in the Figma table
export function dateParts(iso, locale = 'en-US', timeZone = undefined) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: 'Unknown date', time: '' };
  return {
    date: date.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone }),
    time: date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', timeZone }),
  };
}

// "–" when a scan was saved before explanations were stored
export function signalCount(scan, level) {
  const value = scan?.threat_signals?.[level];
  return Number.isInteger(value) ? String(value) : '–';
}

export function pageSummary(offset, count, total) {
  if (!total) return 'No scans';
  return `Showing ${offset + 1}–${offset + count} of ${total}`;
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const CSV_HEADERS = [
  'Scan ID', 'Date (UTC)', 'Source', 'Result', 'Status', 'Risk score', 'Trust score',
  'Confidence', 'High signals', 'Medium signals', 'Low signals',
];

export function historyToCsv(scans) {
  const rows = scans.map((scan) => {
    const source = sourceInfo(scan.channel);
    return [
      scan.id,
      new Date(scan.created_at).toISOString(),
      source.detail ? `${source.label} (${source.detail})` : source.label,
      resultBadge(scan.label).text,
      statusBadge(scan).text,
      scan.risk_score ?? '',
      scan.trust_score ?? '',
      Number.isFinite(scan.confidence) ? `${(scan.confidence * 100).toFixed(1)}%` : '',
      scan.threat_signals?.high ?? '',
      scan.threat_signals?.medium ?? '',
      scan.threat_signals?.low ?? '',
    ];
  });
  return [CSV_HEADERS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
