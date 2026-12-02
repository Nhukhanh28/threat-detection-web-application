// File result helpers, tested against real responses saved from POST /api/predict/malware/file
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  familyName,
  familyRows,
  fileDescription,
  unknownSummary,
  voteRows,
} from '../src/lib/fileResult.js';
import { decisionSummary, decisionZones, splitVoteAlwaysHeld } from '../src/dashboard/metrics.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const android = load('android_malware');
const peUncertain = load('pe_uncertain');
const peUnknown = load('pe_unknown');

test('Android malware: family rows are ranked and named, predicted family first', () => {
  const rows = familyRows(android.category_probabilities);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows[0], { key: 'sms_malware', name: 'SMS malware', value: 1 });
  assert.ok(rows.every((row, i) => i === 0 || rows[i - 1].value >= row.value));
  assert.equal(familyName('banking_malware'), 'Banking malware');
  assert.equal(familyName('new_family'), 'New family');
  assert.deepEqual(familyRows(null), []);
});

test('Android malware: both models plus the weighted ensemble are charted', () => {
  const rows = voteRows(android);
  assert.deepEqual(rows.map((row) => row.name), ['XGBoost', 'Random Forest', 'Weighted ensemble']);
  assert.equal(rows[0].weight, 0.5);
  assert.equal(rows[2].threat, android.threat_score);
});

test('PE: a single model has no extra ensemble bar and uses the 70% malware cut-off', () => {
  const rows = voteRows(peUncertain);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].vote, 'benign');
});

test('PE uncertain: the decision says which way the model leaned', () => {
  assert.equal(decisionSummary(peUncertain, 0.85).text,
    'Unclear result (leaning benign). A person should review it: trust 77% is below the 85% needed for an automatic recommendation.');
});

test('decision zones split the score at 1 - T and T', () => {
  assert.deepEqual(decisionZones(0.85).map((z) => [z.label, Math.round(z.from * 100), Math.round(z.to * 100)]),
    [['Allow recommended', 0, 15], ['Human review', 15, 85], ['Block recommended', 85, 100]]);
  assert.equal(decisionZones(null), null);
});

test('Unknown features: names are listed and long lists are shortened', () => {
  assert.deepEqual(unknownSummary(peUnknown.unknown_features), { total: 1, shown: ['NotARealFeature'], hidden: 0 });
  assert.deepEqual(unknownSummary(android.unknown_features), { total: 0, shown: [], hidden: 0 });
  const many = Array.from({ length: 11 }, (_, i) => `f${i}`);
  assert.deepEqual(unknownSummary(many, 8).hidden, 3);
});

test('File descriptions follow how the backend routes uploads', () => {
  assert.equal(fileDescription('pe', 'setup.EXE').type, 'Windows executable (.exe)');
  assert.equal(fileDescription('pe', 'imports.json').type, 'Windows PE feature data (CSV/JSON)');
  assert.equal(fileDescription('android', 'sample_android.csv').type, 'Android feature data (CSV/JSON)');
  assert.equal(fileDescription('android', undefined).type, 'Android feature data (CSV/JSON)'); // reopened scan
});

test('a split vote is always held with the deployed weights and an 85% threshold', () => {
  assert.equal(splitVoteAlwaysHeld([0.6, 0.4], 0.85), true); // email: best split trust factor 0.8
  assert.equal(splitVoteAlwaysHeld([0.5, 0.5], 0.85), true); // sms, android: 0.75
  assert.equal(splitVoteAlwaysHeld([0.9, 0.1], 0.85), false); // 0.95 could still pass
  assert.equal(splitVoteAlwaysHeld([1], 0.85), false); // one model cannot split
});
