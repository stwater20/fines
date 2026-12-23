// The patrol car must reach the player along the streets, never through the blocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { streetPoint, streetRoute, steerPoint } from '../assets/js/game/chase.js';
import { RING, roadInfo } from '../assets/js/game/layout.js';

const length = (r) => r.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - r[i].x, p.z - r[i].z), 0);

test('routes follow the grid and are as short as the streets allow', () => {
  const r = streetRoute(-60, 103, 60, -103);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].x === r[i - 1].x || r[i].z === r[i - 1].z, 'every leg runs along a street');
  assert.equal(length(r), 120 + 200);
  assert.deepEqual(streetRoute(10, 3, 80, -3).map(p => [p.x, p.z]), [[10, 0], [80, 0]], 'same street: straight on');
});

test('the freeway ring is reached through a connector', () => {
  const r = streetRoute(3, 150, 120, RING);
  assert.deepEqual(r.map(p => [p.x, p.z]), [[0, 150], [0, 200], [0, RING], [120, RING]]);
});

test('turning round costs extra, so the car keeps going when both ways are about as long', () => {
  const east = streetRoute(48, 100, 48, 0, Math.PI / 2), west = streetRoute(52, 100, 52, 0, -Math.PI / 2);
  assert.equal(east[1].x, 100); assert.equal(west[1].x, 0);
});

test('a car steered along the route stays on the road and arrives', () => {
  // same steering limits as updatePolice() in main.js
  const drive = (P, tx, tz) => {
    const dt = 1 / 60; let off = 0, n = 0;
    for (; n < 60 * 40 && Math.hypot(tx - P.x, tz - P.z) > 14; n++) {
      const s = steerPoint(streetRoute(P.x, P.z, tx, tz, P.h), P.v), want0 = Math.min(30, s.max);
      const d = Math.atan2(s.x - P.x, s.z - P.z) - P.h, dh = Math.atan2(Math.sin(d), Math.cos(d));
      const want = Math.abs(dh) > 1.2 ? Math.min(want0, 6) : want0;
      P.h += Math.max(-1.8 * dt, Math.min(1.8 * dt, dh * 2.6 * dt));
      P.v += Math.sign(want - P.v) * Math.min(Math.abs(want - P.v), (want > P.v ? 11 : 26) * dt);
      P.x += Math.sin(P.h) * P.v * dt; P.z += Math.cos(P.h) * P.v * dt;
      if (!['road', 'intersection', 'ring'].includes(roadInfo(P.x, P.z).type)) off++;
    }
    return { seconds: n / 60, off: off / n };
  };
  const Q = Math.PI / 2;
  for (const [x, z, h, tx, tz] of [[-180, 103, Q, -97, 10], [-60, 103, Q, 60, -103], [-50, 103, Q, 150, -3], [3, 150, Math.PI, -97, -150], [50, 97, -Q, 160, 103], [-3, 120, 0, 120, 258]]) {
    const r = drive({ x, z, h, v: 15 }, tx, tz);
    assert.ok(r.seconds < 25, `${x},${z} → ${tx},${tz} took ${r.seconds.toFixed(1)} s`);
    assert.ok(r.off < 0.08, `${x},${z} → ${tx},${tz} left the road ${(r.off * 100).toFixed(0)}% of the time`);
  }
});
