// Roadside furniture: 國道1號 晴空環線 (gantries, exit signs, km posts, ETC, sound barriers, guardrails)
// and city signage (street-name plates, 台1線 shields, blue guide signs with brown tourist tags).
import { box, cyl } from './kit.js';
import { EXITS, G, streetName } from './streets.js';

const METAL = 0x8e959e, GREEN_POST = 0x5f7f6c;

/**
 * Freeway sides. P(s, o) → world [x, z]; s = distance along travel from the connector junction
 * (positive downstream), o = offset outward from the inner (city side) edge; t = travel direction.
 */
function sides(RI) {
  return {
    N: { P: (s, o) => [-s, -(RI + o)], t: [-1, 0] },
    W: { P: (s, o) => [-(RI + o), s], t: [0, 1] },
    S: { P: (s, o) => [s, RI + o], t: [1, 0] },
    E: { P: (s, o) => [RI + o, -s], t: [0, -1] },
  };
}
const faceAngle = (t) => Math.atan2(-t[0], -t[1]);   // panel front faces traffic moving along t
const alongAngle = (t) => Math.atan2(-t[1], t[0]);   // box local +x runs along t

export function buildFreeway(B, S, colliders, { RING_IN: RI, RING_OUT: RO, HALF, CITY }) {
  const SD = sides(RI), W = RO - RI; // band width (12)
  const post = (x, z, h, r = 0.22, col = METAL) => {
    cyl(B.solid, x, 0, z, r, r * 1.15, h, 8, col);
    colliders.circles.push({ x, z, r: r + 0.15, kind: 'pole' });
  };
  /** gantry across all lanes at s; returns helper to hang panels at lateral offset o */
  const gantry = (sd, s, y = 7.6) => {
    const ry = faceAngle(sd.t);
    const a = sd.P(s, -1.7), b = sd.P(s, W + 1.7), m = sd.P(s, W / 2);
    post(a[0], a[1], y + 0.9); post(b[0], b[1], y + 0.9);
    for (const yy of [y + 0.2, y + 1.3]) box(B.solid, m[0], yy, m[1], W + 3.4, 0.22, 0.22, METAL, ry);
    for (let o = -1.2; o <= W + 1.2; o += 1.6) { const q = sd.P(s, o); box(B.solid, q[0], y + 0.75, q[1], 0.08, 1.1, 0.08, METAL, ry); }
    return (o, w, h, region) => { const q = sd.P(s - 0.35, o); S.rect(q[0], y + 0.75, q[1], w, h, ry, region, 0.12); };
  };
  const roadside = (sd, s, o, h, items) => { // items: [region, w, h, yCentre, shape?, back?]
    const q = sd.P(s, o), ry = faceAngle(sd.t);
    post(q[0], q[1], h, 0.09, METAL);
    const fx = q[0] - sd.t[0] * 0.14, fz = q[1] - sd.t[1] * 0.14; // panels hang on the traffic side of the post
    for (const [reg, w, hh, y, shape, back] of items) {
      if (shape) S.shape(fx, y, fz, w, hh, ry, reg, back); else S.rect(fx, y, fz, w, hh, ry, reg, 0.08);
    }
  };

  for (const ex of EXITS) {
    const sd = SD[ex.side];
    // advance sign (100 m before the gore, 1 unit = 1 m) and exit-now sign; exits leave on the inner (left) side
    gantry(sd, -110)(2.6, 4.9, 2.22, S.fwyAdvance(ex.no, ex.zh, ex.en, ex.via, '100 m', ex.dest));
    const g2 = gantry(sd, -42);
    g2(2.6, 4.9, 2.22, S.fwyExit(ex.no, ex.zh, ex.en, ex.via));
    g2(7.8, 3.7, 2.24, S.fwyThrough());
    // gore sign at the split, speed pair + route confirmation after the junction
    roadside(sd, -9, -2.8, 3.0, [[S.fwyGore(ex.no), 1.9, 1.3, 2.75]]);
    roadside(sd, 32, W + 2.0, 3.6, [[S.speedMax(100), 1.25, 1.25, 3.35, true, S.discBack()], [S.speedMin(60), 1.1, 1.1, 2.05, true, S.discBack()]]);
    roadside(sd, 70, W + 2.2, 3.4, [[S.fwyConfirm(), 2.7, 1.48, 2.9]]);
    // 百公尺 mileage posts 100 m either side of the junction: exit km ∓ 0.1 (e.g. 1.9 / 2.1 around exit 2)
    for (const s of [-100, 100]) roadside(sd, s, W + 1.4, 1.5, [[S.km((ex.no + s / 1000).toFixed(1)), 0.5, 0.75, 1.15]]);
  }
  // ETC gantries (W and E sides)
  for (const side of ['W', 'E']) {
    const sd = SD[side], hang = gantry(sd, 135, 6.8);
    hang(2.4, 3.1, 0.93, S.etc()); hang(7.0, 3.1, 0.93, S.etc());
    const ry = faceAngle(sd.t);
    for (const o of [2.2, 6.7]) {
      const q = sd.P(135.3, o);
      box(B.solid, q[0], 6.35, q[1], 0.9, 0.5, 0.6, 0xe9ecef, ry);
      box(B.glow, q[0], 6.2, q[1] , 0.18, 0.18, 0.66, [0.4, 0.9, 1.6], ry);
    }
  }

  // sound barriers on the outer edge of the south and east carriageways, behind the shoulder, the outer
  // guardrail and the gantry legs (o = W + 1.7), so the city skyline stays open from the freeway (solid)
  const barrier = (sd, s0, s1, o) => {
    const ra = alongAngle(sd.t), seg = 8;
    for (let s = s0; s < s1 - 0.01; s += seg) {
      const L = Math.min(seg, s1 - s), q = sd.P(s + L / 2, o), f = { uv: B.d.barrier, col: 0xffffff };
      box(B.solid, q[0], 0.55, q[1], L, 1.1, 0.5, 0xb9b2a5, ra);
      box(B.detail, q[0], 3.3, q[1], L, 4.4, 0.18, 0xffffff, ra, { pz: f, nz: f, px: false, nx: false, py: { geo: B.solid, col: 0x7d8a7c }, ny: false });
      if ((s - s0) % 16 === 0) { const p = sd.P(s, o); box(B.solid, p[0], 2.9, p[1], 0.3, 5.8, 0.4, 0x7d8a7c, ra); }
    }
    const a = sd.P(s0, o), b = sd.P(s1, o);
    box(B.solid, b[0], 2.9, b[1], 0.3, 5.8, 0.4, 0x7d8a7c, ra); // end post
    colliders.boxes.push({ x0: Math.min(a[0], b[0]) - 0.35, x1: Math.max(a[0], b[0]) + 0.35, z0: Math.min(a[1], b[1]) - 0.35, z1: Math.max(a[1], b[1]) + 0.35, kind: 'wall' });
  };
  // runs skip the roadside sign clusters after each junction (speed pair at s 32, confirmation at s 70)
  const bEnd = RI - 18; // stop short of the corner curves
  barrier(SD.S, -bEnd, -60, W + 2.6); barrier(SD.S, 80, bEnd, W + 2.6);
  barrier(SD.E, -bEnd, -60, W + 2.6); barrier(SD.E, 80, bEnd, W + 2.6);

  const NO_BOTTOM = { ny: false };
  // Split the beam at its posts. Leave the existing connector openings clear.
  const rail = (sd, s0, s1, o) => {
    const ra = alongAngle(sd.t);
    const count = Math.ceil((s1 - s0) / 6), L = (s1 - s0) / count;
    const hx = sd.t[0] ? L / 2 : .09, hz = sd.t[1] ? L / 2 : .09;
    for (let i = 0; i < count; i++) {
      const [x, z] = sd.P(s0 + (i + .5) * L, o);
      B.prop('rail', x, z, L / 2, () => {
        box(B.solid, x, .78, z, L - .02, .3, .1, 0xd3d8dc, ra);
        box(B.solid, x, .4, z, .12, .8, .12, 0x9aa1a8, ra, NO_BOTTOM);
      }, { x0:x-hx, x1:x+hx, z0:z-hz, z1:z+hz, top:.93 });
    }
  };
  for (const k of ['N', 'W', 'S', 'E']) {
    if (k === 'E') {
      rail(SD[k], -RO, -15, W + 0.3);
      rail(SD[k], 15, RO, W + 0.3);
    } else rail(SD[k], -RO, RO, W + 0.3);
    for (const [a, b] of [[-RI, -9], [9, RI]]) rail(SD[k], a, b, -0.35);
  }

  // connector gantries: 國道入口 outbound, 歡迎光臨 inbound
  for (const u of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const d = CITY + 24, r = [-u[1], u[0]]; // right of outbound travel
    const c = [u[0] * d, u[1] * d], ryOut = faceAngle(u), ryIn = faceAngle([-u[0], -u[1]]);
    const P = (lat) => [c[0] + r[0] * lat, c[1] + r[1] * lat];
    const a = P(-HALF - 2.4), b = P(HALF + 2.4);
    post(a[0], a[1], 7.4); post(b[0], b[1], 7.4);
    for (const yy of [6.6, 7.6]) box(B.solid, c[0], yy, c[1], 2 * HALF + 5, 0.22, 0.22, METAL, ryOut);
    const o = P(3), i = P(-3);
    S.rect(o[0], 7.1, o[1], 5.0, 1.88, ryOut, S.entrance(), 0.12);
    S.rect(i[0], 7.1, i[1], 5.0, 1.88, ryIn, S.welcome(), 0.12);
  }
}

