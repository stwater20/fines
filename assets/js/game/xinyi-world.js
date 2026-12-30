// 真實台北信義區的街景：路面、標線、號誌、路樹、房子都依開放街圖的位置蓋出來，台北 101 等地標另外建模。
import * as THREE from 'three';
import { Geo, box, cyl, beam, hull, frame, instancedTiles, rng, UV1 } from './kit.js';
import { makeBatches } from './batches.js';
import { BAYS, facadeMaterial } from './facade.js';
import { RoadSigns } from './roadsigns.js';
import { SignalFaces, BLANK, STAND, WALK_A, WALK_B } from './signals.js';
import { asphalt, paving, water, streetShade, roadPaint, urbanLawn } from './env.js';
import { toon } from './toon.js';
import { tyreWear } from './tyre-wear.js';
import { makeSky, ridges } from './sky.js';
import { plant } from './nature.js';
import { Knock } from './knock.js';
import { Walls, BOX, lightFor, lightLeft } from './xinyi-map.js';

const ROAD = 0x596273, SIDE = 0xb7b4ac, LOT = 0xa49f99, GRASS = 0x78865b, WATER = 0x547486;
const Y_ROAD = 0.03, Y_PAINT = 0.06, Y_SIDE = 0.2;
const POLE = 0x777d80, HOUSING = 0x23332e;
export const TOWER = { x: 8, z: 388 };                          // 台北 101
const DOME = '臺北大巨蛋', HALL = '國父紀念館';

const TINT = [
  [0xc3bfb0, 0xa39889, 0xd5d4ce, 0x9b978f, 0xbbae9e, 0x959b99, 0xbdb1a2, 0x967d72],
  [0xc9cdcc, 0x959fa5, 0xc0bdb8, 0x6d777d, 0xb8ab9d, 0x9a9d9d],
  [0x789599, 0x6b7f89, 0xa3a7a3, 0x779592, 0x948d89],
  [0xc7c2b8, 0x9fa4a7, 0xc1b4a8, 0xababac],
];

