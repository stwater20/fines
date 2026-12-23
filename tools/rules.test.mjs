// Drives a virtual vehicle through the real map and checks which tickets the rules report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rules } from '../assets/js/game/rules.js';
import {
  intersections, getIx, lightFor, hookBox, scooterBoxRect, crosswalkRect, hasApproach, APPROACH,
  G, STOP, BOX1, RING_IN, ONE_WAY_X, RED_CURBS,
} from '../assets/js/game/layout.js';
import { PORTAL, BORE } from '../assets/js/game/hsuehshan.js';
import { BY_SLUG } from '../assets/js/violations-data.js';

const DT = 1 / 30, LANE = 3;

function world() {
  const scooterBoxes = [], hookBoxes = [], crosswalks = [];
  for (const ix of intersections) {
    if (ix.type !== 'signal') continue;
    for (const a of Object.keys(APPROACH)) {
      if (!hasApproach(ix, a)) continue;
      scooterBoxes.push({ rect: scooterBoxRect(ix, a), ix, axis: APPROACH[a][1] ? 'v' : 'h' });
      const hook = hookBox(ix, a); if (hook) hookBoxes.push(hook);
    }
    for (const s of ['n', 's', 'e', 'w']) crosswalks.push({ id: crosswalks.length, ix, rect: crosswalkRect(ix, s), walkAxis: s === 'n' || s === 's' ? 'x' : 'z' });
  }
  return { time: 0, scooterBoxes, hookBoxes, crosswalks, redCurbs: RED_CURBS };
}

/** a vehicle with its own rules instance; every report and event is logged */
function rig(over = {}) {
  const w = world(), log = [], events = [], traffic = { cars: [], walker: null, crossingOn(cw) { return this.walker === cw; } };
  const rules = new Rules(w, traffic, (slug) => { assert.ok(BY_SLUG[slug], slug); log.push(slug); }, (e) => events.push(e));
  const p = { role: 'car', x: 0, z: 0, h: 0, vx: 0, vz: 0, vl: 0, vf: 0, kmh: 0, steerIn: 0, belt: true, helmet: true, lights: true, phone: false, drunk: 0, sigL: false, sigR: false, handbrake: false, half: 2.15, ...over };
  const step = (n = 1) => { for (let k = 0; k < n; k++) { w.time += DT; const r = rules.update(DT, p, false); if (p.cancelSignals) p.sigL = p.sigR = p.cancelSignals = false; res = r; } };
  let res;
  return {
    w, log, events, traffic, rules, p, get res() { return res; },
    at(x, z, h) { Object.assign(p, { x, z, h }); return this; },
    /** drive straight to a point */
    to(x, z, kmh = 30, each) {
      const v = kmh / 3.6; let d;
      while ((d = Math.hypot(x - p.x, z - p.z)) > 1e-6) {
        const s = Math.min(d, v * DT); p.h = Math.atan2(x - p.x, z - p.z);
        p.vx = Math.sin(p.h) * v; p.vz = Math.cos(p.h) * v; p.vf = v; p.kmh = kmh;
        p.x += Math.sin(p.h) * s; p.z += Math.cos(p.h) * s; each?.(p); step();
      }
      return this;
    },
    wait(sec) { p.vx = p.vz = p.vf = p.kmh = 0; step(Math.round(sec / DT)); return this; },
    /** move the clock to the start of a light colour */
    light(ix, axis, colour, into = 0.2) {
      for (let t = 0; t < 40; t += 0.05) if (lightFor(ix, axis, t) === colour && lightFor(ix, axis, t - 0.05) !== colour && t > 0.05) { w.time = t + into; return this; }
      throw new Error('no such light');
    },
  };
}
const HOME = getIx(0, 0); // signal junction; northbound traffic drives at x = +3 towards −z

test('driving through on green is not a violation; on red it is', () => {
  const a = rig().at(LANE, 60, Math.PI).light(HOME, 'v', 'g').to(LANE, -30, 28);
  assert.deepEqual(a.log, []);
  const b = rig().at(LANE, 40, Math.PI).light(HOME, 'v', 'r').to(LANE, -30, 40);
  assert.ok(b.log.includes('red-light'));
});

test('turning right on red is reported as such', () => {
  const r = rig({ sigR: true }).at(LANE, 30, Math.PI).light(HOME, 'v', 'r').to(LANE, 3, 20).to(40, 3, 20);
  assert.deepEqual(r.log, ['red-light-right-turn']);
});

test('turns need the matching indicator, which then switches off', () => {
  const plain = rig().at(LANE, 30, Math.PI).light(HOME, 'v', 'g').to(LANE, 3, 25).to(40, 3, 25);
  assert.deepEqual(plain.log, ['no-turn-signal']);
  const good = rig({ sigR: true }).at(LANE, 30, Math.PI).light(HOME, 'v', 'g').to(LANE, 3, 25).to(40, 3, 25);
  assert.deepEqual(good.log, []);
  assert.deepEqual(good.events, ['signalTurn']);
  assert.equal(good.p.sigR, false);
});

