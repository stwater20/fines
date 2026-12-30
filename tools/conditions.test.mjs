import test from 'node:test';
import assert from 'node:assert/strict';
import { CONDITIONS, SANBAO, conditionOf, sanbaoFor, patrolTarget, addRecord, rankOf, totalOf, untimed } from '../assets/js/game/conditions.js';
import { BY_SLUG } from '../assets/js/violations-data.js';
import { REAL } from '../assets/js/rank-data.js';

test('rain counts first, dusk counts as night', () => {
  assert.equal(conditionOf(0, 0), 'day');
  assert.equal(conditionOf(0.45, 0), 'night');
  assert.equal(conditionOf(1, 0), 'night');
  assert.equal(conditionOf(0.22, 1), 'rain');
  assert.equal(conditionOf(1, 1), 'rain');
});

test('every 三寶 breaks a rule that has a page and turns up somewhere', () => {
  for (const [key, s] of Object.entries(SANBAO)) {
    assert.ok(BY_SLUG[s.slug], key);
    assert.ok(CONDITIONS.some(c => s[c.id] > 0), key);
  }
});

test('三寶 follow the weights of the conditions', () => {
  for (const { id } of CONDITIONS) {
    const seen = {}, n = 6000;
    for (let i = 0; i < n; i++) { const k = sanbaoFor(id, i / n); seen[k] = (seen[k] || 0) + 1; }
    const all = Object.values(SANBAO).reduce((sum, s) => sum + s[id], 0);
    for (const [k, s] of Object.entries(SANBAO)) assert.ok(Math.abs((seen[k] || 0) - n * s[id] / all) <= 1, `${id} ${k}`);
  }
  assert.ok(SANBAO[sanbaoFor('day', 0.999999)].day > 0);
});

test('the tally ranks by count and keeps the conditions apart', () => {
  const save = { tickets: 5 };
  for (const k of ['speeding', 'red-light', 'red-light']) addRecord(save, 'night', 'got', k);
  addRecord(save, 'rain', 'got', 'speeding');
  addRecord(save, 'rain', 'seen', '沒開頭燈');
  assert.deepEqual(rankOf(save, 'night', 'got'), [['red-light', 2], ['speeding', 1]]);
  assert.deepEqual(rankOf(save, 'day', 'got'), []);
  assert.equal(totalOf(save, 'night', 'got'), 3);
  assert.equal(totalOf(save, 'rain', 'seen'), 1);
  assert.equal(untimed(save), 1);
  assert.deepEqual(rankOf(null, 'day', 'got'), []);
  assert.equal(untimed(null), 0);
});

test('the official figures add up and link to pages that exist', () => {
  const list = CONDITIONS.map(c => REAL.conditions[c.id]);
  assert.equal(list.reduce((n, c) => n + c.cases, 0), REAL.cases);
  for (const c of list) {
    assert.ok(c.top.every((r, i) => !i || r[1] <= c.top[i - 1][1]));
    for (const [name, n, share, slug] of c.top) {
      assert.ok(Math.abs(n / c.cases * 100 - share) < 0.06, name);
      if (slug) assert.ok(BY_SLUG[slug], slug);
    }
    assert.ok(c.more.every(([, times]) => times > 1));
  }
});

test('巡邏提示與開單共用 40 公尺範圍，只選最近尚未處理的電腦車', () => {
  const player = { x:0, z:0 };
  const car = (x, fields = {}) => ({ x, z:0, sanbao:{}, ...fields });
  const fleet = [car(5, { patrol:true }), car(3, { peer:{} }), car(1, { sanbao:null })];
  assert.equal(patrolTarget(fleet, player).target, null);
  const close = car(-40), far = car(40.01);
  fleet.push(far, close, car(4, { sanbao:{reported:true} }));
  assert.equal(patrolTarget(fleet, player).target, close);
  assert.equal(patrolTarget(fleet, player).inRange, true);
  close.sanbao.reported = true;
  const after = patrolTarget(fleet, player);
  assert.equal(after.target, far);
  assert.equal(after.inRange, false);
  assert.equal(after.duplicate, true);
});
