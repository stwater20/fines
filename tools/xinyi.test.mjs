// The real 信義區: is the street graph sound, does navigation only suggest legal ways, and do the rules judge a drive correctly?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { XinyiMap, lightFor, lightLeft, wrap } from '../assets/js/game/xinyi-map.js';
import { XinyiRules } from '../assets/js/game/xinyi-rules.js';
import { BY_SLUG } from '../assets/js/violations-data.js';

const map = new XinyiMap(JSON.parse(readFileSync(new URL('../assets/data/xinyi.json', import.meta.url), 'utf8')));
const PLACES = [...readFileSync(new URL('../assets/js/game/xinyi.js', import.meta.url), 'utf8').matchAll(/name: '([^']+)', x: (-?\d+), z: (-?\d+)/g)].map(m => ({ name: m[1], x: +m[2], z: +m[3] }));
const DT = 1 / 30, ways = map.ways.filter(Boolean);

/** a vehicle with its own rules; reports are logged */
function rig(role = 'car') {
  const log = [], world = { map, time: 0 }, traffic = { near: [], peds: [], crossingOn: () => false };
  const rules = new XinyiRules(world, traffic, (slug) => log.push(slug));
  const p = { role, x: 0, z: 0, h: 0, vx: 0, vz: 0, vl: 0, kmh: 0, half: role === 'car' ? 2.1 : 0.95, belt: true, helmet: true, lights: true, phone: false, drunk: 0, sigL: false, sigR: false, steer: 0, steerIn: 0 };
  const go = (path, kmh, each = () => {}) => path.forEach(([x, z, h]) => { Object.assign(p, { x, z, h, kmh, vx: Math.sin(h) * kmh / 3.6, vz: Math.cos(h) * kmh / 3.6 }); each(p); world.time += DT; rules.update(DT, p, false); });
  return { log, world, rules, p, go };
}
/** positions along a way, one per frame */
const along = (way, s0, s1, lat, kmh) => { const out = []; for (let s = s0; s < s1; s += kmh / 3.6 * DT) out.push(map.at(way, s, lat)); return out; };
/** an approach with a light and a way straight on that is long enough to finish crossing */
const lit = ways.find(w => w.light && w.e.major && w.L > 90 && map.exits(w).some(o => o.turn === 'straight' && Math.abs(o.d) < 0.1 && o.way.hi - o.way.lo > 40));
const straightOn = (kmh) => {
  const to = map.exits(lit).find(o => o.turn === 'straight').way, a = map.at(lit, lit.hi, map.lane(lit, 0)), b = map.at(to, to.lo, map.lane(to, 0)), d = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [];
  for (let s = 0; s < d; s += kmh / 3.6 * DT) mid.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d, a[2]]);
  return [...along(lit, lit.light.s - 30, lit.hi, map.lane(lit, 0), kmh), ...mid, ...along(to, to.lo, to.lo + 36, map.lane(to, 0), kmh)];
};
const untilLight = (colour) => { let t = 0; while (!(lightFor(lit.light.ix, lit.light.phase, t) === colour && lightLeft(lit.light.ix, lit.light.phase, t) > 12)) t += 0.5; return t; };

test('every lane lies on the carriageway and every signalised approach has room for its stop line', () => {
  for (const w of ways) {
    const [cx, cz] = map.at(w, (w.lo + w.hi) / 2), B = map.box;
    if (Math.min(cx - B.x0, B.x1 - cx, cz - B.z0, B.z1 - cz) < 3) continue; // stubs cut off by the frame of the map
    for (let k = 0; k < w.n; k++) {
      const mid = (w.lo + w.hi) / 2, seen = [-1.5, 0, 1.5].filter(o => { const [x, z] = map.at(w, mid + o, map.lane(w, k)); return map.on('road', x, z); }).length;
      assert.ok(seen >= 2, `${w.e.name} way ${w.id} lane ${k}`); // one of them may fall on the seam between two tiles
    }
    if (w.light) assert.ok(w.light.s >= 1 && w.light.s <= w.L, `${w.e.name} stop line ${w.light.s} of ${w.L}`);
  }
});

test('crossing streets never have green at the same time', () => {
  for (const ix of map.signals) for (let t = 0; t < 58; t += 0.5) assert.ok(!(lightFor(ix, 0, t) !== 'r' && lightFor(ix, 1, t) !== 'r'), `signal ${ix.id} at ${t}`);
});

test('navigation reaches every place from every other place, along permitted directions', () => {
  assert.equal(PLACES.length, 8);
  for (const a of PLACES) for (const b of PLACES) {
    if (a === b) continue;
    const r = map.route(a.x, a.z, map.near(a.x, a.z, 30)[0].h, b.x, b.z);
    assert.ok(r, `${a.name} → ${b.name}`);
    for (const w of r.ways) assert.ok(map.ways[w.id] === w, `${a.name} → ${b.name}: ${w.e.name} the wrong way`);
  }
});

test('a lawful drive over a green light gets no ticket', () => {
  const { log, world, go } = rig(); world.time = untilLight('g');
  go(straightOn(40), 40);
  assert.deepEqual(log, []);
});

test('driving on over a red light is reported once', () => {
  const { log, world, go } = rig(); world.time = untilLight('r');
  go(straightOn(40), 40);
  assert.deepEqual(log, ['red-light']);
});

test('wrong way, crossing the double yellow line and speeding', () => {
  const one = ways.find(w => w.e.one && w.e.major && w.hi - w.lo > 120), two = ways.find(w => !w.e.one && w.e.major && w.hi - w.lo > 120);
  let r = rig(); r.go(along(one, one.lo + 15, one.lo + 75, 0, 40).reverse().map(([x, z, h]) => [x, z, wrap(h + Math.PI)]), 40);
  assert.ok(r.log.includes('wrong-way'));
  r = rig(); r.go(along(two, two.lo + 15, two.lo + 60, -2.5, 40), 40);
  assert.ok(r.log.includes('double-yellow'));
  r = rig(); r.go(along(two, two.lo + 5, two.lo + 60, map.lane(two, 0), 70), 70);
  assert.deepEqual(r.log, ['speeding']);
});

test('every ticket of this map is in the catalogue', () => {
  const src = readFileSync(new URL('../assets/js/game/xinyi-rules.js', import.meta.url), 'utf8');
  for (const [, slug] of src.matchAll(/report\((?:[^'")]*\? )?'([a-z-]+)'/g)) assert.ok(BY_SLUG[slug], slug);
});
