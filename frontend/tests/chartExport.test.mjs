import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartFileName } from '../src/lib/chartExport.js';

test('chart file names are readable and dated', () => {
  const day = new Date(2026, 11, 2);
  assert.equal(chartFileName('Scan activity', 'png', day), 'scan-activity-2026-12-02.png');
  assert.equal(chartFileName('How each model voted', 'svg', day), 'how-each-model-voted-2026-12-02.svg');
  assert.equal(chartFileName('', 'svg', day), 'chart-2026-12-02.svg');
});
