import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Patrol, RANGE } from '../assets/js/game/patrol.js';
import { defaultStats, ACHIEVEMENTS } from '../assets/js/game/progress.js';
import { BY_SLUG } from '../assets/js/violations-data.js';

const east = { x: -150, z: 109.35, h: Math.PI / 2 };
const visible = () => true;

test('a report needs a nearby, visible target in front of the pedestrian', () => {
  const patrol = new Patrol();
  for (const [p, canSee] of [
    [{ ...east, h: -east.h }, visible],
    [{ ...east, x: east.x - RANGE }, visible],
    [east, () => false],
  ]) {
    const focus = patrol.focus(p, .74, canSee);
    assert.equal(patrol.report(focus), false);
    assert.equal(patrol.count, 0);
  }
  const target = patrol.focus({ ...east, h: east.h + 2 * Math.PI }, .74, visible);
  assert.equal(new Patrol().report(target), false);
  assert.equal(patrol.report(target), true);
  assert.equal(patrol.report(target), false);
  assert.equal(patrol.count, 1);
});

test('three distinct cases can be reported from the same sidewalk without entering traffic', () => {
  const patrol = new Patrol();
  const stats = defaultStats();
  const badge = ACHIEVEMENTS.find(a => a.id === 'walker');
  assert.equal(badge.check({ stats }), false);
  for (const x of [-150, -139, -126]) {
    const focus = patrol.focus({ ...east, x }, .74, visible);
    assert.equal(patrol.report(focus), true);
  }
  assert.equal(patrol.count, 3);
  assert.equal(patrol.focus(east, .74, visible), undefined);
  assert.equal(patrol.report(undefined), false);
  stats.patrols++;
  assert.equal(badge.check({ stats }), true);
  assert.equal(new Patrol().cases.some(c => c.reported), false);
});

test('scooter violations retain separate articles, amounts and educational reminders', () => {
  for (const [slug, article, min, max] of [
    ['scooter-helmet', '第31條第6項', 500, 500],
    ['scooter-phone', '第31條之1第2項', 1200, 1200],
    ['scooter-highway', '第33條第4項', 3000, 6000],
    ['scooter-dui', '第35條第1項第1款', 18000, 120000],
  ]) {
    const v = BY_SLUG[slug];
    assert.equal(v.article, article);
    assert.deepEqual(v.fine, [min, max]);
    assert.ok(v.remind);
  }
  assert.deepEqual(BY_SLUG['phone-while-driving'].fine, [3000, 3000]);
  assert.deepEqual(BY_SLUG['pedestrian-yield'].fine, [1200, 6000]);
});
