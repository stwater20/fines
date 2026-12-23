// Map layout and spatial queries: pure numbers, no three.js, so the rules can be tested in Node.
import { mountainRoad, TUBE, LINK, JUNCTION } from './hsuehshan.js';
import { DISTRICTS, FREEWAY, CONNECTOR, G, streetName, districtAt } from './streets.js';

export { DISTRICTS };

export { G };                   // block size (streets.js)
export const HALF = 6;          // road half width (one lane each way, 6m wide)
export const SW = 4;            // sidewalk width
export const LINES = [-2 * G, -G, 0, G, 2 * G];
export const CITY = 2 * G + HALF;   // road extent
export const RING_IN = CITY + 48, RING_LANE_OUT = RING_IN + 9, RING_OUT = RING_IN + 12, RING = RING_IN + 6;
export const ONE_WAY_X = G;     // vertical one-way road, northbound (-z) only
export const CYCLE = 33;
/*
 * Intersection mouth, in metres from the junction centre along each approach (道路交通標誌標線號誌設置規則):
 *   HOOK0–HOOK1  機慢車左轉待轉區 (§191): in the cross street, front edge outside the crossing road, ≥ 0.5 m before the crosswalk
 *   CW0–CW1      枕木紋行人穿越道線 (§185): 3–5 m from the crossing road's edge, 40 cm bars
 *   STOP         停止線 (§170): 40 cm wide, 2–3 m clear of the crosswalk
 *   STOP–BOX1    機慢車停等區 (§174-2): 2.5–6 m deep, behind the stop line; cars wait behind BOX1
 */
export const HOOK0 = HALF + 0.3, HOOK1 = HALF + 2.9, CW0 = HALF + 3.4, CW1 = HALF + 6.4, STOP = CW1 + 2.2, BOX1 = STOP + 4;

export function nearestLine(v) { return Math.max(-2 * G, Math.min(2 * G, Math.round(v / G) * G)); }

/* ------------------------------------------------------------------ intersections */
export const intersections = [];
for (const cx of LINES) for (const cz of LINES) {
  const ax = Math.abs(cx), az = Math.abs(cz);
  let type = 'none', minor = null;
  if ((ax <= G && az <= G) || (cx === 0 && az === 2 * G) || (cz === 0 && ax === 2 * G)) type = 'signal';
  else if (ax === 2 * G && az === G) { type = 'stop'; minor = 'h'; }
  else if (az === 2 * G && ax === G) { type = 'stop'; minor = 'v'; }
  intersections.push({ cx, cz, type, minor, offset: ((cx + cz) / G * 7 + 100) % CYCLE, housings: [] });
}
const ixMap = new Map(intersections.map(i => [i.cx + ',' + i.cz, i]));
export const getIx = (cx, cz) => ixMap.get(cx + ',' + cz);

export function lightFor(ix, axis, t) {
  const p = ((t + ix.offset) % CYCLE + CYCLE) % CYCLE;
  if (axis === 'v') return p < 12 ? 'g' : p < 15 ? 'y' : 'r';
  return p < 16.5 ? 'r' : p < 28.5 ? 'g' : p < 31.5 ? 'y' : 'r';
}
/** seconds until the light shown by lightFor() changes colour (red: until it turns green) */
export function lightLeft(ix, axis, t) {
  const p = ((t + ix.offset) % CYCLE + CYCLE) % CYCLE;
  if (axis === 'v') return p < 12 ? 12 - p : p < 15 ? 15 - p : CYCLE - p;
  return p < 16.5 ? 16.5 - p : p < 28.5 ? 28.5 - p : p < 31.5 ? 31.5 - p : CYCLE - p + 16.5;
}

/* ------------------------------------------------------------------ queries */
export function laneDir(axis, off) { return axis === 'v' ? (off > 0 ? -1 : 1) : (off > 0 ? 1 : -1); }

