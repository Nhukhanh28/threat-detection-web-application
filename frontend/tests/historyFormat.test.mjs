import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CSV_HEADERS,
  dateParts,
  filtersFromHash,
  historyToCsv,
  pageSummary,
  reportTitle,
  savedReport,
  signalCount,
  sourceInfo,
  statusBadge,
  timelinePoint,
  TIME_FILTERS,
} from '../src/lib/historyFormat.js';

const SCAN = {
  id: '3f2b8c1e-9a4d-4e6f-8b7a-2c1d0e9f8a7b',
  channel: 'email',
  label: 'phishing',
  confidence: 0.964,
  risk_score: 96,
  trust_score: 81,
  action_status: 'AUTOMATED_BLOCK',
  created_at: '2026-11-29T03:24:00Z',
  threat_signals: { high: 2, medium: 0, low: 1 },
};

test('file channels show as "File" like the Figma, keeping the type as detail', () => {
  assert.deepEqual(sourceInfo('email'), { label: 'Email', icon: 'email' });
  assert.equal(sourceInfo('pe').label, 'File');
  assert.equal(sourceInfo('pe').detail, 'Windows PE');
  assert.equal(sourceInfo('android').icon, 'malware');
  assert.equal(sourceInfo('url').label, 'url');
});

test('status says what the system did, the same words as the Dashboard decision', () => {
  assert.equal(statusBadge(SCAN).text, 'Block recommended');
  assert.equal(statusBadge({ ...SCAN, action_status: 'AUTOMATED_PASS', label: 'legitimate' }).text, 'Allow recommended');
  assert.equal(statusBadge({ ...SCAN, action_status: 'FLAGGED_FOR_HUMAN_REVIEW' }).text, 'Human review needed');
  assert.equal(statusBadge({ label: 'uncertain' }).tone, 'review');
});

test('dates split into the two Figma lines', () => {
  assert.deepEqual(dateParts(SCAN.created_at, 'en-US', 'Asia/Bangkok'), { date: 'Nov 29, 2026', time: '10:24 AM' });
  assert.equal(dateParts('not a date').date, 'Unknown date');
});

test('signal counts show a dash when the scan has no saved explanation', () => {
  assert.equal(signalCount(SCAN, 'high'), '2');
  assert.equal(signalCount(SCAN, 'medium'), '0');
  assert.equal(signalCount({ ...SCAN, threat_signals: null }, 'low'), '–');
});

test('page summary counts from the current offset', () => {
  assert.equal(pageSummary(0, 6, 6), 'Showing 1–6 of 6');
  assert.equal(pageSummary(10, 3, 13), 'Showing 11–13 of 13');
  assert.equal(pageSummary(0, 0, 0), 'No scans');
});

test('time filters never go past the 24-hour retention period', () => {
  assert.ok(TIME_FILTERS.every((option) => option.value <= 24));
});

test('CSV has a header row, readable values and escaped cells', () => {
  const rows = historyToCsv([SCAN, { ...SCAN, id: 'a,"b"', threat_signals: null, channel: 'pe', label: 'benign' }]).split('\r\n');

  assert.equal(rows[0], CSV_HEADERS.join(','));
  assert.equal(rows[1], `${SCAN.id},2026-11-29T03:24:00.000Z,Email,Phishing detected,Block recommended,96,81,96.4%,2,0,1`);
  assert.ok(rows[2].startsWith('"a,""b""",'));
  assert.ok(rows[2].includes('File (Windows PE),No threat detected'));
  assert.ok(rows[2].endsWith(',,,'));
});

test('filters from a Dashboard link are applied only when they are valid', () => {
  assert.deepEqual(filtersFromHash('#/history?source=file&search=malware'), { channel: 'file', search: 'malware' });
  assert.deepEqual(filtersFromHash('#/history?source=url&search=%20spam%20'), { channel: '', search: 'spam' });
  assert.deepEqual(filtersFromHash('#/history'), { channel: '', search: '' });
  assert.equal(filtersFromHash(`#/history?search=${'x'.repeat(150)}`).search.length, 100);
});

test('savedReport reopens a saved scan without any message content', () => {
  const scan = { id: 'a', channel: 'sms', created_at: '2026-12-01T10:00:00Z' };
  assert.deepEqual(savedReport(scan, { channel: 'sms', label: 'spam' }), {
    result: { channel: 'sms', label: 'spam' },
    input: null,
    channel: 'sms',
    scannedAt: '2026-12-01T10:00:00Z',
  });
  assert.equal(savedReport(scan, { label: 'spam' }).channel, 'sms'); // falls back to the row's channel
});

test('History "Download PDF" asks the report to open its Save as PDF dialog', () => {
  const scan = { id: 'a', channel: 'sms', created_at: '2026-12-01T10:00:00Z' };
  assert.equal(savedReport(scan, { channel: 'sms' }, { printOnOpen: true }).printOnOpen, true);
  assert.equal('printOnOpen' in savedReport(scan, { channel: 'sms' }), false);
});

test('reportTitle gives a readable PDF file name in local time', () => {
  const local = new Date(2026, 11, 1, 23, 24).toISOString(); // 1 Dec 2026, 23:24 on this computer
  assert.equal(reportTitle('sms', local), 'Detection Report - SMS - 2026-12-01 23-24');
  assert.equal(reportTitle('pe', 'not a date'), 'Detection Report - Windows PE');
  assert.equal(reportTitle(undefined, local).startsWith('Detection Report - Scan - '), true);
});

test('timelinePoint places a scan by time and risk, keyed by what the system did', () => {
  const point = timelinePoint({ id: 'a', created_at: '2026-12-01T10:00:00Z', risk_score: 96, action_status: 'AUTOMATED_BLOCK', label: 'phishing', channel: 'email' });
  assert.equal(point.time, Date.parse('2026-12-01T10:00:00Z'));
  assert.equal(point.risk, 96);
  assert.equal(point.decision, 'blocked');
  assert.equal(timelinePoint({ created_at: '2026-12-01T10:00:00Z', risk_score: 30, label: 'uncertain', action_status: 'AUTOMATED_PASS' }).decision, 'review');
  assert.equal(timelinePoint({ created_at: '2026-12-01T10:00:00Z', risk_score: null }), null);
});