test('stopping over the stop line at red: ticket; behind the scooter box: praise', () => {
  const over = rig().at(LANE, 45, Math.PI).light(HOME, 'v', 'r').to(LANE, STOP + 2.15 - 1, 25).wait(3);
  assert.deepEqual(over.log, ['stop-line']);
  const good = rig().at(LANE, 45, Math.PI).light(HOME, 'v', 'r').to(LANE, BOX1 + 2.15 + 0.5, 25).wait(5);
  assert.deepEqual(good.log, []);
  assert.deepEqual(good.events, ['goodStop']);
});

test('a car caught over the line after a green light is not blamed', () => {
  const r = rig().at(LANE, 40, Math.PI).light(HOME, 'v', 'g', 6).to(LANE, STOP, 25).wait(14);
  assert.equal(lightFor(HOME, 'v', r.w.time), 'r');
  assert.deepEqual(r.log, []);
});

test('a car waiting inside the scooter box is reported once, a scooter is not', () => {
  const at = STOP + 2.15 + 0.2;
  const car = rig().at(LANE, 45, Math.PI).light(HOME, 'v', 'r').to(LANE, at, 25).wait(9);
  assert.deepEqual(car.log, ['scooter-box']);
  const scooter = rig({ role: 'scooter', half: 0.88 }).at(LANE, 45, Math.PI).light(HOME, 'v', 'r').to(LANE, at, 25).wait(9);
  assert.deepEqual(scooter.log, []);
});

test('two-stage left turn: direct left is reported, using the waiting box is not', () => {
  const direct = rig({ role: 'scooter', half: 0.88, sigL: true }).at(LANE, 40, Math.PI).light(HOME, 'v', 'g').to(LANE, -3, 25).to(-40, -3, 25);
  assert.deepEqual(direct.log, ['scooter-hook-turn']);

  const hook = hookBox(HOME, 'N'), [hx, hz] = hook.at;
  const r = rig({ role: 'scooter', half: 0.88 }).at(LANE, 40, Math.PI).light(HOME, 'v', 'g').to(LANE, 4, 25).to(hx, hz, 15).wait(2);
  assert.deepEqual(r.log, [], 'riding into the box');
  while (lightFor(HOME, 'h', r.w.time) !== 'g') r.wait(0.5);
  assert.deepEqual(r.log, [], 'waiting for the cross street to turn green');
  r.to(-40, hz, 25);
  assert.deepEqual(r.log, []);
  assert.deepEqual(r.events.filter(e => e === 'hookTurn'), ['hookTurn']);
});

test('a scooter turning right still needs its indicator and a green light', () => {
  const go = (over, colour) => rig({ role: 'scooter', half: 0.88, ...over }).at(LANE, 30, Math.PI).light(HOME, 'v', colour).to(LANE, 3, 20).to(40, 3, 20).log;
  assert.deepEqual(go({}, 'g'), ['no-turn-signal']);
  assert.deepEqual(go({ sigR: true }, 'g'), []);
  assert.deepEqual(go({ sigR: true }, 'r'), ['red-light-right-turn']);
});

test('leaving the waiting box on red is running a red light', () => {
  const [hx, hz] = hookBox(HOME, 'N').at;
  const r = rig({ role: 'scooter', half: 0.88 }).at(LANE, 40, Math.PI).light(HOME, 'v', 'g').to(LANE, 4, 25).to(hx, hz, 15).wait(1).to(-40, hz, 25);
  assert.ok(r.log.includes('red-light'));
});

test('stop sign: rolling through is reported, a full stop is not', () => {
  const ix = intersections.find(i => i.type === 'stop' && i.minor === 'h' && i.cx > 0 && i.cz > 0), z = ix.cz + LANE;
  const roll = rig().at(ix.cx - 40, z, Math.PI / 2).to(ix.cx + 3, z, 25);
  assert.ok(roll.log.includes('stop-sign'));
  const halt = rig().at(ix.cx - 40, z, Math.PI / 2).to(ix.cx - STOP - 2.5, z, 25).wait(1).to(ix.cx + 3, z, 20);
  assert.deepEqual(halt.log, []);
});

test('freeway lane changes need the indicator on the side of the new lane', () => {
  const inner = RING_IN + 2.25, outer = RING_IN + 6.75, run = (over) => rig(over).at(-90, inner, Math.PI / 2).to(-40, inner, 80).to(-10, outer, 80).to(40, outer, 80);
  assert.deepEqual(run({}).log, ['highway-lane-change']);
  assert.deepEqual(run({ sigL: true }).log, ['highway-lane-change'], 'wrong side');
  const good = run({ sigR: true });
  assert.deepEqual(good.log, []);
  assert.deepEqual(good.events, ['laneChange']);
  assert.equal(good.p.sigR, false, 'switches off once in the new lane');
});

test('staying in lane round a whole lap of the freeway reports nothing', () => {
  for (const r of [RING_IN + 2.25, RING_IN + 6.75]) {
    const c = r - 5, a = rig().at(-c, r, Math.PI / 2).to(c, r, 80).to(r, c, 60).to(r, -c, 80).to(c, -r, 60).to(-c, -r, 80).to(-r, -c, 60).to(-r, c, 80).to(-c, r, 60);
    assert.deepEqual(a.log, []);
  }
});

