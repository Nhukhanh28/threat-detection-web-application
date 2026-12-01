import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  channelLabel,
  historyLinkFor,
  compareWithYesterday,
  describeFeatureValue,
  filterFeatures,
  newScanIds,
  niceAxis,
  resultBadge,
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
  assert.equal(describeFeatureValue({ value: 0 }, 'pe'), 'Not imported by the file');
  assert.equal(describeFeatureValue({ value: 1 }, 'android'), 'Called 1 time');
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
