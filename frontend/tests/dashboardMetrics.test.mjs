import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  channelLabel,
  historyLinkFor,
  compareWithYesterday,
  decisionBadge,
  decisionSummary,
  describeFeatureEffect,
  describeFeatureValue,
  filterFeatures,
  newScanIds,
  niceAxis,
  resultBadge,
  riskBand,
  withShares,
} from '../src/dashboard/metrics.js';

test('compareWithYesterday colours threats and safe scans the right way', () => {
  assert.deepEqual(compareWithYesterday(12, 10), { text: '20% vs. this time yesterday', direction: 'up', tone: 'good' });
  assert.equal(compareWithYesterday(12, 10, { higherIsGood: false }).tone, 'bad');
  assert.equal(compareWithYesterday(5, 10, { higherIsGood: false }).tone, 'good');
  assert.equal(compareWithYesterday(3, 3).text, 'Same as this time yesterday');
  assert.equal(compareWithYesterday(4, 0).text, '4 vs. none by this time yesterday');
});

test('withShares always adds up to 100', () => {
  const shares = withShares([{ count: 1 }, { count: 1 }, { count: 1 }]).map((s) => s.share);
  assert.equal(shares.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(withShares([{ count: 0 }, { count: 0 }]).map((s) => s.share), [0, 0]);
  assert.deepEqual(withShares([{ count: 22 }, { count: 10 }, { count: 6 }]).map((s) => s.share), [58, 26, 16]);
});

test('niceAxis rounds up to tidy gridlines', () => {
  assert.deepEqual(niceAxis(0), { max: 4, ticks: [0, 1, 2, 3, 4] });
  assert.equal(niceAxis(1248).max, 1500);
  assert.equal(niceAxis(37).max, 40);
  assert.deepEqual(niceAxis(3).ticks, [0, 1, 2, 3]); // never half a scan
});

test('filterFeatures keeps ranking order and applies the direction filter and limit', () => {
  const features = [
    { feature: 'verify', direction: 'threat' },
    { feature: 'meeting', direction: 'safe' },
    { feature: 'urltoken', direction: 'threat' },
  ];
  assert.deepEqual(filterFeatures(features, 'threat').map((f) => f.feature), ['verify', 'urltoken']);
  assert.deepEqual(filterFeatures(features, 'all', 2).map((f) => f.feature), ['verify', 'meeting']);
  assert.deepEqual(filterFeatures(undefined), []);
});

test('labels and badges are readable', () => {
  assert.equal(channelLabel('pe'), 'Windows PE');
  assert.deepEqual(resultBadge('ham'), { text: 'No threat detected', tone: 'safe' });
  assert.equal(resultBadge('uncertain').tone, 'review');
  assert.equal(resultBadge('spam').text, 'Spam detected');
  assert.equal(resultBadge('uncertain').text, 'Unclear result');
  assert.equal(describeFeatureValue({ value: 0 }, 'pe'), 'Not imported by the file');
  assert.equal(describeFeatureValue({ value: 1 }, 'android'), 'Called 1 time');
  assert.equal(describeFeatureValue({ value: 0 }, 'android'), 'Not called by the app');
  assert.equal(describeFeatureValue({ value: 0.2141 }, 'sms'), 'In the message (TF-IDF weight 0.214)');
});

test('describeFeatureEffect says when a missing file feature is what pushed the result', () => {
  assert.equal(describeFeatureEffect({ value: 0, contribution: 0.63 }, 'pe'), 'Not having it pushed the result towards threat.');
  assert.equal(describeFeatureEffect({ value: 1, contribution: -0.11 }, 'pe'), 'Having it pushed the result towards safe.');
  assert.equal(describeFeatureEffect({ value: 3, contribution: 0.2 }, 'android'), 'Having it pushed the result towards threat.');
  assert.equal(describeFeatureEffect({ value: 0.3, contribution: 0.5 }, 'email'), 'This word pushed the result towards threat.');
});

test('newScanIds highlights only rows that were not shown before', () => {
  assert.equal(newScanIds(null, [{ id: 1 }]).size, 0); // first load: nothing flashes
  assert.deepEqual([...newScanIds(new Set([1, 2]), [{ id: 3 }, { id: 2 }])], [3]);
});

test('historyLinkFor sends each donut category to matching Historical Reports filters', () => {
  assert.equal(historyLinkFor('Phishing'), '#/history?source=email&search=phishing');
  assert.equal(historyLinkFor('Spam'), '#/history?source=sms&search=spam');
  assert.equal(historyLinkFor('Malware'), '#/history?source=file&search=malware');
  assert.equal(historyLinkFor('Other'), '#/history');
});

test('riskBand uses the same cut-offs as the Detection Report gauge', () => {
  assert.equal(riskBand(70).level, 'high');
  assert.equal(riskBand(69).level, 'moderate');
  assert.equal(riskBand(40).level, 'moderate');
  assert.equal(riskBand(39).level, 'low');
  assert.equal(riskBand(0).text, 'Low risk');
  assert.equal(riskBand(130).score, 100);
  assert.equal(riskBand(null), null);
  assert.equal(riskBand('not a number'), null);
});

test('decisionBadge says what the system did, and uncertain scans are held for review', () => {
  assert.equal(decisionBadge({ action_status: 'AUTOMATED_BLOCK', label: 'phishing' }).text, 'Blocked');
  assert.equal(decisionBadge({ action_status: 'AUTOMATED_PASS', label: 'ham' }).text, 'Allowed');
  assert.equal(decisionBadge({ action_status: 'FLAGGED_FOR_HUMAN_REVIEW', label: 'phishing' }).text, 'Held for review');
  assert.equal(decisionBadge({ action_status: 'AUTOMATED_PASS', label: 'uncertain' }).text, 'Held for review');
  assert.equal(decisionBadge({}).text, 'Unknown');
});

test('decisionSummary explains what was found, what was done and why', () => {
  const blocked = { label: 'spam', action_status: 'AUTOMATED_BLOCK', trust_score: 89 };
  assert.equal(decisionSummary(blocked, 0.85).text,
    'Spam detected and blocked automatically. Trust 89% met the 85% needed to act without a person.');
  assert.equal(decisionSummary(blocked, 0.85).tone, 'malware');

  const held = { label: 'spam', action_status: 'FLAGGED_FOR_HUMAN_REVIEW', trust_score: 78 };
  assert.equal(decisionSummary(held, 0.85).text,
    'Probably spam, held for review. Trust 78% is below the 85% needed to block it automatically.');

  const allowed = { label: 'ham', action_status: 'AUTOMATED_PASS', trust_score: 97 };
  assert.equal(decisionSummary(allowed, 0.85).text,
    'No threat detected, so it was allowed automatically. Trust 97% met the 85% needed to act without a person.');

  const safeHeld = { label: 'legitimate', action_status: 'FLAGGED_FOR_HUMAN_REVIEW', trust_score: 70 };
  assert.match(decisionSummary(safeHeld, 0.85).text, /^Probably safe, held for review\. .*allow it automatically\.$/);

  const unclear = { label: 'uncertain', action_status: 'FLAGGED_FOR_HUMAN_REVIEW', trust_score: 77 };
  assert.match(decisionSummary(unclear, 0.85).text, /^Unclear result, held for review\. .*to decide automatically\.$/);
});

test('decisionSummary never guesses the threshold and handles a rounded 85', () => {
  const held = { label: 'phishing', action_status: 'FLAGGED_FOR_HUMAN_REVIEW', trust_score: 85 };
  assert.equal(decisionSummary(held, 0.85).text,
    'Probably phishing, held for review. Trust is just below the 85% needed to block it automatically.');
  assert.equal(decisionSummary(held, null).text, 'Probably phishing, held for review.');
  assert.equal(decisionSummary({ label: 'malware', action_status: 'AUTOMATED_BLOCK' }, 0.85).text,
    'Malware detected and blocked automatically.');
});
