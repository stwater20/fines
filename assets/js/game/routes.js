// Lanes of the street grid and the turns between them (pure geometry, tested in Node).
import { G, LINES, CITY, RING_IN, ONE_WAY_X } from './layout.js';

export const LANE = 3;          // lane centre, metres from the road's centre line
const MOUTH = 8;                // turns start and end this far from the junction centre (just inside the crosswalk)

/** every city lane: { axis, c: road line, pos: lane centre, dir: ±1 along the axis, range, curb: side of the kerb } */
export function laneList() {
  const lanes = [];
  for (const c of LINES) {
    if (c === ONE_WAY_X) lanes.push({ axis: 'v', c, pos: c + LANE, dir: -1 }, { axis: 'v', c, pos: c - LANE, dir: -1 });
    else lanes.push({ axis: 'v', c, pos: c + LANE, dir: -1 }, { axis: 'v', c, pos: c - LANE, dir: 1 });
    lanes.push({ axis: 'h', c, pos: c + LANE, dir: 1 }, { axis: 'h', c, pos: c - LANE, dir: -1 });
  }
  for (const l of lanes) { l.range = l.c === 0 ? RING_IN - 8 : CITY - 2; l.curb = Math.sign(l.pos - l.c); }
  return lanes;
}

/** unit vector of travel */
export const laneVec = (l) => (l.axis === 'v' ? [0, l.dir] : [l.dir, 0]);
/** next junction coordinate ahead of s, or null past the grid */
export function nextJunction(lane, s) {
  const j = lane.dir > 0 ? Math.ceil((s + 0.01) / G) * G : Math.floor((s - 0.01) / G) * G;
  return Math.abs(j) <= 2 * G ? j : null;
}

/**
 * Ways out of the junction at coordinate j for traffic on `lane`: [{ turn: 'straight' | 'left' | 'right', lane }].
 * Only legal lanes are returned: never against the one-way street, never off the end of a road.
 */
export function exitsAt(lanes, lane, j) {
  const [dx, dz] = laneVec(lane), out = [];
  if (Math.abs(j + lane.dir * G) <= 2 * G || lane.c === 0) out.push({ turn: 'straight', lane });
  for (const [turn, vx, vz] of [['right', -dz, dx], ['left', dz, -dx]]) {
    const axis = vz ? 'v' : 'h', dir = vz || vx;
    if (Math.abs(lane.c + dir * G) > 2 * G && j !== 0) continue; // the cross street ends here
    const same = lanes.filter(l => l.axis === axis && l.c === j && l.dir === dir);
    if (!same.length) continue;
    // two lanes the same way (one-way street): turn into the nearer one
    const side = (l) => (l.pos - l.c) * (axis === 'v' ? -dir : dir); // > 0 = right-hand lane
    same.sort((a, b) => (turn === 'right' ? side(b) - side(a) : side(a) - side(b)));
    out.push({ turn, lane: same[0] });
  }
  return out;
}

const point = (lane, s, lat) => (lane.axis === 'v' ? [lane.pos + lat, s] : [s, lane.pos + lat]);

/** quadratic Bézier from `lane` into `to` through the junction at j; lat / latTo are lateral offsets in each lane */
export function turnPath(lane, j, to, lat = 0, latTo = 0) {
  const s0 = j - lane.dir * MOUTH, s1 = lane.c + to.dir * MOUTH;
  const a = point(lane, s0, lat), b = point(to, s1, latTo);
  const c = lane.axis === 'v' ? [a[0], b[1]] : [b[0], a[1]]; // where the two lane lines cross
  return measure({ a, b, c, s0, s1, to });
}
/** U-turn at the end of a connector: half circle into the opposite lane */
export function uTurnPath(lane, to, lat = 0, latTo = 0) {
  const s0 = lane.dir * lane.range, a = point(lane, s0, lat), b = point(to, s0, latTo);
  const [dx, dz] = laneVec(lane), k = 4.2;
  return measure({ a, b, c: [a[0] + dx * k, a[1] + dz * k], c2: [b[0] + dx * k, b[1] + dz * k], s0, s1: s0, to });
}
/** point and heading at fraction u of a path */
export function along(path, u) {
  const { a, b, c, c2 } = path, v = 1 - u, P = [], D = [];
  for (let i = 0; i < 2; i++) {
    if (c2) {
      P[i] = v * v * v * a[i] + 3 * v * v * u * c[i] + 3 * v * u * u * c2[i] + u * u * u * b[i];
      D[i] = 3 * v * v * (c[i] - a[i]) + 6 * v * u * (c2[i] - c[i]) + 3 * u * u * (b[i] - c2[i]);
    } else {
      P[i] = v * v * a[i] + 2 * v * u * c[i] + u * u * b[i];
      D[i] = 2 * v * (c[i] - a[i]) + 2 * u * (b[i] - c[i]);
    }
  }
  return { x: P[0], z: P[1], h: Math.atan2(D[0], D[1]), rate: Math.hypot(D[0], D[1]) };
}
function measure(path) {
  let len = 0, p = along(path, 0);
  for (let k = 1; k <= 16; k++) { const q = along(path, k / 16); len += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
  path.len = len;
  return path;
}