/* ------------------------------------------------------------------ city signage */

/** cross-street plate on a signal mast arm. (dx,dz) travel dir, (px,pz) pole, (rx,rz) driver's right */
export function armPlate(S, ix, dx, dz, px, pz, rx, rz) {
  const ry = Math.atan2(-dx, -dz);
  const vert = dz !== 0; // travelling along z → crossing the horizontal street
  const nm = (side) => vert ? streetName('h', ix.cz, ix.cx + side * rx * 20) : streetName('v', ix.cx, ix.cz + side * rz * 20);
  const L = nm(-1), Rt = nm(1);
  if (!L || !Rt) return;
  if (L.zh === Rt.zh) { S.rect(px - rx * 2.3, 6.82, pz - rz * 2.3, 2.4, 0.8, ry, S.plate(L), 0.06); }
  else S.rect(px - rx * 2.95, 6.8, pz - rz * 2.95, 4.0, 0.75, ry, S.splitPlate(L, Rt), 0.06);
}

export function buildCitySigns(B, S, colliders, { intersections, HALF }) {
  const post = (x, z, h, r = 0.08) => { cyl(B.solid, x, 0, z, r, r, h, 8, METAL); colliders.circles.push({ x, z, r: 0.25, kind: 'pole' }); };
  // corner name posts at stop / unsignalled junctions (two-sided plates parallel to each street)
  for (const ix of intersections) {
    if (ix.type === 'signal') continue;
    const sx = ix.cx === 0 ? 1 : -Math.sign(ix.cx), sz = ix.cz === 0 ? 1 : -Math.sign(ix.cz);
    const x = ix.cx + sx * (HALF + 1.7), z = ix.cz + sz * (HALF + 1.7);
    const v = streetName('v', ix.cx, ix.cz + sz * 10), h = streetName('h', ix.cz, ix.cx + sx * 10);
    B.prop('pole', x, z, 0.25, () => {
      cyl(B.solid, x, 0, z, 0.08, 0.08, 4.3, 8, METAL);
      if (v) S.both(x, 3.55, z, 2.1, 0.7, Math.PI / 2, S.plate(v), 0.06);
      if (h) S.both(x, 4.3, z, 2.1, 0.7, 0, S.plate(h), 0.06);
    });
  }
  // 台1線 shields along 中山路 (x = 0), both directions
  const front = (x, z, ry, d = 0.11) => [x + Math.sin(ry) * d, z + Math.cos(ry) * d]; // panel face clear of the post
  const shield = (x, z, ry) => B.prop('pole', x, z, 0.25, () => { cyl(B.solid, x, 0, z, 0.08, 0.08, 2.6, 8, METAL); const [fx, fz] = front(x, z, ry); S.shape(fx, 2.95, fz, 0.86, 1.0, ry, S.prov(1), S.provBack()); });
  for (const z of [G + 36, 36, -34, -G - 22]) shield(HALF + 1.4, z, 0);
  for (const z of [-G - 36, -36, 34, G + 34]) shield(-HALF - 1.4, z, Math.PI);
  // blue cantilever guide signs on the four approaches to the freeway connectors
  const guide = (x, z, t, cols, key) => {
    const ry = Math.atan2(-t[0], -t[1]), r = [-t[1], t[0]];
    cyl(B.solid, x, 0, z, 0.2, 0.24, 7.9, 10, METAL); colliders.circles.push({ x, z, r: 0.45, kind: 'pole' });
    const arm = 6.6, mx = x - r[0] * arm / 2, mz = z - r[1] * arm / 2;
    box(B.solid, mx, 7.55, mz, arm + 0.3, 0.2, 0.2, METAL, ry);
    const px = x - r[0] * 4.4, pz = z - r[1] * 4.4;
    S.rect(px, 6.55, pz, 5.3, 2.0, ry, S.guide(key, cols), 0.14);
  };
  const FWY = { ang: 0, zh: '國道1號', en: 'Freeway No.1' };
  const gd = 2 * G - 22; // 22 m before the last junction on each approach
  guide(HALF + 1.6, -gd, [0, -1], [{ ang: -Math.PI / 2, zh: '延平路', en: 'Yanping Rd.', dest: '晴空老街' }, FWY, { ang: Math.PI / 2, zh: '延平路', en: 'Yanping Rd.' }], 'n');
  guide(-gd, -HALF - 1.6, [-1, 0], [{ ang: -Math.PI / 2, zh: '和平路', en: 'Heping Rd.' }, FWY, { ang: Math.PI / 2, zh: '和平路', en: 'Heping Rd.', dest: '晴空老街' }], 'w');
  guide(-HALF - 1.6, gd, [0, 1], [{ ang: -Math.PI / 2, zh: '仁愛路', en: "Ren'ai Rd." }, FWY, { ang: Math.PI / 2, zh: '仁愛路', en: "Ren'ai Rd.", dest: '晴空宮' }], 's');
  guide(gd, HALF + 1.6, [1, 0], [{ ang: -Math.PI / 2, zh: '信義路', en: 'Xinyi Rd.', dest: '號誌塔' }, FWY, { ang: Math.PI / 2, zh: '信義路', en: 'Xinyi Rd.' }], 'e');
  // 30 km/h at the hot-spring street entrances (zone edges x = -G + 6, z = -2G + 12), each announced 40 m
  // earlier by a 30 sign with a 前方 40 公尺 plate so drivers coming off 50 km/h streets can slow down
  const sp = (x, z, ry, ahead) => {
    post(x, z, 2.6); const [fx, fz] = front(x, z, ry);
    S.shape(fx, 3.05, fz, 1.0, 1.0, ry, S.speedMax(30), S.discBack());
    if (ahead) S.rect(fx, 2.33, fz, 1.0, 0.36, ry, S.aheadPlate(ahead), 0.04);
  };
  const zs = -2 * G - HALF - 1.6, zn = -2 * G + 14;
  sp(-G + 12, zs, Math.PI / 2); sp(-G + 52, zs, Math.PI / 2, 40);                            // 延平路 westbound
  sp(-2 * G + HALF + 1.6, zn, 0); sp(-2 * G + HALF + 1.6, zn + 40, 0, 40);                   // 和平路 northbound
  sp(-G + HALF + 1.6, zn, 0); sp(-G + HALF + 1.6, zn + 40, 0, 40);                           // 民權路 northbound
}