export function buildXinyi(scene, map) {
  const R = rng(1015), B = makeBatches(R), S = new RoadSigns(), SIG = new SignalFaces();
  const colliders = B.colliders = { boxes: [], circles: [] };
  const world = { map, colliders, walls: new Walls(map.buildings), trees: [], cameras: [], landmarks: [], crosswalks: map.crossings, scooterBoxes: [], redCurbs: [], lamps: [] };
  const gradientMap = toon(0xffffff).gradientMap, vertexToon = (opts = {}) => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, ...opts });
  const sky = world.sky = makeSky(); scene.add(sky);
  scene.fog = new THREE.Fog(0xc6e4f4, 300, 2600);

  /* ---------------------------------------------------------------- flat surfaces */
  const V2 = (p) => new THREE.Vector2(p[0], p[1]);
  /** fill a polygon with holes at height y (faces up) */
  const flat = (geo, rings, y, col = 0xffffff) => {
    const all = rings.flat();
    for (const f of THREE.ShapeUtils.triangulateShape(rings[0].map(V2), rings.slice(1).map(r => r.map(V2)))) {
      const [a, b, c] = f.map(k => all[k]), up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
      geo.tri([a[0], y, a[1]], up ? [b[0], y, b[1]] : [c[0], y, c[1]], up ? [c[0], y, c[1]] : [b[0], y, b[1]], col);
    }
  };
  const lots = new Geo(), roads = new Geo(), sides = new Geo(), greens = new Geo(), pools = new Geo();
  for (const p of map.tiles.road) flat(roads, p, Y_ROAD);
  for (const p of map.tiles.side) flat(sides, p, Y_SIDE);
  for (const p of map.tiles.lot) flat(lots, p, Y_SIDE);
  for (const p of map.tiles.green) flat(greens, p, Y_SIDE + 0.015);
  for (const p of map.tiles.water || []) flat(pools, p, Y_SIDE - 0.02);
  const { x0, z0, x1, z1 } = map.box;
  // kerb stones, and the land beyond the map
  const onFrame = (p) => p[0] < x0 + 0.3 || p[0] > x1 - 0.3 || p[1] < z0 + 0.3 || p[1] > z1 - 0.3;
  const kerbs = new Geo();
  for (const r of map.kerbs) for (let k = 1; k < r.length; k++) {
    const a = r[k - 1], b = r[k];
    if (onFrame(a) && onFrame(b)) continue;
    kerbs.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], Y_SIDE, b[1]], [a[0], Y_SIDE, a[1]], UV1, 0xb9b4a8);
  }
  scene.add(kerbs.mesh(vertexToon({ side: THREE.DoubleSide })));
  const far = new Geo(), F = 1500;
  for (const [a, b, c, d] of [[-F, -F, F, z0], [-F, z1, F, F], [-F, z0, x0, z1], [x1, z0, F, z1]]) far.quad([a, 0, d], [c, 0, d], [c, 0, b], [a, 0, b], UV1, LOT);

  /* ---------------------------------------------------------------- road markings */
  const paint = new Geo(), WHITE = 0xf6f8fb, YELLOW = 0xffc62e, RED = 0xe0392f;
  const strip = (way, s0, s1, lat, w, col, y = Y_PAINT) => {
    if (s1 - s0 < 0.3) return;
    const inner = way.e.cum.map(c => (way.back ? way.L - c : c)).filter(s => s > s0 + 0.2 && s < s1 - 0.2).sort((a, b) => a - b), st = [s0, ...inner, s1];
    for (let k = 1; k < st.length; k++) {
      const [ax, az, h] = map.at(way, st[k - 1] + 0.01), [bx, bz] = map.at(way, st[k] - 0.01), rx = -Math.cos(h), rz = Math.sin(h);
      const P = (x, z, o) => [x + rx * (lat + o), y, z + rz * (lat + o)];
      paint.quad(P(ax, az, -w / 2), P(ax, az, w / 2), P(bx, bz, w / 2), P(bx, bz, -w / 2), UV1, col);
    }
  };
  /** a line along the kerb: only where there is a kerb, not across the mouth of a side street */
  const kerbLine = (way, s0, s1, side, inset, w, col) => {
    const lat = side * (way.e.w / 2 - inset), open = (s) => { const [x, z] = map.at(way, s, side * (way.e.w / 2 + 0.9)); return map.on('road', x, z); };
    let from = null;
    for (let s = s0; s <= s1; s += 1.5) { if (open(s)) { if (from !== null && s - from > 5) strip(way, from, s - 1.5, lat, w, col); from = null; } else from ??= s; }
    if (from !== null && s1 - from > 5) strip(way, from, s1, lat, w, col);
  };
  const dashes = (way, s0, s1, lat, col, len = 4, gap = 6) => { for (let s = s0; s + len <= s1; s += len + gap) strip(way, s, s + len, lat, 0.13, col); };
  /** flat shape in the frame of a lane: points [right, forward] */
  const lanePlate = (way, s, lat) => { const [x, z, h] = map.at(way, s, lat), fx = Math.sin(h), fz = Math.cos(h); return (r, f) => [x - fz * r + fx * f, Y_PAINT + 0.004, z + fx * r + fz * f]; };
  const laneArrow = (way, s, lat, go) => {
    const P = lanePlate(way, s, lat), q = (a, b, c, d) => paint.quad(P(...a), P(...b), P(...c), P(...d), UV1, WHITE), t = (a, b, c) => paint.tri(P(...a), P(...b), P(...c), WHITE);
    q([-0.09, -2.4], [0.09, -2.4], [0.09, go.straight ? 1.2 : 0.3], [-0.09, go.straight ? 1.2 : 0.3]);
    if (go.straight) t([-0.36, 1.2], [0.36, 1.2], [0, 2.5]);
    for (const [on, k] of [[go.left, -1], [go.right, 1]]) if (on) {
      const o = (r, f) => [r * k, f], quad = [o(0.02, 0), o(0.62, 0.42), o(0.62, 0.66), o(0.02, 0.3)], head = [o(0.6, 0.1), o(1.12, 0.62), o(0.6, 1.0)];
      if (k < 0) { quad.reverse(); head.reverse(); }
      q(...quad); t(...head);
    }
  };
  /** where the lines of a street begin and end: clear of the zebra crossings at its mouth */
  const zebra = (way, s) => { const [x, z] = map.at(way, s, way.e.one ? 0 : way.e.w / 4); return map.crossings.some(c => { const dx = x - c.a[0], dz = z - c.a[1], u = dx * c.ux + dz * c.uz; return u > -1 && u < c.L + 1 && Math.abs(dz * c.ux - dx * c.uz) < c.half + 0.8; }); };
  const reach = (way, from, dir) => { let s = from; for (let k = 0, q = from; k < 24 && k < way.L / 2 - 4; k++, q += dir) if (zebra(way, q)) s = q + dir * 1.5; return s; };
  for (const way of map.ways) if (way) { way.m0 = reach(way, way.lo, 1); way.m1 = way.light ? Math.min(way.light.s, way.L) : reach(way, way.hi, -1); }
  for (const way of map.ways) {
    if (!way) continue;
    const e = way.e, L = way.light, a = way.m0, b = way.m1, exits = map.exits(way);
    if (b - a > 3) {
      for (let k = 1; k < way.n; k++) { // lane lines, solid in front of the stop line
        const lat = (map.lane(way, k - 1) + map.lane(way, k)) / 2, solid = L ? Math.min(b - a, 24) : 0;
        dashes(way, a + 1, b - solid - 1, lat, WHITE); if (solid) strip(way, b - solid, b, lat, 0.13, WHITE);
      }
      const edge = e.w / 2;
      if (e.major) { kerbLine(way, a, b, 1, 0.55, 0.14, WHITE); kerbLine(way, a + 2, b - 2, 1, 0.14, 0.16, RED); }
      if (e.one && e.major) for (let s = a, from = null; s <= b + 1.5; s += 1.5) { // no island between the two carriageways: double yellow line
        const [x, z, h] = map.at(way, s, -edge - 0.9), meets = s <= b && map.near(x, z, 0.4).some(o => o.e !== e && o.e.one && Math.cos(o.h - h) < -0.8);
        if (meets) from ??= s; else if (from !== null) { if (s - from > 5) for (const o of [-0.1, 0.16]) strip(way, from, s - 1.5, -edge + o, 0.12, YELLOW); from = null; }
      }
      if (e.one && e.major) kerbLine(way, a, b, -1, 0.4, 0.14, WHITE);
      if (!e.one && !way.back) { // centre line
        const back = map.ways[way.id + 1], from = way.L - back.m1;
        if (e.major) for (const o of [-0.13, 0.13]) strip(way, from, b, o, 0.12, YELLOW); else dashes(way, from + 1, b - 1, 0, YELLOW);
      }
    }
    if (!L) continue;
    const left = e.one ? -e.w / 2 + 0.4 : 0.25, right = e.w / 2 - 0.35, mid = (left + right) / 2, wide = right - left;
    const cross = (s, w) => { const P = lanePlate(way, s, 0); paint.quad(P(left, -w / 2), P(right, -w / 2), P(right, w / 2), P(left, w / 2), UV1, WHITE); };
    cross(L.s, 0.4);
    if (L.box && b - a > 14) { // 機慢車停等區
      cross(L.s - BOX, 0.2); for (const o of [left + 0.1, right - 0.1]) strip(way, L.s - BOX, L.s, o, 0.2, WHITE);
      const [x, z, h] = map.at(way, L.s - BOX / 2, mid); world.scooterBoxes.push({ way, x, z, h, w: wide });
      const bike = lanePlate(way, L.s - BOX / 2, mid); // scooter pictogram: two wheels and a frame
      for (const f of [-1.1, 1.1]) for (let k = 0; k < 10; k++) { const p = (q, r) => bike(Math.cos(q / 10 * 6.283) * r, f + Math.sin(q / 10 * 6.283) * r); paint.quad(p(k, 0.34), p(k, 0.48), p(k + 1, 0.48), p(k + 1, 0.34), UV1, WHITE); }
      paint.quad(bike(-0.08, -1.1), bike(0.08, -1.1), bike(0.08, 1.1), bike(-0.08, 1.1), UV1, WHITE); paint.quad(bike(-0.5, 0.55), bike(0.5, 0.55), bike(0.5, 0.7), bike(-0.5, 0.7), UV1, WHITE);
    }
    if (e.major && b - a > 36) for (let k = 0; k < way.n; k++) {
      const has = (t) => exits.some(x => x.turn === t), go = { straight: has('straight'), left: k === 0 && has('left'), right: k === way.n - 1 && has('right') };
      if (go.straight || go.left || go.right) laneArrow(way, L.s - 15, map.lane(way, k), go);
    }
  }
  tyreWear(scene, map, Y_ROAD + 0.012);
  for (const c of map.crossings) for (const [s0, s1] of c.spans) { // 枕木紋
    const n = Math.floor((s1 - s0 - 0.8) / 1), start = s0 + (s1 - s0 - (n - 1)) / 2;
    for (let k = 0; k < n; k++) {
      const u = start + k, P = (o, v) => [c.a[0] + c.ux * (u + o) - c.uz * v, Y_PAINT + 0.006, c.a[1] + c.uz * (u + o) + c.ux * v];
      paint.quad(P(-0.22, c.half), P(0.22, c.half), P(0.22, -c.half), P(-0.22, -c.half), UV1, WHITE);
    }
  }

  /* ---------------------------------------------------------------- buildings */
  const quads = () => { const m = new Map(); return { at: (x, z) => { const k = Math.floor((x + 1500) / 520) * 9 + Math.floor((z + 1500) / 520); if (!m.has(k)) m.set(k, new Geo()); return m.get(k); }, all: m }; };
  const walls = TINT.map(quads), solid = quads();
  const signs = []; // where a shop front may stand: { x, z, nx, nz, ... }
  /** outer walls and roof of a polygon between y0 and h */
  const extrude = (rings, y0, h, kind, tint, roof, { cap = true, x: X, z: Z } = {}) => {
    const W = walls[kind].at(X, Z), Q = solid.at(X, Z), bay = kind === 3 ? 5 : kind === 0 ? 3.6 : 3.8, floor = kind === 3 ? 5 : 3.5;
    const floors = Math.max(1, Math.round((h - y0) / floor)), du = Math.floor(R() * 251), dv = Math.floor(R() * 251);
    rings.forEach((r, hole) => {
      let area = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) area += r[j][0] * r[i][1] - r[i][0] * r[j][1];
      const sign = (area > 0 ? 1 : -1) * (hole ? -1 : 1);
      for (let i = 0; i < r.length; i++) {
        let a = r[i], b = r[(i + 1) % r.length];
        if (sign > 0) [a, b] = [b, a]; // a → b runs left to right as seen from the street
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
        const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, n = Math.max(1, Math.round(L / bay));
        const u = (du + i * 7) / BAYS, v = dv / BAYS;
        W.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [u, v, u + n / BAYS, v + floors / BAYS], tint);
        if (cap) { // parapet: a crisp band along the roof edge
          const o = 0.22, A = [a[0] + nx * o, a[1] + nz * o], C = [b[0] + nx * o, b[1] + nz * o];
          Q.quad([A[0], h - 0.35, A[1]], [C[0], h - 0.35, C[1]], [C[0], h + 0.75, C[1]], [A[0], h + 0.75, A[1]], UV1, roof);
          Q.quad([A[0], h + 0.75, A[1]], [C[0], h + 0.75, C[1]], [b[0] - nx * 0.25, h + 0.75, b[1] - nz * 0.25], [a[0] - nx * 0.25, h + 0.75, a[1] - nz * 0.25], UV1, roof);
          Q.quad([b[0] - nx * 0.25, h, b[1] - nz * 0.25], [a[0] - nx * 0.25, h, a[1] - nz * 0.25], [a[0] - nx * 0.25, h + 0.75, a[1] - nz * 0.25], [b[0] - nx * 0.25, h + 0.75, b[1] - nz * 0.25], UV1, roof);
        }
        // Recessed soffit, projecting fascia and a light rail above office and mall entrances.
        const lobby = cap && !hole && L > 6 && h > 6 && (kind >= 2 || kind === 1 && h > 38);
        if (lobby) {
          const P = (s, y, d) => [a[0] + nz * s + nx * d, y, a[1] - nx * s + nz * d];
          const cy = kind === 3 ? 4.55 : 4.3, ry = Math.atan2(nx, nz);
          const shade = kind === 2 ? 0x40515a : 0x5c564d;
          Q.quad(P(0, cy, 0), P(L, cy, 0), P(L, cy, 1.35), P(0, cy, 1.35), UV1, 0x292729);
          Q.quad(P(0, cy, 1.35), P(L, cy, 1.35), P(L, cy + .35, 1.35), P(0, cy + .35, 1.35), UV1, shade);
          Q.quad(P(0, cy + .35, 1.35), P(L, cy + .35, 1.35), P(L, cy + .35, 0), P(0, cy + .35, 0), UV1, roof);
          B.glow.quad(P(0, cy, 1.37), P(L, cy, 1.37), P(L, cy + .06, 1.37), P(0, cy + .06, 1.37), UV1, [.55, .37, .22]);
          // Lobby windows, recessed doors and vertical sunshades. The deep
          // stone ribs all line up with upper-floor mullions.
          for (let j = 0; j < n; j++) {
            const s = L * j / n, end = L * (j + 1) / n;
            const panel = (j + 3) % 6 === 0 || j === Math.floor(n / 2) ? B.d.entry : B.d.lobby;
            B.detail.quad(P(s, Y_SIDE, .065), P(end, Y_SIDE, .065), P(end, cy, .065), P(s, cy, .065), panel);
            if (j === 0 || j % (kind === 2 ? 2 : 3) || L < 13) continue;
            const width = kind === 2 ? .24 : .62;
            box(Q, ...P(s, cy / 2, .58), .59, cy, .72, roof, ry, { py: false, ny: false });
            box(Q, ...P(s, (h + cy) / 2, .22), width, h - cy, .52, tint, ry,
              { py: false, ny: false, nz: false, px: { col: shade }, nx: { col: shade } });
          }
          if (kind === 2) {
            const color = du % 3 === 0 ? [.16, .27, .37] : du % 3 === 1 ? [.46, .32, .18] : [.2, .37, .34];
            B.glow.quad(P(0, h, .26), P(L, h, .26), P(L, h + .18, .26), P(0, h + .18, .26), UV1, color);
            if (L > 12) Q.quad(P(0, cy, .22), P(.6, cy, .22), P(.6, h, .22), P(0, h, .22), UV1, shade);
          }
        }
        if (!hole && y0 < 1 && kind !== 2 && L > 5) signs.push({ a, b, L, nx, nz, h, lobby });
      }
    });
    flat(Q, rings, h + 0.02, 0xb7b6b0);
  };
  const centre = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
  const shrink = (r, [cx, cz], k) => r.map(p => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]);
  /** roof made of shrinking copies of the outline: rings of [scale, height] */
  const loft = (geo, r, c, steps, col) => {
    let area = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) area += r[j][0] * r[i][1] - r[i][0] * r[j][1];
    const o = area > 0 ? r.slice().reverse() : r;
    for (let s = 1; s < steps.length; s++) {
      const A = shrink(o, c, steps[s - 1][0]), D = shrink(o, c, steps[s][0]), y = steps[s - 1][1], v = steps[s][1];
      for (let i = 0; i < o.length; i++) { const n = (i + 1) % o.length; geo.quad([A[i][0], y, A[i][1]], [A[n][0], y, A[n][1]], [D[n][0], v, D[n][1]], [D[i][0], v, D[i][1]], UV1, typeof col === 'function' ? col(s, i) : col); }
    }
    flat(geo, [shrink(o, c, steps[steps.length - 1][0])], steps[steps.length - 1][1], typeof col === 'function' ? col(steps.length, 0) : col);
  };
  for (const b of map.buildings) {
    const c = centre(b.rings[0]), at = { x: c[0], z: c[1] }, tint = TINT[b.kind][Math.floor(R() * TINT[b.kind].length)];
    if (b.name === DOME) {
      extrude(b.rings, 0, b.h, 3, 0xe6e0d6, 0xb08a5c, at);
      loft(solid.at(...c), b.rings[0], c, [[1.01, b.h], [0.97, b.h + 7], [0.88, b.h + 15], [0.72, b.h + 23], [0.5, b.h + 29], [0.25, b.h + 32]], (s, i) => ((s + i) % 2 ? 0xc39a66 : 0xb58b58));
    } else if (b.name === HALL) { // 黃色翹簷大屋頂
      extrude([shrink(b.rings[0], c, 0.8)], 0, 15, 3, 0xe8ded0, 0xd8a02c, { ...at, cap: false });
      loft(solid.at(...c), b.rings[0], c, [[0.8, 13], [1.0, 16.5], [0.99, 17.6], [0.8, 20.5], [0.62, 26], [0.5, 31]], (s) => (s < 3 ? 0xc78a22 : 0xe9ae34));
    } else {
      const hall = b.name === '臺北市政府';
      extrude(b.rings, 0, b.h, b.kind, hall ? 0xb8a89d : tint, hall ? 0x85736a : b.kind === 2 ? 0x55707f : b.kind === 0 ? [0x8d8378, 0xa39a8c, 0x7f8a86][Math.floor(R() * 3)] : 0x969693, at);
      const Q = solid.at(...c), big = Math.abs(b.rings[0].reduce((s, p, i, r) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
      if (big > 90 && b.kind !== 3) { // rooftop: stair house, water tank or plant room, only where the outline covers it
        const [x, z] = c, o = { x, z, r: 3 }; world.walls.push(o); // the centre of a concave outline may lie outside
        if (Math.hypot(o.x - x, o.z - z) < 0.01 && inside(b.rings[0], x, z)) {
          box(Q, x, b.h + 1.5, z, 4.4, 3, 3.6, 0xd6d1c6, 0.3); if (b.kind === 0) { cyl(Q, x + 1, b.h + 3, z, 0.9, 0.9, 1.9, 10, 0xcfd6da); if (R() < 0.35) box(Q, x - 1, b.h + 1.6, z + 4.2, 6, 3.2, 4, [0x5e8f6e, 0xb4573f, 0x7d93a8][Math.floor(R() * 3)], 0.3); }
        }
      }
    }
  }
  function inside(r, x, z) { let q = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) q = !q; return q; }

  /* 台北 101: a tapering base, eight flared segments of eight floors, crown and spire; 508 m */
  (function taipei101() {
    const { x, z } = TOWER, W = walls[2].at(x, z), Q = solid.at(x, z), GLASS = 0x63998c, TRIM = 0x728a83;
    const ring = (a, k = 0.16) => { const c = a * k; return [[-a + c, a], [a - c, a], [a, a - c], [a, -a + c], [a - c, -a], [-a + c, -a], [-a, -a + c], [-a, a - c]].map(p => [x + p[0], z + p[1]]); };
    const tube = (geo, r0, y0, r1, y1, col, n = 0) => {
      const A = ring(r0), C = ring(r1), v = Math.floor(y0 / 3.1) / BAYS;
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8, w = Math.max(1, Math.round(Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]) / 3.4)) / BAYS;
        const u = (i * 17 + n) / BAYS;
        geo.quad([A[i][0], y0, A[i][1]], [A[j][0], y0, A[j][1]], [C[j][0], y1, C[j][1]], [C[i][0], y1, C[i][1]], n ? [u, v, u + w, v + n / BAYS] : UV1, col);
      }
    };
    const deck = (r, y, col) => flat(Q, [ring(r)], y, col);
    tube(W, 31, 0, 24.5, 112, GLASS, 27); tube(Q, 25.6, 110, 25.6, 114, TRIM); deck(25.6, 114, TRIM);
    const jade = [.15, .46, .41], gold = [.79, .57, .32];
    tube(B.glow, 25.75, 111.3, 25.75, 112.2, jade);
    for (let k = 0; k < 8; k++) {
      const y = 114 + k * 34.4;
      tube(W, 21.5, y, 26.6, y + 32, GLASS, 8); tube(Q, 27.4, y + 31.4, 27.4, y + 33.6, TRIM); deck(27.4, y + 33.6, TRIM);
      tube(B.glow, 27.6, y + 31.5, 27.6, y + 32.1, jade);
      // Chamfer lighting and the bronze 如意 beneath each eave.
      const foot = ring(21.7), lip = ring(26.8);
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const rim = (r, dy, width) => {
          const ax = r[i][0], az = r[i][1], ux = r[j][0] - ax, uz = r[j][1] - az;
          const d = width / Math.hypot(ux, uz);
          return [ax + ux * d, y + dy, az + uz * d];
        };
        B.glow.quad(rim(foot, 0, 0), rim(foot, 0, .52), rim(lip, 31.5, .52), rim(lip, 31.5, 0), UV1, jade);
      }
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const P = frame(x + dx * 27, y + 27, z + dz * 27, Math.atan2(dx, dz));
        for (const side of [-1, 1]) {
          const stem = [[0, -2.2], [3.7, .3], [3.7, 1.6], [1.4, 1.6], [1.4, .55]];
          for (let i = 1; i < stem.length; i++) {
            const end = j => P(stem[j][0] * side, stem[j][1], 0);
            beam(Q, end(i - 1), end(i), .74, 0xa78c60);
          }
        }
      }
    }
    let y = 114 + 8 * 34.4;
    for (const [r, h, n] of [[17, 26, 7], [12.5, 18, 5], [8, 13, 3]]) {
      tube(W, r, y, r * 0.96, y + h, GLASS, n);
      y += h;
      tube(Q, r + .6, y - 1.4, r + .6, y, TRIM);
      tube(B.glow, r + .75, y - 1.25, r + .75, y - .3, gold);
      deck(r + .6, y, TRIM);
    }
    cyl(Q, x, y, z, 1.6, 3.4, 20, 10, TRIM); cyl(Q, x, y + 20, z, 0.5, 1.4, 508 - y - 20, 8, 0xe7ebe6);
    box(B.glow, x, 508, z, 1.6, 2.1, 1.6, [3, 0.4, 0.3]);
    world.landmarks.push({ id: '101', name: '台北 101', x, z });
  })();

  /* ground floors: 騎樓 shop fronts and signboards on walls that face a street */
  const kinds = ['shopGoods', 'shopFood', 'shopGlass', 'shutter', 'shopGlass', 'motor'];
  for (const w of signs) {
    const mx = (w.a[0] + w.b[0]) / 2 + w.nx * 4, mz = (w.a[1] + w.b[1]) / 2 + w.nz * 4, near = map.near(mx, mz, 13)[0];
    if (!near || Math.abs(Math.sin(near.h) * w.nx + Math.cos(near.h) * w.nz) > 0.75) continue;
    const n = Math.floor((w.L - 0.6) / 4.2), ux = (w.b[0] - w.a[0]) / w.L, uz = (w.b[1] - w.a[1]) / w.L, pad = (w.L - n * 4.2) / 2, ry = Math.atan2(w.nx, w.nz);
    for (let k = 0; k < n; k++) {
      if (R() < 0.14) continue;
      const s0 = pad + k * 4.2 + 0.15, s1 = s0 + 3.9, o = 0.07, P = (s, y, d = o) => [w.a[0] + ux * s + w.nx * d, y, w.a[1] + uz * s + w.nz * d];
      const kind = kinds[Math.floor(R() * kinds.length)], shop = B.shops[Math.floor(R() * B.shops.length)], y0 = Y_SIDE, m = P((s0 + s1) / 2, 0, 0.25);
      const color = kind === 'shutter' ? [0xd7dde0, 0xb9c7cf, 0xd8cdb8][Math.floor(R() * 3)] : 0xffffff;
      const blade = w.h > 11 && R() < .2 ? B.shops[Math.floor(R() * B.shops.length)] : null;
      if (w.lobby) continue;
      B.detail.quad(P(s0, y0), P(s1, y0), P(s1, 3.15), P(s0, 3.15), B.d[kind], color);
      if (w.h > 5) {
        B.signBox(m[0], 3.57, m[2], 3.68, .79, .24, ry, B.hSign(...shop));
        box(B.solid, ...P(s0 + 1.95, 3.12, .4), 4.16, .1, .87, 0x555653, ry, { nz: false });
      }
      if (blade) {
        const q = P(s1, 0, .62);
        B.signBox(q[0], 5.56, q[2], .18, 2.38, .89, ry, B.vSign(...blade), 'sides');
        box(B.solid, ...P(s1, 5.56, .09), .13, 2, .22, 0x393f44, ry);
      }
    }
  }

  /* beyond the edge of the map: plain blocks, with the streets running on into the haze */
  const exits = map.nodes.map((n, k) => ({ n, k })).filter(({ n }) => Math.min(n.x - x0, x1 - n.x, n.z - z0, z1 - n.z) < 1.2).map(({ n, k }) => {
    const e = map.edges.find(q => q.a === k || q.b === k); if (!e) return null;
    const p = e.a === k ? e.p : e.p.slice().reverse(), L = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1;
    return { x: n.x, z: n.z, dx: (p[0][0] - p[1][0]) / L, dz: (p[0][1] - p[1][1]) / L, w: e.w };
  }).filter(Boolean);
  for (const q of exits) {
    const rx = -q.dz * q.w / 2, rz = q.dx * q.w / 2, X = q.x + q.dx * 620, Z = q.z + q.dz * 620;
    far.quad([q.x - rx, 0.02, q.z - rz], [q.x + rx, 0.02, q.z + rz], [X + rx, 0.02, Z + rz], [X - rx, 0.02, Z - rz], UV1, 0x6b7484);
  }
  for (let x = -1290; x < 1290; x += 46) for (let z = -1290; z < 1290; z += 46) {
    const X = x + R() * 10, Z = z + R() * 10, w = 22 + R() * 14, d = 20 + R() * 14;
    if (X > x0 - 26 && X < x1 + 26 && Z > z0 - 26 && Z < z1 + 26) continue;
    if (exits.some(q => { const a = (X - q.x) * q.dx + (Z - q.z) * q.dz; return a > -30 && Math.abs((X - q.x) * q.dz - (Z - q.z) * q.dx) < q.w / 2 + 24; })) continue;
    if (R() < 0.08 || (X > 820 && Z > 560)) continue; // 象山 in the south-east
    const h = R() < 0.1 ? 45 + R() * 40 : 12 + R() * 22, kind = h > 40 ? 1 : 0;
    extrude([[[X - w / 2, Z - d / 2], [X + w / 2, Z - d / 2], [X + w / 2, Z + d / 2], [X - w / 2, Z + d / 2]]], -0.5, h, kind, TINT[kind][Math.floor(R() * TINT[kind].length)], 0x9a948a, { cap: false, x: X, z: Z });
  }
  ridges(B.solidNS, { gap: -1, k: 2.7 });

  /* ---------------------------------------------------------------- signals */
  const lampCol = { r: new THREE.Color(2.6, 0.16, 0.1), y: new THREE.Color(2.8, 1.7, 0.2), g: new THREE.Color(0.15, 2.3, 1.15), off: new THREE.Color(0x1f2a24) };
  const lampSpots = [], heads = [], pedHeads = [];
  const onRoad = (x, z) => map.on('road', x, z);
  /** signal on an arm over the lanes; (px, pz) foot of the pole, r: unit vector to the driver's right, arm: length */
  const signal = (ix, phase, px, pz, h, arm, name) => {
    const rx = -Math.cos(h), rz = Math.sin(h), ry = h + Math.PI, y = 6.2;
    cyl(B.solid, px, 0.1, pz, 0.13, 0.19, 6.5, 8, POLE); colliders.circles.push({ x: px, z: pz, r: 0.35, kind: 'pole' });
    beam(B.solid, [px, y, pz], [px - rx * arm, y + 0.12, pz - rz * arm], 0.15, POLE);
    const hx = px - rx * (arm - 1.2), hz = pz - rz * (arm - 1.2), T = frame(hx, y, hz, ry), lamps = {};
    box(B.solid, hx, y, hz, 2.4, 0.9, 0.5, HOUSING, ry); hull(B.outline, hx, y, hz, 2.4, 0.9, 0.5, 0.06, ry);
    ['r', 'y', 'g'].forEach((k, n) => { lamps[k] = lampSpots.length; lampSpots.push({ p: T((n - 1) * 0.75, 0, 0.26), ry }); const v = T((n - 1) * 0.75, 0.37, 0.42); box(B.solid, v[0], v[1], v[2], 0.72, 0.05, 0.34, HOUSING, ry); });
    const cd = T(-1.62, 0, 0); box(B.solid, cd[0], cd[1], cd[2], 0.8, 0.8, 0.46, HOUSING, ry); hull(B.outline, cd[0], cd[1], cd[2], 0.8, 0.8, 0.46, 0.05, ry);
    heads.push({ ix, phase, lamps, state: null, d10: SIG.digit(T(-1.78, 0, 0.235), ry, 0.27, 0.43), d1: SIG.digit(T(-1.46, 0, 0.235), ry, 0.27, 0.43) });
    if (name && arm > 5.5) { const q = T(arm - 2.8, -0.05, 0.12); S.rect(q[0], q[1], q[2], 2.7, 0.9, ry, S.plate(name), 0.05); }
  };
  /** first spot to the right of (x, z) that is off the carriageway: metres to go */
  const kerbAt = (x, z, rx, rz, from) => { let r = from; while (r < from + 16 && onRoad(x + rx * r, z + rz * r)) r += 0.5; return r + 0.9; };
  for (const ix of map.signals) {
    const names = [0, 1].map(p => { const e = ix.approaches.filter(a => a.phase !== p && a.way.e.name).sort((a, b) => a.way.e.c - b.way.e.c)[0]?.way.e; return e ? { zh: e.name, en: e.en } : null; });
    for (const ap of ix.approaches) {
      const { way } = ap, mid = way.e.one ? 0 : way.e.w / 4, [x, z, h] = map.at(way, ap.s, mid), fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx;
      const farthest = Math.max(...ix.nodes.map(n => (map.nodes[n].x - x) * fx + (map.nodes[n].z - z) * fz)), half = way.e.one ? way.e.w / 2 : way.e.w / 4;
      const D = Math.max(15, Math.min(58, farthest + 11)), X = x + fx * D, Z = z + fz * D, r = kerbAt(X, Z, rx, rz, Math.min(3, half));
      const farOk = r < 15.5 && !map.near(X + rx * r, Z + rz * r, -0.2).length;
      if (farOk) signal(ix, ap.phase, X + rx * r, Z + rz * r, h, Math.max(3, Math.min(9.5, r + 0.5)), names[ap.phase]);
      if (!farOk || D > 40) { const n = kerbAt(x, z, rx, rz, half - 0.5); signal(ix, ap.phase, x + rx * n, z + rz * n, h, Math.min(5.4, n), null); }
    }
  }
  const pedPole = (c, end) => {
    const p = end ? c.b : c.a, k = end ? 1 : -1, x = p[0] + c.ux * k * 0.7 - c.uz * 2.7, z = p[1] + c.uz * k * 0.7 + c.ux * 2.7, ry = Math.atan2(-c.ux * k, -c.uz * k);
    if (onRoad(x, z)) return;
    cyl(B.solid, x, 0.15, z, 0.07, 0.08, 3, 6, POLE); colliders.circles.push({ x, z, r: 0.16, kind: 'pole' });
    const T = frame(x, 2.75, z, ry), c0 = T(0, 0, 0.16); box(B.solid, c0[0], c0[1], c0[2], 0.96, 1.08, 0.26, HOUSING, ry);
    pedHeads.push({ ix: c.ix, phase: 1 - c.phase, red: SIG.lens(T(-0.22, 0.25, 0.3), ry, 0.42), green: SIG.lens(T(-0.22, -0.25, 0.3), ry, 0.42), d10: SIG.digit(T(0.12, -0.02, 0.3), ry, 0.22, 0.36), d1: SIG.digit(T(0.35, -0.02, 0.3), ry, 0.22, 0.36) });
  };
  for (const c of map.crossings) if (c.ix && !c.diag) { pedPole(c, false); pedPole(c, true); }

  /* speed limits, and the plate at the mouth of every named side street */
  for (const way of map.ways) {
    if (!way || way.hi - way.lo < 90 || way.e.c > 4) continue;
    const s = way.lo + 26, [x, z, h] = map.at(way, s), rx = -Math.cos(h), rz = Math.sin(h), r = way.e.w / 2 + 0.9, X = x + rx * r, Z = z + rz * r;
    if (onRoad(X, Z)) continue;
    B.prop('pole', X, Z, 0.22, () => { cyl(B.solid, X, 0.1, Z, 0.06, 0.06, 2.5, 6, POLE); S.shape(X - Math.sin(h) * 0.1, 2.75, Z - Math.cos(h) * 0.1, 0.95, 0.95, h + Math.PI, S.speedMax(way.e.limit), S.discBack()); });
  }
  for (const [x, z] of map.metro) { // 捷運出入口: a glass canopy with a plate
    if (onRoad(x, z) || map.near(x, z, 1.5).length) continue;
    const h = map.near(x, z, 9)[0]?.h || 0, T = frame(x, 0, z, h), c = T(0, 1.4, 0), s = T(0, 3.05, 2.35);
    box(B.detail, c[0], c[1], c[2], 2.6, 2.5, 4.4, 0xdcebf2, h, { px: { uv: B.d.shopGlass }, nx: { uv: B.d.shopGlass }, nz: { uv: B.d.shopGlass }, pz: false, py: false, ny: false });
    box(B.solid, c[0], 2.75, c[2], 3, 0.2, 4.8, 0x5b6b7d, h); S.rect(s[0], s[1], s[2], 2.4, 0.6, h, S.label('mrt', 256, 64, '#1d5fb8', [['捷運出入口', 34, 38]]), 0.1);
    for (const o of [-1.4, 0, 1.4]) { const q = T(0, 0, o); colliders.circles.push({ x: q[0], z: q[2], r: 1.2, kind: 'building' }); }
  }

  /* ---------------------------------------------------------------- trees, lamps, parked scooters */
  const hedge = rng(317), planters = new Map();
  // Place clipped shrubs only on wide, uninterrupted pavement beside an existing tree.
  for (const t of map.trees) {
    if (t.park) continue;
    const curb = map.near(t.x, t.z, 2.7)[0];
    if (!curb || !curb.e.major || curb.e.w < 13 || curb.d < curb.e.w / 2 + .94 || hedge() < .21) continue;
    const ry = curb.h + Math.PI / 2, P = frame(t.x, Y_SIDE, t.z, ry);
    const a = hedge.range(1.4, 2.55), h = hedge.range(.66, 1.04);
    const blocked = (s, d) => {
      const [x, , z] = P(s, 0, d);
      return onRoad(x, z) || !map.on('side', x, z);
    };
    if (blocked(a, .68) || blocked(-a, .68) || blocked(a, -.68) || blocked(-a, -.68)) continue;
    // A tree and its planter share one collider, tilt and reset together.
    planters.set(t, B.prop('tree', t.x, t.z, .68, () => {
      box(B.solid, ...P(0, .11, 0), a * 2, .26, 1.24, 0x8c8982, ry,
        { py: { col: 0x4f493f }, ny: false });
      for (const d of [-.47, 0, .47]) {
        const y = h - Math.abs(d) * .26;
        B.detail.quad(P(-a, .23, d), P(a, .23, d), P(a, y, d), P(-a, y, d), B.d.hedge);
      }
      for (const s of [-a, a]) {
        B.detail.quad(P(s, .23, -.47), P(s, .23, .47), P(s, h - .12, .47), P(s, h - .12, -.47), B.d.hedge);
      }
    }));
  }
  const key = (t) => Math.floor((t.x + 800) / 300) * 8 + Math.floor((t.z + 800) / 300);
  const bind = (mesh, items) => items.forEach((it, n) => { if (it.prop) it.prop.inst.push({ im: mesh, n }); });
  const trees = map.trees.map(t => {
    const s = t.park ? 1 + R() * 0.7 : 0.95 + R() * 0.4, it = { x: t.x, z: t.z, s, kind: [0, 0, 1, 3, 3, 4][Math.floor(R() * 6)], rot: R() * 6.28 };
    it.prop = planters.get(t) || B.prop(t.park ? 'mature' : 'tree', t.x, t.z, t.park ? .45*s : .35, () => {});
    return it;
  });
  plant(scene, trees, { isOuter: () => true, onInst: bind, key, ground: Y_SIDE - 0.05 });
  const post = new Geo(), head = new Geo();
  cyl(post, 0, 0, 0, 0.085, 0.13, 7.2, 8, POLE, { caps: false }); cyl(post, 0, 0, 0, 0.2, 0.24, 0.5, 8, 0x59637f);
  for (const [a, b, c, d] of [[0, 7.15, 0.4, 7.7], [0.4, 7.7, 1.3, 7.95], [1.3, 7.95, 2.4, 8]]) beam(post, [0, b, a], [0, d, c], 0.12, POLE);
  box(post, 0, 8.03, 2.7, 0.4, 0.1, 1.05, 0x59637f); box(head, 0, 7.96, 2.7, 0.32, 0.06, 0.9, 0xffffff);
  const headMat = new THREE.MeshBasicMaterial();
  const lamps = map.lamps.map(l => ({ x: l.x, z: l.z, ry: Math.atan2(l.dx, l.dz), prop: B.prop('lamp', l.x, l.z, 0.3, () => {}) }));
  const lampAt = (l, m) => m.makeRotationY(l.ry).setPosition(l.x, 0.15, l.z);
  for (const [geo, mat, opts] of [[post, vertexToon(), { shadow: true }], [head, headMat, { receive: false }]]) for (const { mesh, items } of instancedTiles(scene, geo.build(), mat, lamps, lampAt, { key, ...opts })) bind(mesh, items);
  world.lamps = map.lamps.map((l, i) => [l.x + l.dx * 2.7, l.z + l.dz * 2.7, 8.11, lamps[i].prop]);
  const paints = [0x882e28, 0x344b64, 0xe2e5e3, 0x262a2d, 0xae8d54, 0x54625f, 0x899194];
  let parked = 0;
  for (const way of map.ways) {
    if (!way || way.e.c < 3 || parked > 460) continue;
    for (let s = way.lo + 9; s < way.hi - 9; s += 1.05) {
      if (Math.floor(s / 11 + way.id) % 3 === 0) { s += 6; continue; } // rows of ten with gaps for doorways
      const [x, z, h] = map.at(way, s, way.e.w / 2 + 1.25), o = { x, z, r: 0.75 };
      world.walls.push(o); if (o.x !== x || o.z !== z || onRoad(x, z)) continue;
      const it = B.scooter(x, z, h + Math.PI / 2 + (R() - 0.5) * 0.2, paints[Math.floor(R() * paints.length)]); it.prop = B.prop('scooter', x, z, 0.4, () => {}); parked++;
    }
  }

  /* ---------------------------------------------------------------- meshes */
  scene.add(roads.mesh(asphalt(ROAD, false)), sides.mesh(paving(SIDE)), lots.mesh(paving(LOT)), greens.mesh(urbanLawn(GRASS)), far.mesh(vertexToon()), paint.mesh(roadPaint()));
  if (!pools.empty) scene.add(pools.mesh(water(WATER)));
  const mats = TINT.map((_, k) => facadeMaterial(k, gradientMap));
  walls.forEach((q, k) => { for (const g of q.all.values()) scene.add(g.mesh(mats[k], { shadow: true })); });
  const plain = streetShade(vertexToon(), 'solid'); for (const g of solid.all.values()) scene.add(g.mesh(plain, { shadow: true }));
  B.finish(scene); SIG.build(scene);
  const board = S.build(); if (board.mesh) scene.add(board.mesh);
  const lampMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), lampSpots.length);
  { const M = new THREE.Matrix4(); lampSpots.forEach((l, k) => { lampMesh.setMatrixAt(k, M.makeRotationY(l.ry).setPosition(...l.p)); lampMesh.setColorAt(k, lampCol.off); }); }
  lampMesh.frustumCulled = false; scene.add(lampMesh);
  world.batches = B; world.knock = new Knock(scene, colliders, B.props);

  /* ---------------------------------------------------------------- every frame */
  const CD_RED = [1.7, 0.22, 0.16], CD_GREEN = [0.3, 1.6, 0.75], PED_RED = [1.5, 0.12, 0.08], PED_GREEN = [0.22, 1.6, 0.75], PED_OFF = [0.07, 0.07, 0.08];
  const digits = (h, n, col) => { SIG.set('digit', h.d10, n >= 10 ? (n / 10) | 0 : BLANK, col); SIG.set('digit', h.d1, n >= 0 ? n % 10 : BLANK, col); };
  world.updateSignals = (t) => {
    let dirty = false;
    for (const h of heads) {
      const st = lightFor(h.ix, h.phase, t);
      if (st !== h.state) { h.state = st; dirty = true; for (const k of ['r', 'y', 'g']) lampMesh.setColorAt(h.lamps[k], k === st ? lampCol[k] : lampCol.off); }
      digits(h, st === 'r' ? Math.min(99, Math.ceil(lightLeft(h.ix, h.phase, t))) : -1, CD_RED);
    }
    if (dirty) lampMesh.instanceColor.needsUpdate = true;
    for (const h of pedHeads) {
      const walk = lightFor(h.ix, h.phase, t) === 'g', left = walk ? lightLeft(h.ix, h.phase, t) : 0, lit = !walk || left > 4 || (t % 0.6) < 0.36;
      SIG.set('lens', h.red, STAND, walk ? PED_OFF : PED_RED); SIG.set('lens', h.green, walk && ((t * (left < 10 ? 4 : 2)) | 0) % 2 ? WALK_B : WALK_A, walk && lit ? PED_GREEN : PED_OFF);
      digits(h, walk ? Math.ceil(left) : -1, CD_GREEN);
    }
  };
  world.setNight = (k) => {
    headMat.color.setRGB(0.85 + k * 1.5, 0.86 + k * 1.05, 0.84 + k * 0.4);
    B.setNight(k); for (const m of mats) m.emissiveIntensity = k * 1.05;
    board.mat.color.setScalar(1 - k * 0.28);
  };
  world.update = (t, dt) => { world.updateSignals(t); B.update(t, dt); };
  return world;
}