export function roadInfo(x, z) {
  if (x >= JUNCTION) {
    const route = mountainRoad(x, z);
    if (route) return route;
  }
  const ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az);
  if (m >= RING_IN && m <= RING_OUT) {
    let dir;
    if (az >= ax) dir = z < 0 ? [-1, 0] : [1, 0];
    else dir = x < 0 ? [0, 1] : [0, -1];
    return { type: 'ring', shoulder: m > RING_LANE_OUT, dir };
  }
  if (ax <= CITY + SW && az <= CITY + SW) {
    const cx = nearestLine(x), cz = nearestLine(z), dx = x - cx, dz = z - cz;
    const roadX = Math.abs(dx) <= HALF && (az <= CITY || !cx), roadZ = Math.abs(dz) <= HALF && (ax <= CITY || !cz); // the two centre roads run on to the freeway
    if (roadX && roadZ) return { type: 'intersection', cx, cz, ix: getIx(cx, cz) };
    if (roadX) return { type: 'road', axis: 'v', c: cx, off: dx, ...(az > CITY && { spur: true }) };
    if (roadZ) return { type: 'road', axis: 'h', c: cz, off: dz, ...(ax > CITY && { spur: true }) };
    if (Math.abs(dx) <= HALF + SW || Math.abs(dz) <= HALF + SW) return { type: 'sidewalk' };
    return { type: 'block' };
  }
  if (ax <= HALF && az < RING_IN) return { type: 'road', axis: 'v', c: 0, off: x, spur: true };
  if (az <= HALF && ax < RING_IN) return { type: 'road', axis: 'h', c: 0, off: z, spur: true };
  return { type: 'offroad' };
}

const RING_ZONE = { id: 'ring', name: '國道1號', en: 'FREEWAY NO.1', limit: 100, min: 60, highway: true };
const CITY_ZONE = { id: 'city', name: '晴空市', en: 'QINGKONG CITY', limit: 50 };
const SUBURB_ZONE = { id: 'suburb', name: '郊外丘陵', en: 'OUTSKIRTS', limit: 60 };
const ZONES = new Map(DISTRICTS.map(d => [d.id, { id: d.id, name: d.name, en: d.en, limit: d.limit }]));

/** { id, name, en, limit, min?, highway? } — districts from streets.js, then city / suburb fallbacks */
export function zoneAt(x, z) {
  const info = roadInfo(x, z);
  if (info.mountain) return info.inside ? TUBE : LINK;
  if (info.type === 'ring') return RING_ZONE;
  const d = districtAt(x, z);
  if (d) return ZONES.get(d.id);
  if (Math.abs(x) <= CITY + SW && Math.abs(z) <= CITY + SW) return CITY_ZONE;
  return SUBURB_ZONE;
}

/**
 * Street name at a point: { zh, en } or null when not on a road (sidewalk, lot, off-road).
 * Freeway → 國道1號 晴空環線, connectors → 國道聯絡道 (shared constant objects: do not mutate).
 * Inside an intersection:
 *   - with a heading h (radians, forward = (sin h, cos h), as player.h) → the road being driven along;
 *   - without h → null, so a HUD that keeps the last name on null does not flicker at every junction;
 *   - with opts.cross → the crossing label "A × B" (e.g. 中山北路 × 民生路) with `cross: true`.
 * Where only one of the two roads has a name (a T at the grid edge) that name is returned.
 */
export function roadNameAt(x, z, h, opts) {
  const info = roadInfo(x, z);
  if (info.mountain) return info.inside ? { zh: TUBE.name, en: TUBE.en }
    : { zh: z > 0 ? '往頭城' : '往晴空市', en: LINK.en };
  if (info.type === 'ring') return FREEWAY;
  if (info.type === 'road') return info.spur ? CONNECTOR : streetName(info.axis, info.c, info.axis === 'v' ? z : x);
  if (info.type === 'intersection') {
    const v = streetName('v', info.cx, z), hz = streetName('h', info.cz, x);
    if (!v || !hz) return v || hz;
    if (typeof h === 'number' && isFinite(h)) return Math.abs(Math.sin(h)) > Math.abs(Math.cos(h)) ? hz : v;
    if (opts && opts.cross) return { zh: `${v.zh} × ${hz.zh}`, en: `${v.en} & ${hz.en}`, cross: true };
    return null;
  }
  return null;
}

