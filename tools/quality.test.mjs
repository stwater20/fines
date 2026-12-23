import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality, TIERS } from '../assets/js/game/quality.js';

const TOP = TIERS.length - 1;
/** run n frames on a machine whose frame time depends on the tier */
const run = (q, n, cost) => { const seen = new Set(); for (let k = 0; k < n; k++) seen.add(q.frame(cost(q.tier, k))); return seen; };

test('a fast machine keeps the best picture, stray hitches included', () => {
  const q = new AutoQuality(TOP);
  run(q, 4000, (t, k) => (k % 90 === 0 ? 120 : 16.7));
  assert.equal(q.tier, TOP);
});
test('a slow machine steps down until it is smooth and settles there', () => {
  const q = new AutoQuality(TOP), cost = (t) => [15, 17, 28, 40][t];
  run(q, 3000, cost);
  assert.equal(q.tier, 1);
  let changes = 0, last = q.tier;
  for (let k = 0; k < 30000; k++) { const t = q.frame(cost(q.tier)); if (t !== last) changes++; last = t; }
  assert.ok(changes <= 10, `${changes} changes`); // retries get rarer
});
test('a capped frame rate is not mistaken for a slow picture', () => {
  const q = new AutoQuality(TOP);
  run(q, 3000, () => 33.3);
  assert.equal(q.tier, TOP);
  assert.ok(q.locked);
});
test('tab switches are ignored', () => {
  const q = new AutoQuality(TOP);
  run(q, 2000, (t, k) => (k % 3 ? 16 : 900));
  assert.equal(q.tier, TOP);
});
