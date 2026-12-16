import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BORE, HALF_BORE, SPOT, RETURN, PORTAL, EXIT, PLAZA, JUNCTION, CRUISE,
  mountainRoad, leadPose, TunnelTrip
} from '../assets/js/game/hsuehshan.js';
import { ACHIEVEMENTS, defaultStats } from '../assets/js/game/progress.js';

function tick(trip, x, z = SPOT.z, changes = {}, gap = 50, wanted = 0) {
  const p = { x, z, role: 'car', vx: Math.sign(z) * CRUISE, kmh: CRUISE * 3.6, belt: true, ...changes };
  return trip.advance(p, mountainRoad(x, z) || { type: 'offroad' }, wanted, gap);
}

test('only the two carriageways are part of the route, with opposite travel directions', () => {
  for (const dir of [1, -1]) {
    assert.equal(mountainRoad(JUNCTION - 1, dir * BORE), null);
    assert.equal(mountainRoad(PLAZA + 13, dir * BORE), null);
    assert.equal(mountainRoad(PORTAL, dir * (BORE + HALF_BORE + 1)), null);
    assert.equal(mountainRoad(PORTAL, 0), null);
    assert.deepEqual(mountainRoad(PORTAL, dir * BORE).dir, [dir, 0]);
    assert.equal(mountainRoad(EXIT, dir * BORE).inside, true);
    assert.equal(mountainRoad(EXIT + 1, dir * BORE).inside, false);
  }
});

test('both approaches count down, a safe crossing awards exactly once in either direction', () => {
  const trip = new TunnelTrip();
  const achievement = ACHIEVEMENTS.find(a => a.id === 'tunnel');
  const stats = defaultStats();
  assert.equal(achievement.check({ stats }), false);
  for (const { x, z } of [SPOT, RETURN]) {
    const dir = Math.sign(z);
    assert.deepEqual(tick(trip, x, z), { entering: true, dir, meters: 43 });
    for (let d = 0; d <= 300; d++) {
      const status = tick(trip, x + (43 + d) * dir, z, { kmh: d % 2 ? 70 : 90 });
      assert.equal(status.meters, 300 - d);
      assert.equal(status.warning, '');
    }
    const end = x + 344 * dir;
    assert.equal(tick(trip, end, z).result.mistake, '');
    stats.tunnelTrips++;
    assert.equal(achievement.check({ stats }), true);
    assert.equal(tick(trip, end + dir, z).result, null);
  }
});

test('belt, distraction, lane change, following distance, speed and direction affect the result', () => {
  for (const [changes, gap, pattern] of [
    [{ belt: false }, 60, /安全帶/], [{ phone: true }, 60, /手機/],
    [{ z: BORE + 2.45 }, 60, /變換車道/], [{ z: BORE }, 60, /變換車道/],
    [{}, 49.99, /車距/], [{ kmh: 69 }, 60, /70/], [{ kmh: 91 }, 60, /90/],
    [{ vx: -10 }, 60, /規定/], [{ drunk: 1 }, 60, /規定/]
  ]) {
    const trip = new TunnelTrip();
    tick(trip, PORTAL + 1);
    const warning = tick(trip, PORTAL + 50, SPOT.z, changes, gap).warning;
    assert.match(warning, pattern);
    tick(trip, EXIT - 1);
    assert.equal(tick(trip, EXIT + 1).result.mistake, warning);
  }
});

test('a partial trip, turn back, wrong-way entry or scooter cannot earn a crossing', () => {
  const trip = new TunnelTrip();
  tick(trip, PORTAL + 50);
  assert.equal(tick(trip, EXIT + 1).result, null);
  tick(trip, PORTAL);
  tick(trip, PORTAL - 1);
  assert.equal(tick(trip, EXIT + 1).result, null);
  tick(trip, PORTAL, SPOT.z, { vx: -5 });
  assert.equal(tick(trip, EXIT + 1).result, null);
  tick(trip, PORTAL);
  assert.equal(tick(trip, PORTAL + 20, 0), null);
  assert.equal(tick(trip, EXIT + 1).result, null);
  for (const role of ['walk', 'scooter']) {
    assert.equal(tick(trip, PORTAL, SPOT.z, { role }), null);
    assert.equal(tick(trip, EXIT + 1, SPOT.z, { role }), null);
  }
});

test('lead car holds its lane in the tube and joins the ring heading north', () => {
  assert.deepEqual(leadPose(EXIT, SPOT.z, 1), { x: EXIT, z: SPOT.z, h: Math.PI / 2 });
  assert.deepEqual(leadPose(PORTAL, RETURN.z, -1), { x: PORTAL, z: RETURN.z, h: -Math.PI / 2 });
  let prev = leadPose(JUNCTION + 5, RETURN.z, -1);
  for (let x = JUNCTION + 4; x > JUNCTION - 50; x--) {
    const next = leadPose(x, RETURN.z, -1);
    assert.ok(Math.hypot(next.x - prev.x, next.z - prev.z) <= 1.00001);
    prev = next;
  }
  assert.equal(prev.h, -Math.PI);
  assert.ok(prev.x < JUNCTION && prev.z < -30);
});