/* ------------------------------------------------------------------ junction paint (rectangles are [x0, x1, z0, z1]) */
/** travel direction of an approach: N = moving −z */
export const APPROACH = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
export const oneWayIx = (ix) => ix.cx === ONE_WAY_X;
export const rectOf = (p, q) => [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])];
export const inRect = ([x0, x1, z0, z1], x, z, m = 0) => x >= x0 - m && x <= x1 + m && z >= z0 - m && z <= z1 + m;

/** crosswalk at mouth n / s / e / w of a junction. People crossing a vertical road walk along x, on the horizontal green. */
export function crosswalkRect(ix, side) {
  const { cx, cz } = ix;
  if (side === 'n') return [cx - HALF, cx + HALF, cz - CW1, cz - CW0];
  if (side === 's') return [cx - HALF, cx + HALF, cz + CW0, cz + CW1];
  if (side === 'w') return [cx - CW1, cx - CW0, cz - HALF, cz + HALF];
  return [cx + CW0, cx + CW1, cz - HALF, cz + HALF];
}
/** 機慢車停等區 behind the stop line of an approach */
export function scooterBoxRect(ix, approach) {
  const [dx, dz] = APPROACH[approach], rx = -dz, rz = dx;
  const P = (along, lat) => [ix.cx - dx * along + rx * lat, ix.cz - dz * along + rz * lat];
  return rectOf(P(STOP, oneWayIx(ix) && dz !== 0 ? -HALF : 0), P(BOX1, HALF));
}
/**
 * 機慢車左轉待轉區 for riders arriving on `approach`: right-front of the approach, in the cross street just
 * before its crosswalk. Riders wait facing (hx, hz), the way they are turning. null where the turn would
 * run the wrong way down the one-way street.
 */
export function hookBox(ix, approach) {
  if (ix.type !== 'signal') return null;
  const [dx, dz] = APPROACH[approach], rx = -dz, rz = dx, hx = -rx, hz = -rz;
  if (oneWayIx(ix) && (hz > 0 || dz > 0)) return null;
  const H = (along, lat) => [ix.cx + rx * along + dx * lat, ix.cz + rz * along + dz * lat];
  return { ix, approach, rect: rectOf(H(HOOK0, 2.2), H(HOOK1, 5.4)), hx, hz, axis: hz !== 0 ? 'v' : 'h', at: H((HOOK0 + HOOK1) / 2, 3.8) };
}
/** does the road network reach the junction from the side vehicles on this approach come from? */
export function hasApproach(ix, approach) {
  const [dx, dz] = APPROACH[approach];
  return roadInfo(ix.cx - dx * 20, ix.cz - dz * 20).type === 'road' && !(oneWayIx(ix) && approach === 'S');
}
/** approach letter of a heading (radians, forward = (sin h, cos h)) */
export const approachOf = (h) => (Math.abs(Math.sin(h)) > Math.abs(Math.cos(h)) ? (Math.sin(h) > 0 ? 'E' : 'W') : (Math.cos(h) > 0 ? 'S' : 'N'));

/** red curbs: the middle 34 m of these block sides [axis, road, side, block start] */
export const curbSpan = (start) => [start + G / 2 - 17, start + G / 2 + 17];
export const RED_CURBS = [
  ['h', G, 1, -G], ['h', -G, -1, G], ['v', -G, 1, G], ['v', 2 * G, -1, -G], ['h', 0, 1, G],
  ['v', 0, -1, G], ['h', -2 * G, 1, -G], ['v', -2 * G, 1, -G],
].map(([axis, c, side, start]) => { const [from, to] = curbSpan(start); return { axis, c, side, from, to }; });
