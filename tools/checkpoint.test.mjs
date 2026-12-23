import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Checkpoint, findSite, LANE, WARN } from '../assets/js/game/checkpoint.js';
import { roadInfo, G } from '../assets/js/game/layout.js';
import { dayOf, missionsFor, dailyList, settleDaily } from '../assets/js/game/daily.js';
import { defaultStats } from '../assets/js/game/progress.js';

const start = { x: -G * 2 + 20, z: G + LANE, h: Math.PI / 2, kmh: 40, drunk: 0 };
const setUp = (over) => {
  const c = new Checkpoint(() => 0), p = { ...start, ...over }; c.wait = 0;
  assert.equal(c.advance(0.1, p, roadInfo(p.x, p.z), true), 'open');
  return { c, p };
};
/** drive east along the lane; stop = seconds to stand still at the box (0 = drive through) */
function pass({ c, p }, stop, z = p.z) {
  const seen = []; let held = 0;
  for (let k = 0; k < 4000 && c.site; k++) {
    const { rel } = c.at(p), halt = held < stop && rel > -0.5;
    p.kmh = halt ? 0 : 40; p.z = z; if (halt) held += 0.05; else p.x += 40 / 3.6 * 0.05;
    const e = c.advance(0.05, p, roadInfo(p.x, p.z), true); if (e) seen.push(e);
    if (p.x > 2 * G) break;
  }
  return seen;
}

test('the checkpoint is set up in the driver\'s own lane, away from junctions', () => {
  const { c } = setUp(), s = c.site;
  assert.equal(roadInfo(s.x, s.z).type, 'road');
  assert.equal(s.z, G + LANE);
  assert.ok(Math.abs(s.x / G - Math.round(s.x / G)) > 0.4);
  assert.ok(s.x - start.x > WARN * 2);
  assert.equal(findSite({ x: G + 3, z: 30, h: Math.PI }, roadInfo(G + 3, 30)), null, 'one-way street');
  assert.equal(findSite({ x: 240, z: 60, h: 0 }, roadInfo(240, 60)), null, 'freeway');
  assert.equal(findSite(start, roadInfo(start.x, start.z), [{ x: s.x, z: s.z }])?.x !== s.x, true, 'keeps clear of other scenes');
});

test('stopping in the box: sober drivers pass, others are caught', () => {
  assert.deepEqual(pass(setUp(), 4), ['sober', 'closed']);
  assert.deepEqual(pass(setUp({ drunk: 30 }), 4), ['drunk', 'closed']);
});

test('driving through, or leaving during the test, counts as refusing', () => {
  assert.deepEqual(pass(setUp(), 0), ['refused', 'closed']);
  assert.deepEqual(pass(setUp(), 1), ['refused', 'closed']);
});

test('turning off before the notice is not a refusal', () => {
  const s = setUp(); s.p.x = -G; s.p.z = 0;
  const seen = [];
  for (let k = 0; k < 600; k++) { s.p.z -= 0.5; const e = s.c.advance(0.05, s.p, { type: 'road' }, false); if (e) seen.push(e); }
  assert.deepEqual(seen, ['closed']);
});

test('nothing is set up by day', () => {
  const c = new Checkpoint(); c.wait = 0;
  assert.equal(c.advance(1, start, roadInfo(start.x, start.z), false), '');
  assert.equal(c.site, null);
});

test('daily missions: three a day, fixed by the date, counted from the start of the day', () => {
  const save = { stats: { ...defaultStats(), yields: 9 } }, day = '2026-12-31';
  assert.equal(dayOf(new Date(2026, 11, 31, 23, 59)), day);
  assert.deepEqual(missionsFor(day), missionsFor(day));
  const seen = new Set();
  for (let k = 0; k < 12; k++) { const m = missionsFor(dayOf(new Date(2027, 0, 1 + k))); assert.equal(m.length, 3); m.forEach(x => { seen.add(x.id); assert.ok(x.stat in defaultStats(), x.stat); }); }
  assert.equal(seen.size, 11);
  assert.ok(dailyList(save, day).every(m => m.value === 0 && !m.done));
  for (const m of missionsFor(day)) save.stats[m.stat] += m.n;
  assert.equal(settleDaily(save, day).length, 3);
  assert.equal(settleDaily(save, day).length, 0);
  assert.equal(save.stats.stamps, 3);
  assert.ok(dailyList(save, day).every(m => m.done));
  assert.ok(dailyList(save, '2027-01-01').every(m => m.value === 0 && !m.done));
});
