import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laneList, exitsAt, turnPath, uTurnPath, along, laneVec, nextJunction } from '../assets/js/game/routes.js';
import { roadInfo, laneDir, LINES, G, ONE_WAY_X } from '../assets/js/game/layout.js';

const lanes = laneList();
const legal = (x, z, h) => {
  const i = roadInfo(x, z);
  if (i.type === 'intersection') return true;
  if (i.type !== 'road') return false;
  const v = i.axis === 'v' ? Math.cos(h) : Math.sin(h);
  if (i.axis === 'v' && i.c === ONE_WAY_X) return v < 0;
  return Math.sign(v) === laneDir(i.axis, i.off);
};

test('every lane runs in its legal direction and always has a way out of each junction', () => {
  for (const lane of lanes) {
    const [dx, dz] = laneVec(lane), h = Math.atan2(dx, dz);
    const at = lane.dir * (-G / 2);
    assert.ok(legal(lane.axis === 'v' ? lane.pos : at, lane.axis === 'v' ? at : lane.pos, h), `${lane.axis}${lane.pos}`);
    for (const j of LINES) assert.ok(exitsAt(lanes, lane, j).length || (j - lane.dir * G) * lane.dir < -2 * G, `${lane.axis}${lane.pos} at ${j}`);
  }
});

test('turns start and finish on the lane centre, heading the legal way', () => {
  let turns = 0;
  for (const lane of lanes) for (const j of LINES) {
    if (Math.abs(j - lane.dir * G) > 2 * G && lane.c !== 0) continue; // nothing arrives from outside the grid
    for (const e of exitsAt(lanes, lane, j)) {
      if (e.turn === 'straight') continue;
      const path = turnPath(lane, j, e.lane), a = along(path, 0), b = along(path, 1);
      const [dx, dz] = laneVec(lane), [ex, ez] = laneVec(e.lane);
      assert.ok(Math.abs(Math.sin(a.h) - dx) < 1e-6 && Math.abs(Math.cos(a.h) - dz) < 1e-6);
      assert.ok(Math.abs(Math.sin(b.h) - ex) < 1e-6 && Math.abs(Math.cos(b.h) - ez) < 1e-6);
      assert.ok(legal(b.x, b.z, b.h), `${lane.axis}${lane.pos}→${e.lane.axis}${e.lane.pos}`);
      const left = Math.sin(b.h - a.h) > 0; // same sign convention as rules.js: a left turn increases the heading
      assert.equal(left, e.turn === 'left');
      turns++;
    }
  }
  assert.ok(turns > 100);
});

test('connector ends turn back into the opposite lane', () => {
  for (const lane of lanes.filter(l => l.c === 0)) {
    const back = lanes.find(l => l.axis === lane.axis && l.c === 0 && l.dir === -lane.dir);
    const p = uTurnPath(lane, back), b = along(p, 1);
    assert.ok(legal(b.x, b.z, b.h));
    assert.equal(nextJunction(back, p.s1), lane.dir * 2 * G);
  }
});
