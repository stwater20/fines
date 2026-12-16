// City layout, static scenery, traffic signals and spatial queries
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, outline, canvasTex, FONT, OUTLINE } from './toon.js';
import { box as kbox, hull, cyl, hipRoof, frame, instancedTiles } from './kit.js';
import { RoadSigns } from './roadsigns.js';
import { SignalFaces, BLANK, STAND, WALK_A, WALK_B } from './signals.js';
import { makeBatches } from './batches.js';
import { house, lotBuilding, arcadeRow, betel, signalTower } from './city.js';
import { buildOldStreet } from './oldstreet.js';
import { buildTunnel } from './tunnel.js';
import { mountainRoad, TUBE, LINK, JUNCTION } from './hsuehshan.js';
import { Knock } from './knock.js';
import { buildFreeway, buildCitySigns, armPlate } from './signage.js';
import { DISTRICTS, FREEWAY, CONNECTOR, G, streetName, districtAt } from './streets.js';
import { ST } from '../sectools-data.js';

export { DISTRICTS };

export { G };                   // block size (streets.js)
export const HALF = 6;          // road half width (one lane each way, 6m wide)
export const SW = 4;            // sidewalk width
export const LINES = [-2 * G, -G, 0, G, 2 * G];
export const CITY = 2 * G + HALF;   // road extent
export const RING_IN = CITY + 48, RING_LANE_OUT = RING_IN + 9, RING_OUT = RING_IN + 12, RING = RING_IN + 6;
export const ONE_WAY_X = G;     // vertical one-way road, northbound (-z) only
/** key of the block whose north-west corner is grid line (i·G, j·G) */
const K = (i, j) => i * G + ',' + j * G;
export const CYCLE = 33;
/*
 * Intersection mouth, in metres from the junction centre along each approach (道路交通標誌標線號誌設置規則):
 *   HOOK0–HOOK1  機慢車左轉待轉區 (§191): in the cross street, front edge outside the crossing road, ≥ 0.5 m before the crosswalk
 *   CW0–CW1      枕木紋行人穿越道線 (§185): 3–5 m from the crossing road's edge, 40 cm bars
 *   STOP         停止線 (§170): 40 cm wide, 2–3 m clear of the crosswalk
 *   STOP–BOX1    機慢車停等區 (§174-2): 2.5–6 m deep, behind the stop line; cars wait behind BOX1
 */
export const HOOK0 = HALF + 0.3, HOOK1 = HALF + 2.9, CW0 = HALF + 3.4, CW1 = HALF + 6.4, STOP = CW1 + 2.2, BOX1 = STOP + 4;

const ROAD_C = 0x506080, SIDE_C = 0xf2e5c6, GRASS_C = 0x90d98a;

function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const R = rand(20261208);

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
    const roadX = Math.abs(dx) <= HALF && az <= CITY, roadZ = Math.abs(dz) <= HALF && ax <= CITY;
    if (roadX && roadZ) return { type: 'intersection', cx, cz, ix: getIx(cx, cz) };
    if (roadX) return { type: 'road', axis: 'v', c: cx, off: dx };
    if (roadZ) return { type: 'road', axis: 'h', c: cz, off: dz };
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