test('following too closely on the freeway for more than three seconds', () => {
  const z = RING_IN + 2.25, follow = (gap, metres = 160) => {
    const r = rig(), lead = { x: 0, z, half: 2.15 }; r.traffic.cars.push(lead);
    return r.at(-100, z, Math.PI / 2).to(-100 + metres, z, 90, (p) => { lead.x = p.x + gap + 4.3; });
  };
  assert.deepEqual(follow(15).log, ['following-distance']);
  assert.deepEqual(follow(15, 60).log, [], 'only 2.4 seconds');
  assert.deepEqual(follow(50).log, []);
  assert.equal(Math.round(follow(50).res.gap), 50);
});

test('headlights at night, in the rain and in the tunnel', () => {
  const dark = (env, lights) => { const r = rig({ lights }); Object.assign(r.rules.env, env); return r.at(-90, G + LANE, Math.PI / 2).to(-20, G + LANE, 28).log; };
  assert.deepEqual(dark({ night: 1 }, false), ['no-headlights']);
  assert.deepEqual(dark({ wet: 1 }, false), ['no-headlights']);
  assert.deepEqual(dark({ night: 1 }, true), []);
  assert.deepEqual(dark({ night: 0.45 }, false), [], 'dusk only gets a hint');
  const tube = rig({ lights: false }).at(PORTAL + 5, BORE - 2.45, Math.PI / 2).to(PORTAL + 200, BORE - 2.45, 80);
  assert.deepEqual(tube.log, ['no-headlights']);
});

test('pedestrians, belts, phones, helmets and drink', () => {
  const r = rig(), cw = r.w.crosswalks.find(c => c.ix === HOME && c.rect[2] > 0 && c.walkAxis === 'x');
  r.traffic.walker = cw;
  assert.deepEqual(r.at(LANE, 30, Math.PI).light(HOME, 'v', 'g').to(LANE, -20, 30).log, ['pedestrian-yield']);
  const along = (over, m = 70) => rig(over).at(-90, G + LANE, Math.PI / 2).to(-90 + m, G + LANE, 30).log;
  assert.deepEqual(along({ belt: false }), ['seatbelt']);
  assert.deepEqual(along({ phone: true }), ['phone-while-driving']);
  assert.deepEqual(along({ role: 'scooter', helmet: false }), ['scooter-helmet']);
  assert.deepEqual(along({ role: 'scooter', phone: true }), ['scooter-phone']);
  assert.deepEqual(along({ drunk: 40 }), ['drunk-driving']);
  assert.deepEqual(along({ role: 'scooter', drunk: 40 }), ['scooter-dui']);
  const ahead = rig({ drunk: 40 }); ahead.rules.env.checkpoint = true;
  assert.deepEqual(ahead.at(-90, G + LANE, Math.PI / 2).to(-20, G + LANE, 30).log, [], 'left to the checkpoint ahead');
});

test('weaving at speed is dangerous driving, small corrections are not', () => {
  const run = (swing) => { let t = 0; return rig({ steer: 0 }).at(-90, G + LANE, Math.PI / 2).to(-20, G + LANE, 56, (p) => { t += DT; p.steer = Math.sin(t * 7) * swing; }).log; };
  assert.deepEqual(run(0.9), ['dangerous-driving']);
  assert.deepEqual(run(0.35), []);
});

test('speeding tiers, wrong way, pavement, red kerb and hit and run', () => {
  assert.deepEqual(rig().at(-90, G + LANE, Math.PI / 2).to(-40, G + LANE, 55).log, []);
  assert.ok(rig().at(-90, G + LANE, Math.PI / 2).to(-20, G + LANE, 75).log.includes('speeding'));
  assert.ok(rig().at(-90, G + LANE, Math.PI / 2).to(-20, G + LANE, 110).log.includes('severe-speeding'));
  assert.ok(rig().at(ONE_WAY_X - LANE, -80, 0).to(ONE_WAY_X - LANE, -40, 30).log.includes('wrong-way'));
  assert.ok(rig().at(-80, G + 8.5, Math.PI / 2).to(-40, G + 8.5, 20).log.includes('sidewalk-driving'));
  const c = RED_CURBS.find(q => q.axis === 'h' && q.side > 0), z = c.c + 4.6;
  assert.deepEqual(rig().at(c.from + 5, z, Math.PI / 2).to(c.from + 8, z, 10).wait(6).log, ['red-curb-parking']);
  const crash = rig().at(-90, G + LANE, Math.PI / 2); crash.rules.collision(-90, G + LANE);
  assert.deepEqual(crash.to(-40, G + LANE, 30).log, ['hit-and-run']);
  const stay = rig().at(-90, G + LANE, Math.PI / 2); stay.rules.collision(-90, G + LANE);
  assert.deepEqual(stay.wait(3).to(-40, G + LANE, 30).log, []);
});
