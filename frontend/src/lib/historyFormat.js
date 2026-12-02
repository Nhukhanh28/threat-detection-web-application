// Pure helpers for the Historical Reports page and its exports.
// No React here, so they can be unit tested with node --test.
import { channelLabel, decisionBadge, resultBadge } from '../dashboard/metrics.js';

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

// One point on the History risk timeline: when, how risky, and what the system did
const DECISION_KEYS = { AUTOMATED_BLOCK: 'blocked', AUTOMATED_PASS: 'allowed', FLAGGED_FOR_HUMAN_REVIEW: 'review' };

export function timelinePoint(scan) {
  const time = new Date(scan?.created_at).getTime();
  const risk = scan?.risk_score == null ? NaN : Number(scan.risk_score); // Number(null) would be 0
  if (!Number.isFinite(time) || !Number.isFinite(risk)) return null; // older scans without a risk score
  const decision = scan.label === 'uncertain' ? 'review' : DECISION_KEYS[scan.action_status] ?? 'review';
  return { id: scan.id, time, risk: Math.max(0, Math.min(100, risk)), decision, channel: scan.channel, scan };
}

// Recommended action column: what the system recommends (Block / Allow / Human review),
// worded the same as the Dashboard's Decision column
export function statusBadge(scan) {
  return decisionBadge(scan);
}

// A saved scan reopened from History or the Dashboard feed, in the shape the Detection Report
// expects. Message content is never stored, so the report shows the verdict only.
// printOnOpen: the report opens the Save as PDF dialog once it has drawn (History "Download PDF").
export function savedReport(scan, result, { printOnOpen = false } = {}) {
  return {
    result,
    input: null,
    channel: result?.channel ?? scan?.channel,
    scannedAt: scan?.created_at,
    ...(printOnOpen ? { printOnOpen: true } : {}),
  };
}

// Suggested PDF file name, e.g. "Detection Report - SMS - 2026-12-01 23-24".
// Browsers use the page title as the file name when saving as PDF.
export function reportTitle(channel, iso) {
  const label = channel ? channelLabel(channel) : 'Scan';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return `Detection Report - ${label}`;
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
  return `Detection Report - ${label} - ${stamp}`;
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
  'Scan ID', 'Date (UTC)', 'Submission type', 'Result', 'Recommended action', 'Risk score', 'Trust score',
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