/* ------------------------------------------------------------------ build */
export function buildWorld(scene, { walking = false } = {}) {
  const colliders = { boxes: [], circles: [] };
  const crosswalks = [];
  const redCurbs = [];
  const world = { colliders, crosswalks, redCurbs, intersections, trees: [], scooterBoxes: [], cameras: [], nightMats: [], nightLights: [], landmarks: [] };
  const B = makeBatches(R), S = new RoadSigns(); // merged scenery batches + road-sign atlas
  B.colliders = colliders;   // B.prop() registers knockable props' colliders here
  B.extraGeos.push(S.geo);   // sign faces on knockable posts live in the road-sign geo

  // sky + fog
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3b76d6) }, mid: { value: new THREE.Color(0x8cc6ff) }, hor: { value: new THREE.Color(0xffe4cf) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP;
      void main(){ float h = max(vP.y, 0.0);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.7, h));
        if (vP.y < 0.0) c = hor;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);
  world.sky = sky;
  scene.fog = new THREE.Fog(0xd8e6f2, 175, 850);

  // sun disk (bloom)
  const sun = new THREE.Mesh(new THREE.CircleGeometry(36, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 2.4), fog: false }));
  sun.position.set(-500, 260, -520);
  sun.lookAt(0, 0, 0);
  scene.add(sun);
  world.sunDisk = sun;

  // ground
  // 切成小格並略低於路面：單一 2400 m 大三角形在部分 GPU 上深度內插不準，會蓋過路面（橫向手機路面變草綠）
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 24, 24), toon(GRASS_C));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  scene.add(ground);

  /* roads */
  const roadGeos = [];
  const plane = (arr, x0, z0, x1, z1, y = 0) => {
    const g = new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0));
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    arr.push(g);
  };
  for (const c of LINES) {
    plane(roadGeos, c - HALF, -CITY, c + HALF, CITY, 0.03);
    plane(roadGeos, -CITY, c - HALF, CITY, c + HALF, 0.03);
  }
  // spurs
  plane(roadGeos, -HALF, -RING_IN, HALF, -CITY, 0.03);
  plane(roadGeos, -HALF, CITY, HALF, RING_IN, 0.03);
  plane(roadGeos, -RING_IN, -HALF, -CITY, HALF, 0.03);
  plane(roadGeos, CITY, -HALF, RING_IN, HALF, 0.03);
  // ring
  plane(roadGeos, -RING_OUT, -RING_OUT, RING_OUT, -RING_IN, 0.03);
  plane(roadGeos, -RING_OUT, RING_IN, RING_OUT, RING_OUT, 0.03);
  plane(roadGeos, -RING_OUT, -RING_IN, -RING_IN, RING_IN, 0.03);
  plane(roadGeos, RING_IN, -RING_IN, RING_OUT, RING_IN, 0.03);
  const roads = new THREE.Mesh(mergeGeometries(roadGeos), toon(ROAD_C));
  roads.receiveShadow = true;
  scene.add(roads);

  /* markings */
  const white = [], yellow = [], red = [];
  const Y = 0.06;
  const dashes = (arr, axis, c, from, to, w = 0.14, len = 4, gap = 6) => { // 10 cm lines drawn 14 cm so they don't shimmer
    for (let s = from; s + len <= to; s += len + gap) {
      if (axis === 'v') plane(arr, c - w / 2, s, c + w / 2, s + len, Y);
      else plane(arr, s, c - w / 2, s + len, c + w / 2, Y);
    }
  };
  const solid = (arr, axis, c, from, to, w = 0.18) => {
    if (axis === 'v') plane(arr, c - w / 2, from, c + w / 2, to, Y);
    else plane(arr, from, c - w / 2, to, c + w / 2, Y);
  };
  const segs = (extra) => {
    const out = [];
    for (let k = 0; k < LINES.length - 1; k++) out.push([LINES[k] + CW1 + 0.4, LINES[k + 1] - CW1 - 0.4]);
    return extra ? out.concat(extra) : out;
  };
  for (const c of LINES) {
    for (const axis of ['v', 'h']) {
      const spurSegs = c === 0 ? [[-RING_IN, -CITY - 0.5], [CITY + 0.5, RING_IN]] : null;
      for (const [a, b] of segs(spurSegs)) {
        if (c === 0) { solid(yellow, axis, c - 0.14, a, b, 0.14); solid(yellow, axis, c + 0.14, a, b, 0.14); } // equal line and gap
        else if (axis === 'v' && c === ONE_WAY_X) dashes(white, axis, c, a, b);
        else dashes(yellow, axis, c, a, b);
        solid(white, axis, c - HALF + 0.4, a, b, 0.15);
        solid(white, axis, c + HALF - 0.4, a, b, 0.15);
      }
    }
  }

  // ring markings
  const ringSide = (fn) => {
    // top & bottom: horizontal lines, left & right: vertical
    fn('h', -1); fn('h', 1); fn('v', -1); fn('v', 1);
  };
  ringSide((axis, s) => {
    const base = s * RING; // centre line coordinate of this side
    const lane = (o) => s * (RING_IN + o);
    if (axis === 'h') {
      solid(white, 'h', lane(0.4), -RING_IN, RING_IN, 0.18);
      dashes(white, 'h', lane(4.5), -RING_IN, RING_IN);
      solid(white, 'h', lane(9), -RING_IN, RING_IN, 0.2); // 路面邊線 between the lanes and the shoulder
    } else {
      solid(white, 'v', lane(0.4), -RING_IN, RING_IN, 0.18);
      dashes(white, 'v', lane(4.5), -RING_IN, RING_IN);
      solid(white, 'v', lane(9), -RING_IN, RING_IN, 0.2);
    }
    void base;
  });

  // crosswalks + stop lines
  const addCrosswalk = (ix, side) => {
    // side: 'n','s','e','w' — mouth of the intersection
    const { cx, cz } = ix;
    const n0 = CW0, n1 = CW1;
    let rect, walkAxis;
    if (side === 'n') { rect = [cx - HALF, cx + HALF, cz - n1, cz - n0]; walkAxis = 'x'; }
    if (side === 's') { rect = [cx - HALF, cx + HALF, cz + n0, cz + n1]; walkAxis = 'x'; }
    if (side === 'w') { rect = [cx - n1, cx - n0, cz - HALF, cz + HALF]; walkAxis = 'z'; }
    if (side === 'e') { rect = [cx + n0, cx + n1, cz - HALF, cz + HALF]; walkAxis = 'z'; }
    const [a0, a1] = walkAxis === 'x' ? [rect[0], rect[1]] : [rect[2], rect[3]];
    const n = Math.floor((a1 - a0 - 0.8 - 0.4) / 1.0) + 1, start = a0 + (a1 - a0 - (n - 1) * 1.0 - 0.4) / 2;
    for (let k = 0; k < n; k++) {
      const u = start + k * 1.0;
      if (walkAxis === 'x') plane(white, u, rect[2], u + 0.4, rect[3], Y); else plane(white, rect[0], u, rect[1], u + 0.4, Y);
    }
    // peds crossing a vertical road walk along x -> allowed when horizontal traffic is green
    crosswalks.push({ id: crosswalks.length, ix, side, rect, walkAxis, pedAxis: walkAxis === 'x' ? 'h' : 'v', signal: ix.type === 'signal' });
  };
  const SIG = new SignalFaces();
  world.pedHeads = [];
  const PED_POLE = 0x6f7894, SIG_BOX = 0x24452f; // 號誌燈箱連同罩簷全箱漆深綠色 (§199)
  /** 行人專用號誌 at both ends of a crosswalk, each facing the far kerb: 站立 red over 行走 green, countdown beside */
  const pedSignals = (cw) => {
    const [x0, x1, z0, z1] = cw.rect, ix = cw.ix;
    const ends = [];
    if (cw.walkAxis === 'x') {
      const z = Math.abs(z0 - ix.cz) > Math.abs(z1 - ix.cz) ? z0 - 0.35 : z1 + 0.35; // outer edge of the bars
      ends.push([x0 - 0.7, z, Math.PI / 2], [x1 + 0.7, z, -Math.PI / 2]);
    } else {
      const x = Math.abs(x0 - ix.cx) > Math.abs(x1 - ix.cx) ? x0 - 0.35 : x1 + 0.35;
      ends.push([x, z0 - 0.7, 0], [x, z1 + 0.7, Math.PI]);
    }
    for (const [x, z, ry] of ends) {
      cyl(B.solid, x, 0, z, 0.07, 0.07, 3.35, 6, PED_POLE);
      colliders.circles.push({ x, z, r: 0.25, kind: 'pole' });
      const T = frame(x, 2.95, z, ry);
      const c = T(0, 0, 0.08);
      kbox(B.solid, c[0], c[1], c[2], 0.96, 1.08, 0.26, SIG_BOX, ry);
      hull(B.outline, c[0], c[1], c[2], 0.96, 1.08, 0.26, 0.04, ry);
      const head = { ix, axis: cw.pedAxis };
      head.red = SIG.lens(T(0.2, 0.25, 0.215), ry, 0.44);
      head.green = SIG.lens(T(0.2, -0.25, 0.215), ry, 0.44);
      head.d10 = SIG.digit(T(-0.33, 0, 0.215), ry, 0.19, 0.3);
      head.d1 = SIG.digit(T(-0.13, 0, 0.215), ry, 0.19, 0.3);
      world.pedHeads.push(head);
    }
  };
  const textDecals = [];
  const decal = (text, x, z, dx, dz, size = 3, col = '#ffffff', stretch = 1) => textDecals.push({ text, x, z, dx, dz, size, col, stretch }); // text top points along (dx, dz)
  const rectOutline = (arr, x0, z0, x1, z1, w = 0.16) => {
    plane(arr, x0, z0, x1, z0 + w, Y); plane(arr, x0, z1 - w, x1, z1, Y);
    plane(arr, x0, z0, x0 + w, z1, Y); plane(arr, x1 - w, z0, x1, z1, Y);
  };
  const APPROACH = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  const oneWayIx = (ix) => ix.cx === ONE_WAY_X;
  const rectOf = (p, q) => [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])];
  const stopLine = (ix, approach) => {
    // approach: travel direction of vehicles: 'N' (moving -z), 'S', 'E', 'W'
    const { cx, cz } = ix, [dx, dz] = APPROACH[approach], rx = -dz, rz = dx;
    const P = (along, lat) => [cx - dx * along + rx * lat, cz - dz * along + rz * lat]; // upstream of the junction, lat to the right
    const fill = (r) => plane(white, r[0], r[2], r[1], r[3], Y);
    const full = oneWayIx(ix) && dz !== 0;   // the one-way street's stop line spans its whole width
    const l0 = full ? -HALF : 0;
    fill(rectOf(P(STOP, l0), P(STOP + 0.4, HALF)));                       // 停止線 40 cm
    if (ix.type !== 'signal') return;
    // 機慢車停等區 behind the stop line (its front edge shares the stop line; the outer side shares the edge line)
    fill(rectOf(P(BOX1 - 0.2, l0 + 0.25), P(BOX1, HALF)));               // back line 20 cm
    if (!full) fill(rectOf(P(STOP, 0.25), P(BOX1, 0.4)));                  // inner side 15 cm
    world.scooterBoxes.push({ rect: rectOf(P(STOP, l0), P(BOX1, HALF)), ix, axis: dz !== 0 ? 'v' : 'h' });
    const m = P((STOP + BOX1) / 2 + 0.2, (l0 + HALF) / 2);
    decal('機車', m[0], m[1], dx, dz, 2.6);
    // 機慢車左轉待轉區: right-front of this approach, in the cross street just before its crosswalk. Riders
    // wait there facing left (the way they are turning), so the box sits in that direction's lanes.
    const hx = -rx, hz = -rz;                                              // heading after the turn
    if (oneWayIx(ix) && hz > 0) return;                                    // would face the wrong way down the one-way street
    const H = (along, lat) => [cx + rx * along + dx * lat, cz + rz * along + dz * lat];
    const hr = rectOf(H(HOOK0, 2.2), H(HOOK1, 5.4));
    rectOutline(white, hr[0], hr[2], hr[1], hr[3], 0.15);
    const hc = H((HOOK0 + HOOK1) / 2, 3.8);
    decal('待轉區', hc[0], hc[1], hx, hz, 2.4);
  };
  for (const ix of intersections) {
    if (ix.type === 'signal') {
      for (const s of ['n', 's', 'e', 'w']) {
        if ((s === 'n' && ix.cz === -2 * G && ix.cx !== 0) || (s === 's' && ix.cz === 2 * G && ix.cx !== 0)) continue;
        if ((s === 'w' && ix.cx === -2 * G && ix.cz !== 0) || (s === 'e' && ix.cx === 2 * G && ix.cz !== 0)) continue;
        addCrosswalk(ix, s);
        pedSignals(crosswalks[crosswalks.length - 1]);
      }
      for (const a of ['N', 'S', 'E', 'W']) if (!(oneWayIx(ix) && a === 'S')) stopLine(ix, a);
    } else if (ix.type === 'stop') {
      if (ix.minor === 'h') {
        const fromWest = ix.cx > 0; // road ends at the outer vertical road; traffic arrives heading outward
        addCrosswalk(ix, fromWest ? 'w' : 'e');
        stopLine(ix, fromWest ? 'E' : 'W');
      } else {
        const fromNorth = ix.cz > 0;
        addCrosswalk(ix, fromNorth ? 'n' : 's');
        if (!(oneWayIx(ix) && fromNorth)) stopLine(ix, fromNorth ? 'S' : 'N'); // no southbound traffic on the one-way street
      }
    }
  }

  // red curbs: middle 34 m of selected block sides (rules.js checks these); yellow curbs are visual only
  const curbSpots = [
    ['h', G, 1, -G], ['h', -G, -1, G], ['v', -G, 1, G], ['v', 2 * G, -1, -G], ['h', 0, 1, G],
    ['v', 0, -1, G], ['h', -2 * G, 1, -G], ['v', -2 * G, 1, -G],
  ];
  const curbSpan = (start) => [start + G / 2 - 17, start + G / 2 + 17];
  for (const [axis, c, side, start] of curbSpots) {
    const [from, to] = curbSpan(start);
    redCurbs.push({ axis, c, side, from, to });
  }
  const yellowCurbs = [['h', 0, -1, -2 * G], ['h', 0, -1, 0], ['v', 0, 1, -2 * G], ['h', 2 * G, -1, -G], ['v', G, -1, -2 * G], ['h', -G, 1, -2 * G], ['v', 2 * G, 1, G]];

  const markMat = (col) => new THREE.MeshBasicMaterial({ color: col });
  if (white.length) scene.add(new THREE.Mesh(mergeGeometries(white), markMat(0xf7f4ea)));
  if (yellow.length) scene.add(new THREE.Mesh(mergeGeometries(yellow), markMat(0xffc94a)));
  if (red.length) scene.add(new THREE.Mesh(mergeGeometries(red), markMat(0xe8424f)));

  // painted words: 慢 on the approaches to the school zone and the hot-spring street
  for (const [x, z, dx, dz] of [[-26, -G + 3, 1, 0], [-26, 3, 1, 0], [3, 24, 0, -1], [-3, -G - 24, 0, 1], [G + 24, -3, -1, 0], [G + 26, -G - 3, -1, 0], [G - 3, 26, 0, -1], [G + 3, 26, 0, -1], [-G + 16, -2 * G - 3, -1, 0], [-2 * G + 3, -2 * G + 22, 0, -1]]) decal('慢', x, z, dx, dz, 3.4);
  /* sidewalks / blocks */
  const sideMat = toon(SIDE_C);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x0 = LINES[i] + HALF, x1 = LINES[i + 1] - HALF, z0 = LINES[j] + HALF, z1 = LINES[j + 1] - HALF;
    kbox(B.solid, (x0 + x1) / 2, 0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, SIDE_C, 0, { ny: false });
    hull(B.outline, (x0 + x1) / 2, 0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, 0.08);
  }
  // outer sidewalks
  for (const s of [-1, 1]) {
    kbox(B.solid, 0, 0.1, s * (CITY + SW / 2), 2 * (CITY + SW), 0.2, SW, SIDE_C, 0, { ny: false });
    kbox(B.solid, s * (CITY + SW / 2), 0.1, 0, SW, 0.2, 2 * CITY, SIDE_C, 0, { ny: false });
  }
  void sideMat;
  // curb tops
  const curbTop = (axis, c, side, from, to, col) => {
    const len = to - from, off = c + side * (HALF + 0.15);
    if (axis === 'v') kbox(B.solid, off, 0.11, (from + to) / 2, 0.35, 0.22, len, col, 0, { ny: false });
    else kbox(B.solid, (from + to) / 2, 0.11, off, len, 0.22, 0.35, col, 0, { ny: false });
  };
  for (const rc of redCurbs) curbTop(rc.axis, rc.c, rc.side, rc.from, rc.to, 0xe8424f);
  for (const [axis, c, side, start] of yellowCurbs) curbTop(axis, c, side, ...curbSpan(start), 0xf2c23a);

  /* textures for the special blocks' name boards */
  const signTex = (text, bg, fg, vertical = true, cw = 512) => canvasTex(vertical ? 96 : cw, vertical ? 384 : 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vertical) {
      const chars = [...text]; const fs = Math.min(70, (h - 40) / chars.length);
      g.font = `900 ${fs}px ${FONT}`;
      chars.forEach((ch, k) => g.fillText(ch, w / 2, 20 + fs * (k + 0.5)));
    } else { let px = 72; g.font = `900 ${px}px ${FONT}`; while (px > 20 && g.measureText(text).width > w - 48) g.font = `900 ${--px}px ${FONT}`; g.fillText(text, w / 2, h / 2 + 4); }
  });
  /** merged toon box with outline */
  const mbox = (x, y, z, w, h, d, col, t = 0.1, ry = 0) => { kbox(B.solid, x, y, z, w, h, d, col, ry); if (t) hull(B.outline, x, y, z, w, h, d, t, ry); };

  /* 壁面廣告看板：晴空市的鄰居 SecTools.tw 的作品。只放跟開車族合得來的，夜市（酒駕情境）對面的是計程車。 */
  const WALL_ADS = {
    [K(-1, 1) + ':02']: ['oil-price', '加油前先看：下週油價漲還是跌'], [K(0, 1) + ':22']: ['airplane', '開膩了車？從桃園起飛去成田'],
    [K(0, 0) + ':20']: ['car', '倒車入庫、夜市巷口，你停得進去嗎'], [K(1, 0) + ':20']: ['train', '換你當火車司機，停準月台蓋紀念章'],
    [K(-2, 0) + ':20']: ['taxi', '喝酒不開車：叫車前先估車資'], [K(1, -2) + ':22']: ['password', '你的密碼外洩了嗎？在瀏覽器裡就能查'],
    [K(0, -2) + ':02']: ['typhoon', '明天放颱風假嗎？算給你看'],
  };
  const AD_COL = { game: '#d9432b', life: '#2f7f5e', sec: '#2e4a6b' };
  /** framed wall billboard on the facade that faces the street */
  function wallBillboard(f, face, [id, line]) {
    const s = ST[id]; if (!s || !f) return;
    const col = AD_COL[s.cat] || '#d9432b';
    const tex = canvasTex(1024, 320, (g, w, h) => {
      g.fillStyle = '#fff6e4'; g.fillRect(0, 0, w, h);
      g.fillStyle = col; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
      g.save(); g.translate(150, h / 2); g.rotate(-0.1); g.fillStyle = col;
      g.beginPath(); g.roundRect(-104, -104, 208, 208, 30); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 6; g.beginPath(); g.roundRect(-90, -90, 180, 180, 22); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 140px ${FONT}`; g.fillText(s.seal, 0, 8); g.restore();
      const x0 = 300, mw = w - x0 - 40;
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      const title = s.sign || s.name; let px = 104;
      g.font = `900 ${px}px ${FONT}`; while (px > 40 && g.measureText(title).width > mw) g.font = `900 ${--px}px ${FONT}`;
      g.fillStyle = '#3a2a1f'; g.fillText(title, x0, 140);
      px = 40; g.font = `700 ${px}px ${FONT}`; while (px > 20 && g.measureText(line).width > mw) g.font = `700 ${--px}px ${FONT}`;
      g.fillStyle = '#6b5444'; g.fillText(line, x0, 205);
      g.font = `800 42px ${FONT}`; g.fillStyle = col; g.fillText(s.host, x0, 272);
    });
    const [fx, fz] = face, ry = Math.atan2(fx, fz);
    // 壁面大型廣告：掛在面向馬路的外牆二、三樓，開車經過抬頭就看得到
    const faceW = fx ? f.z1 - f.z0 : f.x1 - f.x0, W = Math.min(12, faceW - 2.4), H = W * 0.3125, y0 = 7.8;
    const cx = fx ? (fx > 0 ? f.x1 : f.x0) + fx * 0.58 : (f.x0 + f.x1) / 2, cz = fz ? (fz > 0 ? f.z1 : f.z0) + fz * 0.58 : (f.z0 + f.z1) / 2;
    const T = frame(cx, 0, cz, ry);
    let q = T(0, y0 + H / 2, -0.14); mbox(q[0], q[1], q[2], W + 0.36, H + 0.36, 0.26, 0x3b3f46, 0.08, ry);   // frame + backing
    for (const lx of [-W * 0.32, W * 0.32]) {
      q = T(lx, y0 + H + 0.55, 0.45); kbox(B.solid, q[0], q[1], q[2], 0.1, 0.1, 1.1, 0x55595f, ry);        // lamp arm
      q = T(lx, y0 + H + 0.5, 0.95); kbox(B.glow, q[0], q[1], q[2], 0.55, 0.16, 0.3, [2.2, 1.9, 1.4], ry);   // spot lamp
    }
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex }));
    q = T(0, y0 + H / 2, 0.005); panel.position.set(q[0], q[1], q[2]); panel.rotation.y = ry; scene.add(panel);
    (world.ads ||= []).push({ id, x: cx, z: cz, y: y0 + H / 2, fx, fz });
  }

  /* city blocks: special blocks, 騎樓 rows on 中正路, apartment lots, 晴空老街, 號誌塔 */
  const special = { [K(0, -1)]: 'school', [K(-1, -1)]: 'park', [K(-1, 0)]: 'market', [K(1, 1)]: 'police', [K(-2, 1)]: 'temple', [K(1, -1)]: 'tower' };
  const betelAt = { [K(1, -2)]: [G + 15, -2 * G + 15], [K(-2, -1)]: [-2 * G + 15, -G + 15], [K(1, 0)]: [G + 15, 15] };
  const ZZ = G; // 中正路
  const arcadeNorth = new Set([K(-2, 0), K(0, 0), K(1, 0)]);   // rows north of 中正路, fronts face +z
  const arcadeSouth = { [K(-1, 1)]: null, [K(0, 1)]: 'west' };     // rows south of 中正路, fronts face −z (value: store end)
  const OLD_BLOCK = K(-2, -2);
  // 3 × 3 lots per block: buildings face the streets, the middle lot is a small green courtyard
  const LOT = [23, G / 2, G - 23];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const a = LINES[i], b = LINES[j], key = a + ',' + b;
    const kind = special[key];
    if (kind === 'school') buildSchool(a, b);
    else if (kind === 'park') buildPark(a, b);
    else if (kind === 'market') buildMarket(a, b);
    else if (kind === 'police') buildPolice(a, b);
    else if (kind === 'temple') buildTemple(a, b);
    else if (kind === 'tower') world.landmarks.push({ id: 'tower', name: '號誌塔', en: 'Signal Tower', ...signalTower(B, colliders, world.trees, a + G / 2, b + G / 2, G - 18) });
    if (kind) continue;
    if (arcadeNorth.has(key)) arcadeRow(B, R, colliders, { x0: a + HALF + SW + 0.3, x1: a + G - HALF - SW - 0.3, zFront: ZZ - HALF - SW - 0.3, dir: 1 });
    if (key in arcadeSouth) arcadeRow(B, R, colliders, { x0: a + HALF + SW + 0.3, x1: a + G - HALF - SW - 0.3, zFront: ZZ + HALF + SW + 0.3, dir: -1, store: arcadeSouth[key] });
    for (const ox of [0, 1, 2]) for (const oz of [0, 1, 2]) {
      if (ox === 1 && oz === 1) { // courtyard
        for (const [dx, dz] of [[-7, -6], [6, -7], [-6, 7], [7, 6], [0, 0]]) world.trees.push([a + G / 2 + dx, b + G / 2 + dz, 0.9 + R() * 0.35]);
        continue;
      }
      if (arcadeNorth.has(key) && oz === 2) continue;
      if (key in arcadeSouth && oz === 0) continue;
      if (key === OLD_BLOCK && oz === 0) continue; // 晴空老街 shophouses
      const cx = a + LOT[ox], cz = b + LOT[oz];
      const w = 14 + R() * 8, d = 14 + R() * 8;
      const centre = 1 - Math.min(1, Math.hypot(cx, cz) / (2.85 * G));
      const h = 8 + R() * 14 + centre * 26;
      const fx = ox === 1 ? 0 : ox ? 1 : -1, fz = oz === 1 ? 0 : oz ? 1 : -1; // towards the nearest street(s)
      const face = !fx ? [0, fz] : !fz ? [fx, 0] : R() < 0.5 ? [fx, 0] : [0, fz];
      if (!ox && !oz && betelAt[key]) { const [bx, bz] = betelAt[key]; betel(B, R, colliders, bx, bz, Math.PI); continue; }
      const f = lotBuilding(B, R, colliders, cx, cz, w, d, h, face);
      const ad = WALL_ADS[`${key}:${ox}${oz}`];
      if (ad) wallBillboard(f, face, ad);
    }
  }
  const old = buildOldStreet(B, R, colliders, { z: -2 * G, x0: -2 * G - HALF, x1: -G + HALF, lots: [-2 * G + HALF + SW, -G - HALF - SW], HALF, SW });
  for (const [bx, bz] of old.banyans) world.trees.push([bx, bz, 2.3]);
  world.landmarks.push({ id: 'oldst', name: '晴空老街', en: 'Qingkong Old Street', x: -1.5 * G, z: -2 * G, gate: old.gate });
  void house;

  function buildSchool(a, b) {
    const mx = a + G / 2, fz = b + G - 26; // building by the north road, track & field towards the south
    mbox(mx, 6.7, b + 22, 44, 13, 12, 0xfff2dc, 0.15);
    colliders.boxes.push({ x0: mx - 22, x1: mx + 22, z0: b + 16, z1: b + 28 });
    mbox(mx, 13.6, b + 22, 45, 1.2, 13, 0xd9534f, 0.1);
    for (const y of [4, 8, 11.2]) kbox(B.solid, mx, y, b + 28.1, 40, 0.8, 0.2, 0x8fbde8);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.2), new THREE.MeshBasicMaterial({ map: signTex('晴空國小', '#1f5fae', '#fff', false) }));
    name.position.set(mx, 10, b + 28.2); scene.add(name);
    // track & field
    const field = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), toon(0x7cc46a)); field.rotation.x = -Math.PI / 2; field.position.set(mx, 0.22, fz); scene.add(field);
    const track = new THREE.Mesh(new THREE.RingGeometry(10, 13.5, 40), toon(0xd8644f)); track.rotation.x = -Math.PI / 2; track.scale.set(1.9, 1, 1); track.position.set(mx, 0.21, fz); scene.add(track);
    for (let z = b + 34; z <= b + G - 16; z += 11) for (const x of [a + 14, a + G - 14]) world.trees.push([x, z, 0.85 + R() * 0.3]); // 校園樹
    cyl(B.solid, a + 14, 0, b + 30, 0.12, 0.12, 12, 8, 0xdddddd);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide, gradientMap: toon(0xffffff).gradientMap }));
    flag.position.set(a + 15.5, 11, b + 30); scene.add(flag); world.flag = flag;
  }
  function buildPark(a, b) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(12, 40), new THREE.MeshToonMaterial({ color: 0x6cc6f0, gradientMap: toon(0xffffff).gradientMap }));
    const ox = a + G / 2 - 5, oz = b + G / 2 + 3;
    pond.rotation.x = -Math.PI / 2; pond.scale.set(1.3, 1, 1); pond.position.set(ox, 0.23, oz); scene.add(pond);
    colliders.circles.push({ x: ox, z: oz, r: 12 });
    // pavilion
    const px = a + G - 18, pz = b + 18;
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) cyl(B.solid, px + dx, 0.2, pz + dz, 0.3, 0.3, 4, 10, 0xc8423d);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.5, 3, 4), toon(0x3f8f6a)); roof.position.set(px, 5.6, pz); roof.rotation.y = Math.PI / 4; outline(roof, 1.05); roof.castShadow = true; scene.add(roof);
    kbox(B.solid, px, 7.3, pz, 0.8, 0.8, 0.8, 0xffcf4a);
    colliders.circles.push({ x: px, z: pz, r: 4.5 });
    for (let k = 0, n = 0; k < 160 && n < 28; k++) { // keep trees out of the pond (ellipse 15.6 × 12) and the pavilion
      const x = a + 12 + R() * (G - 24), z = b + 12 + R() * (G - 24), s = 1 + R() * 0.6;
      if (((x - ox) / 18.5) ** 2 + ((z - oz) / 14.5) ** 2 < 1 || Math.hypot(x - px, z - pz) < 8) continue;
      world.trees.push([x, z, s]); n++;
    }
  }
  function buildMarket(a, b) {
    world.lanterns = [];
    const awn = [0xff6b6b, 0xffc145, 0x5ec7ff, 0x9b7bff, 0x6fd39a];
    const NR = Math.floor((G - 36) / 15) + 1, NK = Math.floor((G - 28) / 8.4) + 1, NL = Math.floor((G - 20) / 3.8) + 1;
    for (let row = 0; row < NR; row++) for (let k = 0; k < NK; k++) {
      const x = a + 14 + k * 8.4, z = b + 18 + row * 15;
      mbox(x, 1.4, z, 6, 2.4, 4, 0xfff2df, 0.08);
      hipRoof(B.solid, x, 2.75, z, 6.4, 4.6, 0.85, awn[(k + row) % awn.length], 0.3);
      colliders.boxes.push({ x0: x - 3, x1: x + 3, z0: z - 2, z1: z + 2 });
    }
    // lantern strings
    for (let row = 0; row < NR; row++) for (let k = 0; k < NL; k++) {
      const x = a + 10 + k * 3.8, z = b + 25.5 + row * 15, y = 5.8 - Math.sin((k / (NL - 1)) * Math.PI) * 0.8;
      B.lantern(x, y, z, 0.7, k % 2 ? 0xffb6a0 : 0xffffff, 0.7);
    }
    // drink stall at the road (z = 0 road, south side), entrance marker
    const sx = a + G / 2, sz = b + 13;
    mbox(sx, 1.5, sz, 7, 2.6, 4, 0xffe9b8, 0.1);
    mbox(sx, 3.6, sz, 8, 0.5, 5, 0xff4f6d, 0.1);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.8), new THREE.MeshBasicMaterial({ map: signTex('夜市啤酒攤', '#ff4f6d', '#fff7d6', false) }));
    sign.position.set(sx, 4.8, sz - 2.1); sign.rotation.y = Math.PI; scene.add(sign);
    colliders.boxes.push({ x0: sx - 3.5, x1: sx + 3.5, z0: sz - 2, z1: sz + 2 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.5), transparent: true, opacity: 0.85 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(sx, 0.09, 3.2); scene.add(ring);
    world.drinkSpot = { x: sx, z: 3.2, ring };
    // gate board readable from both sides (two front-facing planes; a DoubleSide plane reads mirrored from behind)
    const gateMat = new THREE.MeshBasicMaterial({ map: signTex('星燈夜市', '#c8283c', '#ffe7a8', false, 683) });
    const gz = b + G - 6;
    for (const ry of [0, Math.PI]) { const gate = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), gateMat); gate.position.set(sx, 7.5, gz + (ry ? -0.03 : 0.03)); gate.rotation.y = ry; scene.add(gate); }
    for (const dx of [-8.5, 8.5]) { mbox(sx + dx, 4.6, gz, 0.8, 9, 0.8, 0xc8283c, 0.06); colliders.circles.push({ x: sx + dx, z: gz, r: 0.6 }); }
  }
  function buildTemple(a, b) {
    const cx = a + G / 2, hz = b + G / 2 + 9;
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(G - 24, G - 22), toon(0xd9a184)); plaza.rotation.x = -Math.PI / 2; plaza.position.set(cx, 0.22, b + G / 2); scene.add(plaza);
    for (const dx of [-1, 1]) for (const z of [b + 20, b + G - 16]) world.trees.push([cx + dx * (G / 2 - 16), z, 1.05]);
    mbox(cx, 3.2, hz, 24, 6, 12, 0xc8423d, 0.14);
    colliders.boxes.push({ x0: cx - 12, x1: cx + 12, z0: hz - 6, z1: hz + 6 });
    mbox(cx, 0.3, hz, 26, 0.6, 14, 0xe9dccb, 0.08);
    mbox(cx, 6.6, hz, 28, 0.9, 15, 0xe0762a, 0.12);
    mbox(cx, 7.7, hz, 20, 1.6, 9, 0xe0762a, 0.12);
    mbox(cx, 8.7, hz, 21, 0.5, 1, 0x2f8f6a, 0.08);
    for (const s of [-1, 1]) { // swallow-tail ridge ends
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 6), toon(0x2f8f6a)); tail.position.set(cx + s * 11.2, 9.4, hz); tail.rotation.z = -s * 0.9; outline(tail, 1.1); scene.add(tail);
      kbox(B.glow, cx + s * 3, 9.3, hz, 0.9, 0.9, 0.9, [2.6, 1.8, 0.4]);
    }
    const doorTex = signTex('晴空宮', '#a52a26', '#ffe08a', false);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.8), new THREE.MeshBasicMaterial({ map: doorTex })); door.position.set(cx, 5.1, hz - 6.1); door.rotation.y = Math.PI; scene.add(door);
    for (const dx of [-8, -3, 3, 8]) mbox(cx + dx, 3, hz - 6.4, 0.8, 5.4, 0.8, 0xa52a26, 0.06);
    // gate
    const gz = b + 12;
    for (const s of [-1, 1]) { mbox(cx + s * 7, 3.5, gz, 1, 7, 1, 0xc8423d, 0.08); colliders.circles.push({ x: cx + s * 7, z: gz, r: 0.8 }); }
    mbox(cx, 7.3, gz, 17, 1, 1.4, 0xe0762a, 0.1);
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.4), new THREE.MeshBasicMaterial({ map: doorTex })); gs.position.set(cx, 6.2, gz - 0.55); gs.rotation.y = Math.PI; scene.add(gs);
    // incense burner + lanterns
    cyl(B.solid, cx, 0.2, hz - 12, 1.4, 1.1, 1.6, 12, 0x8a6a3a);
    colliders.circles.push({ x: cx, z: hz - 12, r: 1.6 });
    kbox(B.glow, cx, 2, hz - 12, 0.7, 0.7, 0.7, [2.5, 1.2, 0.3]);
    B.steam(cx - 0.4, hz - 12.4, cx + 0.4, hz - 11.6, 1.9, 6, 0.9, 4, 0.55);
    for (let k = -4; k <= 4; k++) B.lantern(cx + k * 2.4, 6.15, hz - 6.9, 0.9, 0xffb0a0, 0.5);
    world.temple = { x: cx, z: hz };
  }
  function buildPolice(a, b) {
    const x = a + G / 2, z = b + 30;
    for (let dx = -G / 2 + 16; dx <= G / 2 - 16; dx += 11) world.trees.push([x + dx, b + G - 18, 0.9 + R() * 0.3]); // 派出所後方綠帶
    mbox(x, 5.2, z, 28, 10, 14, 0xf3f6ff, 0.15);
    colliders.boxes.push({ x0: x - 14, x1: x + 14, z0: z - 7, z1: z + 7 });
    kbox(B.solid, x, 7.5, z, 28.4, 1.2, 14.4, 0x2a5bd7);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), new THREE.MeshBasicMaterial({ map: signTex('晴空派出所', '#2a5bd7', '#fff', false) }));
    sign.position.set(x, 3.6, z - 7.1); sign.rotation.y = Math.PI; scene.add(sign);
    kbox(B.glow, x, 10.8, z, 0.9, 0.9, 0.9, [0.6, 1.2, 3]);
  }

  /* traffic signals (static parts merged, lamps instanced) & street-name plates */
  const POLE_C = 0x6f7894, HOUSING_C = SIG_BOX;
  const lampCol = {
    r: new THREE.Color(2.6, 0.16, 0.1), y: new THREE.Color(2.8, 1.7, 0.2), g: new THREE.Color(0.15, 2.3, 1.15), off: new THREE.Color(0x1f2a24),
  };
  const lampSpots = [];
  const approaches = APPROACH;
  const placeSignal = (ix, ap) => {
    const [dx, dz] = approaches[ap];
    const rx = -dz, rz = dx; // right vector
    const axis = dz !== 0 ? 'v' : 'h';
    const cornerX = ix.cx - dx * (HALF + 2.5) + rx * (HALF + 2), cornerZ = ix.cz - dz * (HALF + 2.5) + rz * (HALF + 2);
    cyl(B.solid, cornerX, 0.2, cornerZ, 0.16, 0.2, 6.4, 8, POLE_C);
    colliders.circles.push({ x: cornerX, z: cornerZ, r: 0.4, kind: 'pole' });
    const armLen = HALF + 1;
    kbox(B.solid, cornerX - rx * armLen / 2, 6.3, cornerZ - rz * armLen / 2, 0.16, 0.16, armLen, POLE_C, Math.atan2(rx, rz));
    const hx = cornerX - rx * (armLen - 0.8), hz = cornerZ - rz * (armLen - 0.8), hry = Math.atan2(-dx, -dz); // face oncoming traffic
    kbox(B.solid, hx, 6.3, hz, 2.4, 0.9, 0.5, HOUSING_C, hry);
    hull(B.outline, hx, 6.3, hz, 2.4, 0.9, 0.5, 0.06, hry);
    const T = frame(hx, 6.3, hz, hry), lamps = {};
    ['r', 'y', 'g'].forEach((k, n) => {
      lamps[k] = lampSpots.length; lampSpots.push({ p: T((n - 1) * 0.75, 0, 0.26), ry: hry });
      const v = T((n - 1) * 0.75, 0.37, 0.42); kbox(B.solid, v[0], v[1], v[2], 0.72, 0.05, 0.34, HOUSING_C, hry); // 罩簷
    });
    const cd = T(-1.6, 0, 0);
    kbox(B.solid, cd[0], cd[1], cd[2], 0.8, 0.8, 0.46, HOUSING_C, hry); hull(B.outline, cd[0], cd[1], cd[2], 0.8, 0.8, 0.46, 0.05, hry);
    const d10 = SIG.digit(T(-1.76, 0, 0.235), hry, 0.27, 0.43), d1 = SIG.digit(T(-1.44, 0, 0.235), hry, 0.27, 0.43);
    ix.housings.push({ axis, lamps, state: null, d10, d1 });
    armPlate(S, ix, dx, dz, cornerX, cornerZ, rx, rz);
  };
  /** sign on a post; reg from the road-sign atlas. shape: 'circle' | 'oct' | 'rect' */
  const signPost = (x, z, reg, faceAngle, h = 2.35, shape = 'circle') => B.prop('pole', x, z, 0.25, () => {
    cyl(B.solid, x, 0, z, 0.08, 0.08, h, 6, POLE_C);
    const fx = x + Math.sin(faceAngle) * 0.1, fz = z + Math.cos(faceAngle) * 0.1; // face mounted in front of the post
    if (shape === 'rect') S.rect(fx, h + 0.4, fz, 1.8, 0.9, faceAngle, reg, 0.05);
    else if (shape === 'oct') S.shape(fx, h + 0.4, fz, 1.6, 1.6, faceAngle, reg, S.stopBack());
    else if (shape === 'tri') S.shape(fx, h + 0.4, fz, 1.6, 1.4, faceAngle, reg, S.triBack());
    else S.shape(fx, h + 0.4, fz, 1.5, 1.5, faceAngle, reg, S.discBack());
  });
  for (const ix of intersections) {
    if (ix.type === 'signal') {
      for (const ap of ['N', 'S', 'E', 'W']) {
        const [dx, dz] = approaches[ap];
        // skip approaches that come from outside the road network
        const fromX = ix.cx - dx * 20, fromZ = ix.cz - dz * 20;
        const info = roadInfo(fromX, fromZ);
        if (info.type !== 'road' || (oneWayIx(ix) && ap === 'S')) continue;
        placeSignal(ix, ap);
      }
    } else if (ix.type === 'stop') {
      const ap = ix.minor === 'h' ? (ix.cx > 0 ? 'E' : 'W') : (ix.cz > 0 ? 'S' : 'N');
      if (oneWayIx(ix) && ap === 'S') continue;
      const [dx, dz] = approaches[ap];
      const rx = -dz, rz = dx;
      // 停車再開 level with the stop line (§58); the painted 停 just before it (§177)
      signPost(ix.cx - dx * (STOP + 0.2) + rx * (HALF + 1.4), ix.cz - dz * (STOP + 0.2) + rz * (HALF + 1.4), S.stop(), Math.atan2(-dx, -dz), 2.3, 'oct');
      decal('停', ix.cx - dx * (STOP + 3.4) + rx * 3, ix.cz - dz * (STOP + 3.4) + rz * 3, dx, dz, 3.4);
    }
  }
  const lampMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), lampSpots.length);
  {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    lampSpots.forEach((l, k) => { lampMesh.setMatrixAt(k, M.compose(V.set(...l.p), Q.setFromAxisAngle(Y, l.ry), S1)); lampMesh.setColorAt(k, lampCol.off); });
  }
  lampMesh.frustumCulled = false;
  scene.add(lampMesh);

  // 最高速限 at the school zone's entrances (30) and again where it ends (50), on the driver's right (§85)
  const s30 = S.speedMax(30), s50 = S.speedMax(50);
  const RY = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 }; // panel faces traffic travelling N / S / E / W
  for (const [x, z, d] of [[8.5, 15, 'N'], [G + 8.5, 15, 'N'], [-8.5, -G - 15, 'S'], [-15, 8.5, 'E'], [-15, -G + 8.5, 'E'], [G + 15, -8.5, 'W'], [G + 15, -G - 8.5, 'W']]) signPost(x, z, s30, RY[d]);
  // 速度限制標字: yellow 30 in the lane just inside the zone (§179)
  for (const [x, z, dx, dz] of [[3, -22, 0, -1], [G + 3, -22, 0, -1], [-3, -G + 22, 0, 1], [22, 3, 1, 0], [22, -G + 3, 1, 0], [G - 22, -3, -1, 0], [G - 22, -G - 3, -1, 0]]) decal('30', x, z, dx, dz, 3, '#ffc94a', 2.2);
  for (const [x, z, d] of [[8.5, -G - 22, 'N'], [G + 8.5, -G - 22, 'N'], [-8.5, 24, 'S'], [G + 24, 8.5, 'E'], [G + 24, -G + 8.5, 'E'], [-22, -8.5, 'W'], [-22, -G - 8.5, 'W']]) signPost(x, z, s50, RY[d]);
  // 復興路 runs one-way northbound: 禁止進入 where the street would be entered southbound (§73), and a
  // two-sided 單行道 plate parallel to the street on the corner, arrow pointing the legal way (§63, 遵16)
  for (const cz of LINES) {
    if (cz < 2 * G) signPost(ONE_WAY_X - HALF - 1.8, cz + CW1 + 2.2, S.noEntry(), Math.PI);
    if (cz < 2 * G) {
      const x = ONE_WAY_X - HALF - 1.6, z = cz - HALF - 1.6; // NW corner: free, as no southbound signal stands there
      B.prop('pole', x, z, 0.25, () => {
        cyl(B.solid, x, 0, z, 0.08, 0.08, 2.4, 6, POLE_C);
        S.rect(x + 0.06, 2.5, z, 1.8, 0.9, Math.PI / 2, S.oneWay(), 0.05);
        S.rect(x - 0.06, 2.5, z, 1.8, 0.9, -Math.PI / 2, S.oneWay(true), 0.05);
      });
    }
  }

  /* speed cameras (測速照相) */
  const KR = RING / 200; // freeway camera spots scale with the ring
  for (const [x, z, sx, sz, face] of [[G + 30, 8.5, -22, 8.5, -Math.PI / 2], [8.5, -1.5 * G, 8.5, 24, Math.PI], [-125 * KR, -RING_OUT - 2.5, 180 * KR, -RING_OUT - 2.5, Math.PI / 2], [-1.5 * G, -G - 8.5, 24, -G - 8.5, Math.PI / 2]]) {
    cyl(B.solid, x, 0, z, 0.14, 0.16, 5.2, 8, POLE_C);
    kbox(B.solid, x, 5.2, z, 0.7, 0.6, 1.1, 0xf0f2f8, face); hull(B.outline, x, 5.2, z, 0.7, 0.6, 1.1, 0.05, face);
    kbox(B.solid, x - Math.sin(face) * 0.56, 5.2, z - Math.cos(face) * 0.56, 0.4, 0.4, 0.04, 0x222233, face);
    colliders.circles.push({ x, z, r: 0.35, kind: 'pole' });
    const tx = x - sx, tz = z - sz, tl = Math.hypot(tx, tz); // drivers pass the warning, then the camera
    signPost(sx, sz, S.camWarn(), Math.atan2(-tx / tl, -tz / tl), 2.3, 'tri');
    world.cameras.push({ x, z });
  }

  // traffic cones "reserving" parking in front of shops (路邊三角錐占位)
  for (const [axis, c, side, from] of [['h', -G, 1, G + 25], ['v', G, 1, -2 * G + 15], ['h', 2 * G, -1, -G + 30], ['v', -2 * G, -1, 20], ['h', G, -1, G + 30]]) {
    for (let k = 0; k < 3; k++) {
      const along = from + k * 2.4, off = c + side * (HALF - 0.45);
      const x = axis === 'v' ? off : along, z = axis === 'v' ? along : off;
      B.prop('cone', x, z, 0.3, () => {
        cyl(B.solid, x, 0.05, z, 0, 0.32, 0.8, 10, 0xff7a2f, { caps: false });
        cyl(B.solid, x, 0.47, z, 0.2, 0.24, 0.14, 10, 0xffffff, { caps: false });
        kbox(B.solid, x, 0.04, z, 0.7, 0.08, 0.7, 0xff7a2f);
      });
    }
  }

  // 人行道機車停車格: rows of scooters parked nose-out in white bays on the wide sidewalks, the way Taiwanese
  // streets look (§190: bays off the carriageway may use 5 cm lines). Bays skip the street trees and lamps.
  const SCOOTER_COLS = [0xf4f4f0, 0x2b2f3a, 0xd8432f, 0x3c7bd0, 0xf2c23a, 0x8fbf6a, 0xe9a0b8, 0x9aa3ad, 0x5a3d8c];
  for (const [axis, c, side, from, to] of [['v', ONE_WAY_X, -1, 0, G], ['v', 2 * G, -1, 0, G], ['v', -2 * G, 1, 0, G], ['h', 0, -1, -2 * G, -G]]) {
    const lat = (o) => c + side * (HALF + o), y = 0.212, row = [];
    for (let u = from + 19; u + 1 <= to - 19; u += 1) {
      const t = ((u + 0.5 - from - 18) % 12 + 12) % 12;
      if (t < 1.1 || t > 10.9) { if (row.length) row.push(null); continue; }   // street tree / lamp
      row.push(u);
    }
    // group consecutive slots into bays, outline each bay and divide it into 1 m slots
    const bays = []; let cur = null;
    for (const u of row) { if (u === null) { cur = null; continue; } if (!cur) { cur = [u, u + 1]; bays.push(cur); } else cur[1] = u + 1; }
    for (const [u0, u1] of bays) {
      const a = lat(0.35), b = lat(2.15), lo = Math.min(a, b), hi = Math.max(a, b);
      const line = (p0, p1, q0, q1) => axis === 'v' ? plane(white, q0, p0, q1, p1, y) : plane(white, p0, q0, p1, q1, y);
      for (let u = u0; u <= u1 + 1e-6; u += 1) line(u - 0.03, u + 0.03, lo, hi);        // slot dividers
      line(u0, u1, lo, lo + 0.06); line(u0, u1, hi - 0.06, hi);                          // front and back
      for (let u = u0; u < u1; u += 1) {
        if (R() < 0.3) continue;
        const along = u + 0.5 + (R() - 0.5) * 0.12, l = lat(1.25);
        const x = axis === 'v' ? l : along, z = axis === 'v' ? along : l;
        const ry = (axis === 'v' ? -side * Math.PI / 2 : (side > 0 ? Math.PI : 0)) + (R() - 0.5) * 0.14; // nose towards the road
        const it = B.scooter(x, z, ry, SCOOTER_COLS[Math.floor(R() * SCOOTER_COLS.length)]);
        it.prop = B.prop('scooter', x, z, 0.5, () => {});
      }
    }
  }

  /* freeway furniture + city signage */
  buildFreeway(B, S, colliders, { RING_IN, RING_OUT, HALF, CITY });
  buildCitySigns(B, S, colliders, { intersections, HALF });
  buildTunnel(scene, B, S, colliders);

  /* trees & lamps along sidewalks */
  const lamps = [];
  const inOld = (x, z) => x > -2 * G - 7 && x < -G + 7 && z > -2 * G - 13 && z < -2 * G + 13;
  const arcadeTree = (x, z) => (Math.abs(z - (G - 8.6)) < 0.3 && ((x > -2 * G && x < -G) || (x > 0 && x < 2 * G))) || (Math.abs(z - (G + 8.6)) < 0.3 && x > -G && x < G);
  for (const c of LINES) for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const a = LINES[k] + HALF + 12, b = LINES[k + 1] - HALF - 12;
      for (let t = a; t <= b; t += 12) {
        const off = c + s * (HALF + 2.6);
        const v = [off, t], h = [t, off];
        const isTree = ((t / 12) | 0) % 2 === 0;
        for (const [x, z] of [v, h]) {
          if (Math.abs(x) > CITY + SW || Math.abs(z) > CITY + SW) continue;
          // Keep the sightline down the market sidewalk clear for the three parking examples.
          if (walking && z === G + HALF + 2.6 && x >= -160 && x <= -115) continue;
          if (inOld(x, z)) continue;
          if (isTree && arcadeTree(x, z)) continue;
          if (isTree) world.trees.push([x, z, 0.75 + R() * 0.25]); else lamps.push([x, z]);
        }
      }
    }
  }
  // outskirts trees
  for (let k = 0; k < 200; k++) {
    const ang = R() * Math.PI * 2, rad = CITY + 14 + R() * 330;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (x >= JUNCTION - 2 && Math.abs(z) < 19) continue;
    if (m < CITY + SW + 8) continue;                     // never inside / next to the street grid
    if (m > RING_IN - 6 && m < RING_OUT + 6) continue;
    if (Math.abs(x) < 10 || Math.abs(z) < 10) continue;
    if (x > -2 * G - 12 && x < -G + 12 && z > -2 * G - 53 && z < -2 * G - 4) continue; // old-street plaza
    world.trees.push([x, z, 1.2 + R() * 1.2]);
  }

  // instanced trees, bucketed per quadrant (kit.js instancedTiles) so each bucket is frustum-culled; the
  // three canopy tints are instance colours of one mesh. Outskirts trees get their own buckets (tight
  // bounds for the city ones) and cast no shadow (the ±70 m sun-shadow box rarely reaches them).
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sc = new THREE.Vector3(), P = new THREE.Vector3(), Eu = new THREE.Euler();
  const CANOPY = [0x5fbf6a, 0x7ed07a, 0xf4a6c0].map(h => new THREE.Color(h));
  const treeItems = world.trees.map(([x, z, s]) => {
    const it = { x, z, s, kind: R() < 0.12 ? 2 : R() < 0.5 ? 0 : 1, rot: R() * 3 };
    // street / courtyard trees topple when hit hard; the big outskirts trees and banyans stay put
    if (s < 1.15) it.prop = B.prop('tree', x, z, 0.5 * s + 0.2, () => {});
    else colliders.circles.push({ x, z, r: 0.5 * s + 0.2, kind: 'tree' });
    return it;
  });
  const bindInst = (tiles) => { for (const { mesh, items } of tiles) items.forEach((it, n) => { if (it.prop) it.prop.inst.push({ im: mesh, n }); }); };
  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2.6, 7, 1, true), canGeo = new THREE.IcosahedronGeometry(2.2, 1);
  const trunkMat = toon(0x9a6b4c), canMat = toon(0xffffff, { unique: true });
  for (const outer of [false, true]) {
    const list = treeItems.filter(t => (Math.max(Math.abs(t.x), Math.abs(t.z)) > CITY + SW + 4) === outer);
    bindInst(instancedTiles(scene, trunkGeo, trunkMat, list, (t, m) => m.compose(P.set(t.x, 1.3 * t.s + 0.2, t.z), Q.identity(), Sc.set(t.s, t.s, t.s)), { shadow: !outer }));
    bindInst(instancedTiles(scene, canGeo, canMat, list, (t, m) => m.compose(P.set(t.x, 3.6 * t.s + 0.2, t.z), Q.setFromEuler(Eu.set(0, t.rot, 0)), Sc.set(t.s * 1.1, t.s, t.s * 1.1)), { shadow: !outer, color: (t) => CANOPY[t.kind] }));
    bindInst(instancedTiles(scene, canGeo, OUTLINE, list, (t, m) => m.compose(P.set(t.x, 3.6 * t.s + 0.2, t.z), Q.setFromEuler(Eu.set(0, t.rot, 0)), Sc.set(t.s * 1.16, t.s * 1.06, t.s * 1.16)), { receive: false }));
  }

  const lampHeadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.2) });
  world.lampHeadMat = lampHeadMat;
  const lampItems = lamps.map(([x, z]) => ({ x, z, prop: B.prop('lamp', x, z, 0.35, () => {}) }));
  bindInst(instancedTiles(scene, new THREE.CylinderGeometry(0.1, 0.14, 6, 6), toon(POLE_C), lampItems, (l, m) => m.makeTranslation(l.x, 3, l.z)));
  bindInst(instancedTiles(scene, new THREE.IcosahedronGeometry(0.4, 1), lampHeadMat, lampItems, (l, m) => m.makeTranslation(l.x, 6.1, l.z), { receive: false }));

  /* distant mountains (merged) & clouds (instanced puffs) */
  const MTN = [0x4aa990, 0x66cbb9, 0x65aedc];
  for (let k = 0; k < 26; k++) {
    const ang = (k / 26) * Math.PI * 2 + R() * 0.2, rad = 520 + R() * 160;
    const h = 70 + R() * 130, r = 80 + R() * 90, mx = Math.cos(ang) * rad, mz = Math.sin(ang) * rad, ry = R() * 3;
    if (mx > JUNCTION && Math.abs(mz) < r + 28) continue;
    cyl(B.solidNS, mx, -2, mz, 0, r, h, 7, MTN[k % 3], { ry });
    if (h > 150) cyl(B.solidNS, mx, h * 0.72 - 2.05, mz, 0, r * 0.28, h * 0.28 + 0.05, 7, 0xffffff, { ry });
  }
  const puffs = [];
  world.clouds = [];
  for (let k = 0; k < 22; k++) {
    const n = 4 + Math.floor(R() * 4), c = { x: (R() - 0.5) * 1200, y: 110 + R() * 70, z: (R() - 0.5) * 1200, speed: 1.5 + (k % 3), puffs: [] };
    for (let q = 0; q < n; q++) { const p = { dx: q * 10 - n * 5, dy: R() * 6, dz: (R() - 0.5) * 10, r: 8 + R() * 10 }; c.puffs.push(puffs.length); puffs.push(p); }
    world.clouds.push(c);
  }
  const cloudMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toon(0xffffff).gradientMap, emissive: 0x8899bb, emissiveIntensity: 0.35 });
  const cloudMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), cloudMat, puffs.length);
  cloudMesh.frustumCulled = false;
  scene.add(cloudMesh);
  const placeClouds = () => {
    for (const c of world.clouds) for (const i of c.puffs) {
      const p = puffs[i];
      M.compose(P.set(c.x + p.dx, c.y + p.dy, c.z + p.dz), Q.identity(), Sc.set(p.r, p.r * 0.7, p.r));
      cloudMesh.setMatrixAt(i, M);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
  };
  placeClouds();

  /* bake all batches */
  for (const d of textDecals) {
    const s = d.size / 2, L = s * d.stretch, ux = d.dx, uz = d.dz, rx = -uz, rz = ux; // road words are drawn tall along the lane
    const Pq = (a, b) => [d.x + rx * a + ux * b, 0.075, d.z + rz * a + uz * b];
    S.geo.quad(Pq(-s, -L), Pq(s, -L), Pq(s, L), Pq(-s, L), S.paint(d.text, d.col).uv, 0xffffff);
  }
  B.finish(scene);
  SIG.build(scene);
  const roadSigns = S.build();
  if (roadSigns.mesh) scene.add(roadSigns.mesh);
  world.batches = B;
  world.knock = new Knock(scene, colliders, B.props);

  /* signal update */
  const CD_RED = [1.7, 0.22, 0.16], CD_GREEN = [0.3, 1.6, 0.75], PED_RED = [1.5, 0.12, 0.08], PED_GREEN = [0.22, 1.6, 0.75], PED_OFF = [0.07, 0.07, 0.08];
  world.updateSignals = (t) => {
    let dirty = false;
    for (const ix of intersections) {
      if (ix.type !== 'signal') continue;
      for (const h of ix.housings) {
        const st = lightFor(ix, h.axis, t);
        if (st === h.state) continue;
        h.state = st; dirty = true;
        for (const k of ['r', 'y', 'g']) lampMesh.setColorAt(h.lamps[k], k === st ? lampCol[k] : lampCol.off);
      }
    }
    if (dirty) lampMesh.instanceColor.needsUpdate = true;
    // countdowns: red seconds left on the vehicle signal; on the pedestrian signal the walking figure
    // strides, quickens in the last 10 s and flashes in the last 4 s while the green seconds run down
    for (const ix of intersections) {
      if (ix.type !== 'signal') continue;
      for (const h of ix.housings) {
        const n = h.state === 'r' ? Math.min(99, Math.ceil(lightLeft(ix, h.axis, t))) : -1;
        SIG.set('digit', h.d10, n >= 10 ? (n / 10) | 0 : BLANK, CD_RED);
        SIG.set('digit', h.d1, n >= 0 ? n % 10 : BLANK, CD_RED);
      }
    }
    for (const h of world.pedHeads) {
      const walk = lightFor(h.ix, h.axis, t) === 'g', left = walk ? lightLeft(h.ix, h.axis, t) : 0;
      const lit = !walk || left > 4 || (t % 0.6) < 0.36, stride = ((t * (left < 10 ? 4 : 2)) | 0) % 2 ? WALK_A : WALK_B;
      SIG.set('lens', h.red, STAND, walk ? PED_OFF : PED_RED);
      SIG.set('lens', h.green, walk ? stride : WALK_A, walk && lit ? PED_GREEN : PED_OFF);
      const n = walk ? Math.min(99, Math.ceil(left)) : -1;
      SIG.set('digit', h.d10, n >= 10 ? (n / 10) | 0 : BLANK, CD_GREEN);
      SIG.set('digit', h.d1, n >= 0 ? n % 10 : BLANK, CD_GREEN);
    }
  };
  world.setNight = (k) => {
    world.lampHeadMat.color.setRGB(1.2 + k * 2.2, 1.1 + k * 1.8, 0.9 + k * 1.0);
    cloudMat.emissive.setHex(k > 0.5 ? 0x334477 : 0x8899bb);
    B.setNight(k);
    roadSigns.mat.color.setScalar(1 - k * 0.28);
  };
  let cloudT = 0;
  world.update = (t, dt) => {
    world.updateSignals(t);
    for (const c of world.clouds) { c.x += dt * c.speed; if (c.x > 650) c.x = -650; }
    cloudT += dt;
    if (cloudT > 0.1) { cloudT = 0; placeClouds(); }
    B.update(t, dt);
    if (world.drinkSpot) world.drinkSpot.ring.material.opacity = 0.55 + Math.sin(t * 4) * 0.3;
    if (world.flag) world.flag.rotation.y = Math.sin(t * 2) * 0.3;
  };

  return world;
}
