import assert from 'node:assert/strict';
import test from 'node:test';
import { forgetCache, readCache, writeCache } from '../src/lib/pageCache.js';

test('returns null for a page that has not loaded yet', () => {
  forgetCache();
  assert.equal(readCache('dashboard'), null);
});

test('returns the last data written for a key', () => {
  forgetCache();
  writeCache('dashboard', { total: 3 });
  writeCache('dashboard', { total: 4 });
  assert.deepEqual(readCache('dashboard'), { total: 4 });
});

test('forgets only the keys with the given prefix', () => {
  forgetCache();
  writeCache('history:a', 1);
  writeCache('history:b', 2);
  writeCache('dashboard', 3);
  forgetCache('history:');
  assert.equal(readCache('history:a'), null);
  assert.equal(readCache('history:b'), null);
  assert.equal(readCache('dashboard'), 3);
});

test('drops the oldest entry when the limit is reached', () => {
  forgetCache();
  for (let i = 0; i < 31; i += 1) writeCache(`history:${i}`, i);
  assert.equal(readCache('history:0'), null);
  assert.equal(readCache('history:30'), 30);
});
