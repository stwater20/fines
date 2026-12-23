// The patrol car's way through the streets: shortest route on the street graph and a point to steer at. No three.js,
// so it is tested in Node (tools/chase.test.mjs).
import { G, LINES, RING } from './layout.js';

const LANE = 3, CORNER = 9;    // lane offset (m) · speed through a corner (m/s)

/* junctions of the city grid, the four freeway connectors and the ring with its corners */
const nodes = [], edges = [], at = new Map();
const node = (x, z) => { const k = x + ',' + z; if (!at.has(k)) { at.set(k, nodes.length); nodes.push({ x, z, out: [] }); } return at.get(k); };
function link(a, b, city) {
  const A = nodes[a], B = nodes[b], len = Math.abs(A.x - B.x) + Math.abs(A.z - B.z);
  edges.push({ a, b, city }); A.out.push([b, len]); B.out.push([a, len]);
}
for (const u of LINES) for (const v of LINES) {
  if (v < 2 * G) { link(node(u, v), node(u, v + G), true); link(node(v, u), node(v + G, u), true); }
}
for (const s of [-1, 1]) {
  link(node(s * 2 * G, 0), node(s * RING, 0), true); link(node(0, s * 2 * G), node(0, s * RING), true);
  for (const q of [-1, 1]) { link(node(s * RING, 0), node(s * RING, q * RING), false); link(node(0, s * RING), node(q * RING, s * RING), false); }
}

/** the closest street: { e: edge, x, z: point on its centre line, d: distance to it } */
export function streetPoint(x, z) {
  let best = null;
  for (const e of edges) {
    const A = nodes[e.a], B = nodes[e.b];
    const px = Math.max(Math.min(A.x, B.x), Math.min(Math.max(A.x, B.x), x)), pz = Math.max(Math.min(A.z, B.z), Math.min(Math.max(A.z, B.z), z));
    const d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { e, x: px, z: pz, d };
  }
  return best;
}

/**
 * Shortest way along the streets from (x, z) to (tx, tz): centre-line points [{ x, z, city }], `city` telling whether
 * the leg that ends there has two-way lanes. With a heading h, turning round costs extra.
 */
export function streetRoute(x, z, tx, tz, h = null) {
  const s = streetPoint(x, z), t = streetPoint(tx, tz), end = { x: t.x, z: t.z, city: t.e.city };
  const back = (px, pz) => (h !== null && (px - s.x) * Math.sin(h) + (pz - s.z) * Math.cos(h) < -4 ? 45 : 0);
  if (s.e === t.e) return [{ x: s.x, z: s.z, city: s.e.city }, end];
  const cost = nodes.map(() => Infinity), from = nodes.map(() => -1), done = nodes.map(() => false);
  for (const n of [s.e.a, s.e.b]) cost[n] = Math.abs(nodes[n].x - s.x) + Math.abs(nodes[n].z - s.z) + back(nodes[n].x, nodes[n].z);
  const tail = (n) => (n === t.e.a || n === t.e.b ? Math.abs(nodes[n].x - t.x) + Math.abs(nodes[n].z - t.z) : Infinity);
  let last = -1, total = Infinity;
  for (;;) {
    let n = -1;
    for (let k = 0; k < nodes.length; k++) if (!done[k] && cost[k] < (n < 0 ? Infinity : cost[n])) n = k;
    if (n < 0 || cost[n] >= total) break;
    done[n] = true;
    if (cost[n] + tail(n) < total) { total = cost[n] + tail(n); last = n; }
    for (const [m, len] of nodes[n].out) if (cost[n] + len < cost[m]) { cost[m] = cost[n] + len; from[m] = n; }
  }
  const way = [end];
  for (let n = last; n >= 0; n = from[n]) way.unshift({ x: nodes[n].x, z: nodes[n].z, city: Math.max(Math.abs(nodes[n].x), Math.abs(nodes[n].z)) < RING });
  way.unshift({ x: s.x, z: s.z, city: s.e.city });
  return way.filter((p, i) => !i || Math.hypot(p.x - way[i - 1].x, p.z - way[i - 1].z) > 0.5);
}

/**
 * Where to steer on that route: a point `v`-dependent metres ahead in the right-hand lane, the speed that still makes
 * the next corner, and whether the rest of the route is one straight line.
 */
export function steerPoint(route, v) {
  let left = Math.max(8, Math.min(15, v * 0.55)), x = route[0].x, z = route[0].z, ux = 0, uz = 0, lane = 0;
  let max = Infinity, gone = 0, straight = true;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i], len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    if (left > 0) { const k = Math.min(left, len); x = a.x + dx * k; z = a.z + dz * k; left -= k; ux = dx; uz = dz; lane = b.city && a.city ? LANE : 0; }
    gone += len;
    const c = route[i + 1];
    if (c && Math.abs(dx * (c.z - b.z) - dz * (c.x - b.x)) > 0.5) { straight = false; max = Math.min(max, Math.sqrt(CORNER * CORNER + 24 * Math.max(0, gone - 10))); }
  }
  return { x: x - uz * lane, z: z + ux * lane, max, straight };
}
