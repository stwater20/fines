// Low-poly models for everything that moves in the street: cars, vans, buses, scooters and people.
// Each model is one merged body (toon), one lamp mesh (unlit) and optionally one decal mesh, drawn by fleet.js
// with a single instanced call per part. Local +z is forwards, +x is the driver's left, y = 0 is the ground.
import * as THREE from 'three';
import { Geo, Atlas, text, rr } from './kit.js';

/** paint slots: vertices in slot 1–3 are multiplied by the instance's colour 1–3 (0 keeps the baked colour) */
export const OWN = 0, C1 = 1, C2 = 2, C3 = 3;
/** lamp slots, scaled per instance by fleet.js */
export const HEAD = 1, TAIL = 2, LEFT = 3, RIGHT = 4, STEADY = 0;

const INK = 0x232a3d, DARK = 0x1c2130, TYRE = 0x20242f, RIM = 0xc9d2de, CHROME = 0xdfe5ee, GLASS = 0x35507c, GLASS_HI = 0x6f9ccb;

/** Geo with a paint slot, a limb (swing direction and hinge height) and an outline flag on every vertex. */
export class ModelGeo extends Geo {
  constructor() { super(); this.s = []; this.l = []; this.o = []; this.slot = OWN; this.limb = [0, 0]; this.edge = true; }
  tag(n) { for (let k = 0; k < n; k++) { this.s.push(this.slot); this.l.push(this.limb[0], this.limb[1]); this.o.push(this.edge ? 1 : 0); } }
  quad(a, b, c, d, uv, col) { super.quad(a, b, c, d, uv, col); this.tag(4); }
  tri(a, b, c, col, uv) { super.tri(a, b, c, col, uv); this.tag(3); }
  /** quad wound so that it faces away from ref */
  face(a, b, c, d, col, ref) {
    const n = normal(a, b, d), m = [(a[0] + c[0]) / 2 - ref[0], (a[1] + c[1]) / 2 - ref[1], (a[2] + c[2]) / 2 - ref[2]];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0) this.quad(a, b, c, d, undefined, col); else this.quad(b, a, d, c, undefined, col);
  }
  /** run fn with other slot / edge / limb settings */
  with(opts, fn) {
    const keep = [this.slot, this.edge, this.limb];
    if (opts.slot != null) this.slot = opts.slot;
    if (opts.edge != null) this.edge = opts.edge;
    if (opts.limb) this.limb = opts.limb;
    fn();
    [this.slot, this.edge, this.limb] = keep;
  }
  build() {
    const g = super.build();
    g.setAttribute('aSlot', new THREE.Float32BufferAttribute(this.s, 1));
    g.setAttribute('aLimb', new THREE.Float32BufferAttribute(this.l, 2));
    return g;
  }
  /** inverted hull of the outlined faces: vertices sharing a position are welded and pushed out by t metres */
  outline(t = 0.045) {
    const at = new Map(), key = (k) => `${this.p[k * 3].toFixed(3)},${this.p[k * 3 + 1].toFixed(3)},${this.p[k * 3 + 2].toFixed(3)}`;
    for (let k = 0; k < this.v; k++) {
      if (!this.o[k]) continue;
      const id = key(k); let e = at.get(id);
      if (!e) at.set(id, e = { n: [], sum: [0, 0, 0] });
      const n = [this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]];
      if (e.n.some(m => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.99)) continue;
      e.n.push(n); for (let i = 0; i < 3; i++) e.sum[i] += n[i];
    }
    for (const e of at.values()) {
      const L = Math.hypot(...e.sum) || 1; e.sum = e.sum.map(v => v / L);
      const c = e.n.reduce((a, n) => a + n[0] * e.sum[0] + n[1] * e.sum[1] + n[2] * e.sum[2], 0) / e.n.length;
      e.k = t / Math.max(0.45, c);
    }
    const pos = [], limb = [], idx = [], map = new Int32Array(this.v).fill(-1);
    for (let k = 0; k < this.v; k++) {
      if (!this.o[k]) continue;
      const e = at.get(key(k));
      map[k] = pos.length / 3;
      for (let i = 0; i < 3; i++) pos.push(this.p[k * 3 + i] + e.sum[i] * e.k);
      limb.push(this.l[k * 2], this.l[k * 2 + 1]);
    }
    for (const i of this.i) if (map[i] >= 0) idx.push(map[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLimb', new THREE.Float32BufferAttribute(limb, 2));
    g.setIndex(idx);
    return g;
  }
}
function normal(a, b, d) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}
const shade = (k) => [k, k, k];

/* ------------------------------------------------------------------ primitives */
function bx(m, x, y, z, w, h, d, col, rx = 0) {
  const c = Math.cos(rx), s = Math.sin(rx);
  const P = (a, b, e) => { const yy = b * h / 2, zz = e * d / 2; return [x + a * w / 2, y + yy * c - zz * s, z + yy * s + zz * c]; };
  const ref = [x, y, z];
  for (const k of [-1, 1]) {
    m.face(P(k, -1, 1), P(k, -1, -1), P(k, 1, -1), P(k, 1, 1), col, ref);
    m.face(P(-1, k, 1), P(1, k, 1), P(1, k, -1), P(-1, k, -1), col, ref);
    m.face(P(-1, -1, k), P(1, -1, k), P(1, 1, k), P(-1, 1, k), col, ref);
  }
}
/** ellipsoid with smooth normals; v0–v1 keep only a slice (0 = bottom, 1 = top) */
function ball(m, x, y, z, rx, ry, rz, col, { seg = 12, rows = 7, v0 = 0, v1 = 1, tilt = 0 } = {}) {
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const P = (u, v) => {
    const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI;
    const n = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
    const R = (q) => [q[0], q[1] * ct - q[2] * st, q[1] * st + q[2] * ct];
    const p = R([n[0] * rx, n[1] * ry, n[2] * rz]);
    return { p: [x + p[0], y + p[1], z + p[2]], n: R(n) };
  };
  for (let r = 0; r < rows; r++) for (let k = 0; k < seg; k++) {
    const a = v0 + (v1 - v0) * r / rows, b = v0 + (v1 - v0) * (r + 1) / rows;
    const q = [P(k / seg, a), P((k + 1) / seg, a), P((k + 1) / seg, b), P(k / seg, b)];
    m.quad(q[0].p, q[1].p, q[2].p, q[3].p, undefined, col);
    q.forEach((e, i) => { const o = (m.v - 4 + i) * 3; m.n[o] = e.n[0]; m.n[o + 1] = e.n[1]; m.n[o + 2] = e.n[2]; });
  }
}
/** disc facing ±x (wheels) */
function disc(m, x, y, z, r, col, side, seg = 14, from = 0, to = Math.PI * 2) {
  for (let k = 0; k < seg; k++) {
    const a = from + k / seg * (to - from), b = from + (k + 1) / seg * (to - from);
    const P = (t) => [x, y + Math.cos(t) * r, z + Math.sin(t) * r * side];
    m.tri([x, y, z], P(a), P(b), col);
  }
}
function wheel(m, x, z, r, w, side, spokes = 6, seg = 14) {
  const y = r, xo = x + side * w / 2, xi = x - side * w / 2;
  for (let k = 0; k < seg; k++) {
    const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2;
    const P = (xx, t) => [xx, y + Math.cos(t) * r, z + Math.sin(t) * r];
    m.face(P(xi, a), P(xo, a), P(xo, b), P(xi, b), TYRE, [x, y, z]);
  }
  disc(m, xo, y, z, r, TYRE, side, seg);
  m.with({ edge: false }, () => {
    disc(m, xo + side * 0.006, y, z, r * 0.62, RIM, side, seg);
    for (let k = 0; k < spokes; k++) { // dark windows between the spokes
      const a = (k + 0.24) / spokes * Math.PI * 2, b = (k + 0.76) / spokes * Math.PI * 2, X = xo + side * 0.012;
      const P = (q, t) => [X, y + Math.cos(t) * q * r, z + Math.sin(t) * q * r * side];
      m.quad(P(0.24, b), P(0.24, a), P(0.52, a), P(0.52, b), undefined, 0x3a4256);
    }
  });
}
/** rounded-shoulder body lofted through stations { z, y0, y1, w } from front to back */
function loft(m, st, { bevel = 0.12, slot = C1, sill = 0.17 } = {}) {
  const ring = (s) => [[s.w - 0.09, s.y0], [s.w, s.y0 + sill], [s.w, s.y1 - bevel], [s.w - bevel * 1.5, s.y1]];
  const V = (s, p, k) => [p[0] * k, p[1], s.z];
  m.with({ slot }, () => {
    for (let i = 0; i + 1 < st.length; i++) {
      const a = st[i], b = st[i + 1], A = ring(a), B = ring(b), ref = [0, (a.y0 + a.y1 + b.y0 + b.y1) / 4, (a.z + b.z) / 2];
      for (const k of [-1, 1]) for (let j = 0; j < 3; j++) {
        const low = j === 0;
        m.with({ slot: low ? OWN : slot }, () => m.face(V(a, A[j], k), V(b, B[j], k), V(b, B[j + 1], k), V(a, A[j + 1], k), low ? INK : shade(1), ref));
      }
      m.face(V(a, A[3], 1), V(b, B[3], 1), V(b, B[3], -1), V(a, A[3], -1), shade(1), ref);
      m.with({ slot: OWN }, () => m.face(V(a, A[0], 1), V(b, B[0], 1), V(b, B[0], -1), V(a, A[0], -1), DARK, ref));
    }
    for (const s of [st[0], st[st.length - 1]]) {
      const A = ring(s), ref = [0, s.y0, (st[0].z + st[st.length - 1].z) / 2];
      for (let j = 0; j < 3; j++) m.with({ slot: j ? slot : OWN }, () => m.face(V(s, A[j], 1), V(s, A[j], -1), V(s, A[j + 1], -1), V(s, A[j + 1], 1), j ? shade(1) : INK, ref));
    }
  });
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** pane set into a quad (corners bl, br, tr, tl as seen from outside): glass with a bright slanted streak */
function pane(m, bl, br, tr, tl, [l, r, b, t], col = GLASS, streak = true) {
  const at = (u, v) => mix(mix(bl, br, u), mix(tl, tr, u), v);
  const n = normal(bl, br, tl), L = Math.hypot(...n), off = (p, k) => p.map((v, i) => v + n[i] / L * k);
  const q = (u0, u1, v0, v1, k, c, slant = 0) => m.quad(off(at(u0, v0), k), off(at(u1, v0), k), off(at(Math.min(r, u1 + slant), v1), k), off(at(Math.min(r, u0 + slant), v1), k), undefined, c);
  m.with({ slot: OWN, edge: false }, () => {
    q(l, r, b, t, 0.012, col);
    const w = r - l;
    q(l, r, b + (t - b) * 0.62, t, 0.016, 0x486b9c);
    if (streak) { q(l + w * 0.12, l + w * 0.3, b, t, 0.02, GLASS_HI, w * 0.16); q(l + w * 0.36, l + w * 0.42, b, t, 0.02, GLASS_HI, w * 0.16); }
  });
}
/** greenhouse: frustum with glass all round. side windows are split at `posts` (fractions, front to back) */
function cabin(m, { y0, y1, wb, wt, zf0, zf1, zr0, zr1, roof = C1, roofShade = 1, pillar = C1, posts = [0.52] }) {
  const B = { fl: [wb, y0, zf0], fr: [-wb, y0, zf0], rl: [wb, y0, zr0], rr: [-wb, y0, zr0] };
  const T = { fl: [wt, y1, zf1], fr: [-wt, y1, zf1], rl: [wt, y1, zr1], rr: [-wt, y1, zr1] };
  const ref = [0, (y0 + y1) / 2, (zf1 + zr1) / 2];
  m.with({ slot: pillar }, () => {
    m.face(B.fl, B.fr, T.fr, T.fl, shade(1), ref); m.face(B.rl, B.rr, T.rr, T.rl, shade(1), ref);
    m.face(B.fl, B.rl, T.rl, T.fl, shade(1), ref); m.face(B.fr, B.rr, T.rr, T.fr, shade(1), ref);
  });
  // roof with a small bevel
  const i = 0.1, h = 0.06, U = { fl: [wt - i, y1 + h, zf1 - i], fr: [-wt + i, y1 + h, zf1 - i], rl: [wt - i, y1 + h, zr1 + i], rr: [-wt + i, y1 + h, zr1 + i] };
  m.with({ slot: roof }, () => {
    for (const [a, b] of [['fl', 'fr'], ['rl', 'rr'], ['fl', 'rl'], ['fr', 'rr']]) m.face(T[a], T[b], U[b], U[a], shade(roofShade), ref);
    m.face(U.fl, U.fr, U.rr, U.rl, shade(roofShade), ref);
  });
  pane(m, B.fr, B.fl, T.fl, T.fr, [0.06, 0.94, 0.08, 0.92]);
  pane(m, B.rl, B.rr, T.rr, T.rl, [0.09, 0.91, 0.16, 0.9]);
  const cuts = [0.04, ...posts, 0.97];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const a = cuts[k] + 0.012, b = cuts[k + 1] - 0.012;
    pane(m, B.fl, B.rl, T.rl, T.fl, [a, b, 0.1, 0.9], GLASS, k === 0);
    pane(m, B.rr, B.fr, T.fr, T.rr, [1 - b, 1 - a, 0.1, 0.9], GLASS, k === 0);
  }
}
/** wheel arches, wheels, door seams, handles and mirrors */
function running(m, { w, wheels, r = 0.36, doors = [], sill = 0.42, belt = 0.95, mirror = null, bare = false }) {
  for (const z of wheels) for (const s of [-1, 1]) {
    m.with({ edge: false }, () => { // arch: dark half disc on the body side
      disc(m, s * (w + 0.007), r, z, r * 1.24, DARK, s, 10, -Math.PI * 0.62, Math.PI * 0.62);
    });
    if (!bare) wheel(m, s * (w - 0.09), z, r, 0.24, s);
  }
  m.with({ edge: false }, () => {
    for (const s of [-1, 1]) for (const z of doors) {
      const X = s * (w + 0.006), L = (y0, y1, z0, z1, c) => m.face([X, y0, z0], [X, y0, z1], [X, y1, z1], [X, y1, z0], c, [0, y0, z0]);
      m.with({ slot: C1 }, () => L(sill, belt, z - 0.012, z + 0.012, shade(0.45)));
      m.with({ slot: C1 }, () => L(belt - 0.17, belt - 0.12, z + 0.1, z + 0.28, shade(0.55)));
    }
  });
  if (mirror) for (const s of [-1, 1]) m.with({ slot: C1 }, () => bx(m, s * (w + 0.1), mirror[0], mirror[1], 0.2, 0.15, 0.12, shade(1)));
}
/** flat panel on the front (+1) or back (−1) of a vehicle */
function plate(m, x, y, z, w, h, dir, col) {
  const a = w / 2, b = h / 2;
  if (dir > 0) m.quad([x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z], undefined, col);
  else m.quad([x + a, y - b, z], [x - a, y - b, z], [x - a, y + b, z], [x + a, y + b, z], undefined, col);
}
const HEAD_C = [1, 0.95, 0.82], TAIL_C = [1, 0.06, 0.07], IND_C = [1, 0.5, 0.05];
/** head lamps, tail lamps and the four indicators */
function lights(L, { w, zf, zr, yf = 0.72, yr = 0.78, lw = 0.38, lh = 0.17, tw = 0.36, th = 0.16, yi = null }) {
  for (const s of [-1, 1]) {
    const x = s * (w - lw / 2 - 0.1), xt = s * (w - tw / 2 - 0.09), ind = s > 0 ? LEFT : RIGHT;
    L.with({ slot: HEAD }, () => plate(L, x, yf, zf, lw, lh, 1, HEAD_C));
    L.with({ slot: TAIL }, () => plate(L, xt, yr, zr, tw, th, -1, TAIL_C));
    L.with({ slot: ind }, () => {
      plate(L, s * (w - 0.16), (yi ?? yf) - lh / 2 - 0.075, zf + 0.004, 0.2, 0.09, 1, IND_C);
      plate(L, s * (w - 0.17), yr - th / 2 - 0.065, zr - 0.004, 0.22, 0.09, -1, IND_C);
    });
  }
}
function face(m, { w, zf, zr, y = 0.62, grille = 0.5, plateY = 0.5 }) { // grille, bumpers and number plates
  m.with({ edge: false }, () => {
    plate(m, 0, y + 0.08, zf + 0.012, grille, 0.15, 1, DARK);
    plate(m, 0, y + 0.08, zf + 0.018, grille * 0.86, 0.025, 1, CHROME);
    for (const [z, d] of [[zf + 0.02, 1], [zr - 0.02, -1]]) { plate(m, 0, plateY, z, 0.44, 0.16, d, INK); plate(m, 0, plateY, z + d * 0.006, 0.4, 0.125, d, 0xf6f7f2); plate(m, 0, plateY, z + d * 0.012, 0.28, 0.045, d, 0x39415a); }
    plate(m, 0, 0.36, zf + 0.012, w * 1.3, 0.1, 1, 0x3a4256);
  });
}

/* ------------------------------------------------------------------ decals shared by the working vehicles */
let ATLAS;
export const decals = () => (ATLAS ||= decalAtlas());
function decalAtlas() {
  const A = new Atlas(1024, 512, { pad: 4 }), d = {};
  const board = (key, w, h, bg, fg, str, px, border = null) => (d[key] = A.add(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = border; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10); }
    text(g, str, w / 2, h / 2 + 2, w - 24, px, fg);
  }).uv);
  board('taxi', 160, 64, '#fff8d8', '#1d2a6b', 'TAXI', 50, '#1d2a6b');
  board('taxiDoor', 256, 56, '#ffc91f', '#1d2a6b', '晴空計程車', 40);
  d.route = A.add(320, 64, (g, w, h) => { g.fillStyle = '#12151c'; g.fillRect(0, 0, w, h); text(g, '307', 58, h / 2 + 2, 90, 48, '#ffb52b'); text(g, '晴空宮－夜市', 205, h / 2 + 2, 200, 36, '#ffb52b'); }).uv;
  board('routeNo', 96, 64, '#12151c', '#ffb52b', '307', 44);
  d.busAd = A.add(512, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#ffd84a'); gr.addColorStop(1, '#ff9a3d'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8343a'; g.beginPath(); g.arc(52, h / 2, 34, 0, 7); g.fill(); text(g, '停', 52, h / 2 + 3, 50, 42, '#fff');
    text(g, '斑馬線前，等行人先走', 300, h / 2 + 2, 390, 40, '#3a1c08');
  }).uv;
  d.cargo = A.add(320, 200, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b5fd6'; g.fillRect(0, h - 46, w, 46);
    g.fillStyle = '#ffc21a'; g.beginPath(); g.arc(66, 74, 38, 0, 7); g.fill(); text(g, '速', 66, 78, 60, 48, '#14213d');
    text(g, '晴空宅配', 204, 72, 190, 48, '#14213d'); text(g, '準時送達，不搶黃燈', w / 2, h - 22, w - 30, 26, '#ffffff');
  }).uv;
  d.delivery = A.add(96, 72, (g, w, h) => { g.fillStyle = '#ff8a1f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; rr(g, 8, 8, w - 16, h - 16, 10); g.fill(); text(g, '外送', w / 2, h / 2 + 2, w - 24, 34, '#ff7a10'); }).uv;
  return { d, tex: A.texture() };
}
function decalQuad(D, uv, x, y, z, w, h, ry) { // ry: 0 front, π back, ±π/2 sides
  const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c, y + b, z - a * s];
  D.quad(P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2), uv, 0xffffff);
}

/* ------------------------------------------------------------------ vehicles */
const parts = () => ({ body: new ModelGeo(), lamps: new ModelGeo(), decal: new ModelGeo() });

/**
 * The night-ride cars' horizontal body sections, adapted to the city's +Z
 * heading, existing physics footprints and switchable lamp/paint slots.
 * Negative pane UVs mark reflective glass, including on the merged player body.
 */
function roadCar(style, { taxi = false, d, bare = false, racing = false } = {}) {
  const P = parts(), m = P.body, L = P.lamps;
  const sport = style === 'sport', suv = style === 'suv', compact = style === 'hatch';
  const w = suv ? .986 : compact ? .891 : sport ? .951 : .93;
  const z = suv ? 2.19 : compact ? 1.84 : 2.15;
  const radius = suv ? .38 : compact ? .325 : .345, axle = compact ? 1.157 : 1.335;
  const roof = suv ? 1.725 : compact ? 1.484 : sport ? 1.355 : 1.472;
  const tail = suv ? 1.006 : sport ? .806 : .854, head = suv ? .821 : .674;
  const belt = tail+.139, q = w-.061;
  const rear = suv || compact ? -z+.103 : sport ? -1.934 : -1.701;
  const back = suv ? -1.783 : compact ? -1.39 : sport ? -.843 : -.995;
  const front = compact ? .311 : sport ? .323 : .441;
  const ink = 0x101621, steel = 0x9ca9bf, lens = 0x430a17, glass = 0x15263b;
  const y0 = belt+.029, y1 = roof-.088;
  const V = (col, slot = OWN) => ({ col, slot });
  const paint = V(0xffffff,C1), trim = V(ink), window = V(glass);
  const cap = racing ? trim : compact ? V(0xffffff,C2) : paint;
  let prev;
  function section(y, width, a, b, r, finish) {
    const k=r*.29, ring = [[-width+r,a],[width-r,a],[width-k,a+k],[width,a+r],[width,b-r],[width-k,b-k],
      [width-r,b],[-width+r,b],[-width+k,b-k],[-width,b-r],[-width,a+r],[-width+k,a+k]].map(([x,z]) => [x,y,z]);
    if (prev) m.with({slot:finish.slot}, () => {
      for (let i=0; i<ring.length; i++) {
        const j=(i+1)%ring.length;
        const pane = finish===window && i%3===0;
        m.quad(prev[i],ring[i],ring[j],prev[j],pane ? [-2,0,-1,1] : undefined,finish===window && !pane ? ink : finish.col);
      }
    });
    prev=ring;
  }
  section(.145,w-.102,-z+.154,z-.18,.265,trim);
  section(.246,w-.048,-z+.045,z-.04,.212,trim);
  section(.353,w-.026,-z,z,.2,paint);
  section(head-.149,w-.014,-z,z,.179,paint);
  section(head+.079,w-.01,-z+.022,z-.024,.148,paint);
  section(tail+.053,w-.026,-z+.035,z-.186,.161,paint);
  section(belt,q,rear,1.166,.154,paint);
  section(y0,q-.006,rear+.024,1.122,.147,trim);
  section(y1,q-.118,back,front,.184,window);
  section(roof-.034,q-.154,back+.084,front-.092,.195,cap);
  section(roof,q-.235,back+.204,front-.196,.181,cap);
  m.with({slot:cap.slot}, () => {
    for (let i=1; i<prev.length-1; i++) m.tri(prev[0],prev[i+1],prev[i],cap.col);
  });
  // Soften the folded bodywork between adjacent cross sections without
  // averaging the glass, window posts or trim into the painted surfaces.
  const joints = new Map();
  for (let i=0; i<m.v; i++) {
    if (m.s[i] !== C1) continue;
    const k = 3*i, key = m.p.slice(k,k+3).join(',');
    if (!joints.has(key)) joints.set(key,[]);
    joints.get(key).push(k);
  }
  for (const points of joints.values()) {
    const n = new THREE.Vector3();
    for (const k of points) n.add(new THREE.Vector3().fromArray(m.n,k));
    n.normalize();
    for (const k of points) new THREE.Vector3().fromArray(m.n,k).lerp(n,.79).normalize().toArray(m.n,k);
  }
  // The wheel centres also drive the individual player's steering and spin.
  P.lightCenters = { head, tail, side: w - .283, reach: z + .047 };
  P.gear = { x:w-.117, r:radius, z:[axle,-axle], alloy:true, plateY:tail-.202 };
  running(m, {w:w-.011, wheels:P.gear.z, r:radius, bare});
  m.with({edge:false}, () => {
    for (const sign of [-1,1]) {
      const low=sign*(q-.001), high=sign*(q-.113);
      for (const [a,b,width,col] of [[.965,front-.151,.051,ink],[-.295,-.19,.089,ink],[rear+.302,back+.194,.186,ink]]) {
        const e=width*.5;
        m.face([low,y0,a-e],[low,y0,a+e],[high,y1,b+e],[high,y1,b-e],col,[0,1,0]);
      }
      // Mirrors, rocker trim, door reveals and polished door handles.
      bx(m,sign*(w-.007),y0+.022,.813,.192,.036,.077,ink);
      bx(m,sign*(w+.103),y0+.072,.814,.178,.097,.137,ink);
      plate(m,sign*(w+.104),y0+.077,.743,.145,.065,-1,steel);
      bx(m,sign*(w-.028),.23,0,.052,.097,2*axle-.54,ink);
      for (const k of (sport ? [-.69,.946] : [-.91,-.26,.946])) {
        const u = sign*(w-.006);
        m.face([u,.349,k],[u,.349,k+.009],[u,tail+.008,k+.009],[u,tail+.008,k],0x434556,[0,0,0]);
        if (k<0) bx(m,u,tail-.082,k+.134,.022,.025,.159,steel);
      }
      if (suv) bx(m,sign*.574,roof+.017,-.656,.036,.047,1.608,steel);
    }
    if (suv || compact) m.with({slot:C1},()=>bx(m,0,roof-.059,back,.74*w*2,.052,.241,0xffffff));
    if (sport) {
      bx(m,0,tail+.073,-z+.07,1.535,.034,.123,ink);
      // Glass roof on the standard car. The two racing stripes follow the
      // hood profile and continue over the roof in the special edition.
      if (!racing) m.quad([-.503,roof+.005,.096],[.503,roof+.005,.096],[.503,roof+.005,-.592],[-.503,roof+.005,-.592],[-2,0,-1,1],glass);
      else for (const x of [-.145,.145]) {
        m.quad([x-.06,roof+.005,.107],[x+.06,roof+.005,.107],[x+.06,roof+.005,-.626],[x-.06,roof+.005,-.626],undefined,0xffc71e);
        m.quad([x-.06,tail+.062,z-.188],[x+.06,tail+.062,z-.188],[x+.06,belt+.01,1.166],[x-.06,belt+.01,1.166],undefined,0xffc71e);
      }
    }
    // Rear light bridge, separate reverse-light pockets, recessed diffuser.
    plate(m,0,tail,-z-.001,2*w-.123,.15,-1,ink);
    plate(m,0,tail+.026,-z-.003,.988,.018,-1,sport ? 0xcb192b : steel);
    plate(m,0,tail+.012,-z-.006,.096,.045,-1,steel);
    plate(m,0,.296,-z-.004,1.456,.122,-1,ink);
    for (const x of [-.335,-.167,.167,.335]) bx(m,x,.259,-z-.005,.023,.134,.071,ink);
    plate(m,0,tail-.097,-z-.009,.578,.019,-1,steel);
    // Folded boot lid. The seams follow the shoulder and wrap down the
    // recess around the plate, above a separate lower bumper.
    const seam = 0x301b23;
    plate(m,0,tail-.337,-z-.009,.872,.008,-1,seam);
    plate(m,0,.402,-z-.004,1.11,.009,-1,ink);
    const stripe = (a,b,c) => {
      const move = p => [p[0]+.008,p[1],p[2]];
      m.face(a,b,move(b),move(a),c,[0,0,0]);
    };
    for (const s of [-1,1]) {
      stripe([s*.44,tail-.335,-z-.009],[s*.50,tail-.092,-z-.012],seam);
      stripe([s*.25,tail-.294,-z-.008],[s*.324,tail-.102,-z-.01],ink);
      stripe([s*.632,tail+.055,-z+.029],[s*.654,belt+.004,rear],seam);
      plate(m,s*.498,tail-.175,-z-.008,.09,.016,-1,steel);
      plate(m,s*.226,.316,-z-.008,.121,.013,-1,0x445364);
    }
    plate(m,0,y1-.015,back-.097,.37,.027,-1,0x9a1120);
    // Taper the radiator surround and recess the lower intake below the plate.
    const grille = (y, lower, upper, height, depth, color) => {
      const a = z + depth;
      m.quad([-lower,y,a],[lower,y,a],[upper,y+height,a],[-upper,y+height,a],undefined,color);
    };
    grille(head-.173,.307,.436,.238,.007,0x58616e);
    grille(head-.16,.302,.421,.216,.009,ink);
    grille(.265,.551,.727,.087,.012,ink);
    for (let j=0;j<5;j++) plate(m,0,head+.027-j*.039,z+.013,.772-j*.042,.008,1,0x5d6573);
    plate(m,0,head-.015,z+.016,.104,.054,1,steel);
    plate(m,0,head-.015,z+.018,.082,.036,1,ink);
    for (const s of [-1,1]) {
      const x=s*(w-.283);
      plate(m,x,.306,-z-.009,.211,.067,-1,steel);
      plate(m,x,.306,-z-.011,.183,.051,-1,ink);
      plate(m,x,.432,-z-.004,.152,.026,-1,0xe82226);
      plate(m,x,tail,-z-.005,.409,.139,-1,lens);
      // Mirrored headlamp housing, projector cells and outboard air ducts.
      const panel = (geo, pts, depth, col) => {
        const v = pts.map(([u,y]) => [x+s*u,y,z+depth]);
        if (s < 0) v.reverse();
        geo.quad(v[0],v[1],v[2],v[3],undefined,col);
      };
      panel(m,[[-.17,head-.05],[.158,head-.018],[.212,head+.101],[-.22,head+.074]],.012,ink);
      panel(m,[[-.206,.365],[.135,.328],[.19,.538],[-.13,.498]],.008,ink);
      for (let i=0;i<3;i++) plate(m,x+s*.015,.395+i*.036,z+.011,.194,.009,1,0x626b79);
      stripe([s*.44,head+.089,z-.021],[s*.592,tail+.058,z-.183],seam);
      stripe([s*.592,tail+.058,z-.183],[s*.73,belt+.003,1.166],seam);
      L.with({slot:TAIL}, () => {
        for (const h of [-.038,.036]) plate(L,x,tail+h,-z-.014,.376,.026,-1,TAIL_C);
        plate(L,x+s*.17,tail,-z-.015,.032,.099,-1,TAIL_C);
      });
      L.with({slot:HEAD}, () => {
        panel(L,[[-.182,head+.041],[.183,head+.064],[.187,head+.081],[-.188,head+.059]],.017,HEAD_C);
        for (let i=0;i<3;i++) plate(L,x+s*(.105-i*.075),head+.019-.006*i,z+.021,.051,.032,1,HEAD_C);
      });
      L.with({slot:s>0 ? LEFT : RIGHT}, () => {
        plate(L,x,tail-.004,-z-.018,.242,.028,-1,IND_C);
        plate(L,x-s*.053,head-.026,z+.019,.162,.019,1,IND_C);
      });
    }
    for (const dir of [-1,1]) {
      const h=dir<0 ? tail-.202 : .413;
      plate(m,0,h,dir*(z+.006),.496,.194,dir,ink);
      if (!bare) {
        plate(m,0,h,dir*(z+.01),.45,.153,dir,0xd5dce5);
        for (let j=-3;j<=3;j++) plate(m,j*.046,h,dir*(z+.013),.027,.082,dir,0x152332);
      }
    }
  });
  if (taxi) {
    bx(m,0,roof+.018,-.291,.492,.047,.226,ink);
    bx(m,0,roof+.104,-.291,.465,.146,.194,0xfff1c5);
    for (const s of [-1,1]) {
      decalQuad(P.decal,d.taxi,0,roof+.105,-.291+s*.102,.444,.136,s>0 ? 0 : Math.PI);
      decalQuad(P.decal,d.taxiDoor,s*(w-.003),.646,.357,.87,.182,s*Math.PI/2);
    }
  }
  return P;
}

export const sedan = opts => roadCar('sedan',opts);
export const fastback = opts => roadCar('sport',opts);
const hatch = () => roadCar('hatch');
const suv = () => roadCar('suv');

/** 廂型小貨車 with a delivery company's livery */
function van(d) {
  const P = parts(), m = P.body, w = 0.98;
  loft(m, [{ z: 2.24, y0: 0.4, y1: 1.02, w: 0.9 }, { z: 2.1, y0: 0.32, y1: 1.1, w: 0.97 }, { z: 0.72, y0: 0.32, y1: 1.14, w }], { sill: 0.2 });
  cabin(m, { y0: 1.08, y1: 1.9, wb: 0.9, wt: 0.78, zf0: 2.1, zf1: 1.62, zr0: 0.72, zr1: 0.72, posts: [] });
  bx(m, 0, 0.44, -0.8, 1.7, 0.2, 3.2, 0x474f63);
  bx(m, 0, 1.52, -0.86, 2.08, 1.96, 3.0, 0xfbfbf8);
  running(m, { w: 0.98, wheels: [1.42, -1.4], r: 0.38, doors: [1.1], belt: 1.02, sill: 0.5, mirror: [1.36, 1.86] });
  face(m, { w, zf: 2.24, zr: -2.36, y: 0.72, plateY: 0.56 });
  lights(P.lamps, { w: 0.98, zf: 2.255, zr: -2.375, yf: 0.84, yr: 0.72, tw: 0.2 });
  for (const s of [-1, 1]) decalQuad(P.decal, d.cargo, s * 1.052, 1.56, -0.86, 2.7, 1.68, s * Math.PI / 2);
  decalQuad(P.decal, d.cargo, 0, 1.62, -2.372, 1.8, 1.12, Math.PI);
  return P;
}
/** ambulance: high-roof van with red band */
export function ambulance({ bare = false } = {}) {
  const P = parts(), m = P.body, w = 1.05;
  loft(m, [{ z: 2.72, y0: 0.42, y1: 1.06, w: 0.95 }, { z: 2.5, y0: 0.34, y1: 1.18, w: 1.03 }, { z: 1.2, y0: 0.34, y1: 1.26, w }, { z: -2.4, y0: 0.34, y1: 1.26, w }, { z: -2.55, y0: 0.42, y1: 1.2, w: 0.99 }], { sill: 0.2 });
  cabin(m, { y0: 1.2, y1: 2.12, wb: 0.97, wt: 0.86, zf0: 2.2, zf1: 1.62, zr0: 1.0, zr1: 1.0, posts: [] });
  bx(m, 0, 1.92, -0.72, 2.12, 1.5, 3.6, 0xffffff);
  m.with({ edge: false }, () => { for (const s of [-1, 1]) { const X = s * (w + 0.012); m.face([X, 0.86, 2.45], [X, 0.86, -2.38], [X, 1.08, -2.38], [X, 1.08, 2.45], 0xe8323f, [0, 1, 0]); } });
  running(m, { w, wheels: [1.75, -1.5], r: 0.4, doors: [1.5], belt: 1.14, sill: 0.5, mirror: [1.46, 1.95], bare });
  face(m, { w, zf: 2.72, zr: -2.55, y: 0.72, plateY: 0.56 });
  lights(P.lamps, { w: 1.03, zf: 2.735, zr: -2.565, yf: 0.86, yr: 0.94, tw: 0.22, th: 0.3 });
  return P;
}
/** camper van: two-tone body, pop-up roof, awning roll, curtains, surfboard and a spare wheel. slot 1 lower body, slot 2 upper */
export function camper({ bare = false } = {}) {
  const P = parts(), m = P.body, w = 1.04;
  loft(m, [{ z: 2.14, y0: 0.4, y1: 1.02, w: 0.9 }, { z: 1.98, y0: 0.3, y1: 1.12, w: 1.0 }, { z: 0.9, y0: 0.3, y1: 1.16, w }, { z: -1.98, y0: 0.3, y1: 1.16, w }, { z: -2.14, y0: 0.4, y1: 1.12, w: 0.97 }], { sill: 0.2 });
  cabin(m, { y0: 1.12, y1: 1.98, wb: 0.98, wt: 0.86, zf0: 2.0, zf1: 1.56, zr0: -2.1, zr1: -1.98, roof: C2, pillar: C2, posts: [0.3, 0.64] });
  // white V on the nose, chrome belt line
  m.with({ edge: false, slot: C2 }, () => { m.quad([-0.74, 1.08, 2.15], [0, 0.58, 2.17], [0, 0.78, 2.17], [-0.52, 1.1, 2.15], undefined, shade(1)); m.quad([0, 0.58, 2.17], [0.74, 1.08, 2.15], [0.52, 1.1, 2.15], [0, 0.78, 2.17], undefined, shade(1)); });
  for (const s of [-1, 1]) {
    bx(m, s * (w + 0.012), 1.14, -0.04, 0.03, 0.05, 3.9, CHROME);
    m.with({ edge: false }, () => { // gathered curtains in the rear side windows
      for (let k = 0; k < 7; k++) for (const [z0, col] of [[-0.62 - k * 0.055, k % 2 ? 0xffe2a6 : 0xffc95c], [-1.72 + k * 0.045, k % 2 ? 0xffc95c : 0xffe2a6]]) bx(m, s * 0.948, 1.56, z0, 0.02, 0.6, 0.05, col, 0);
    });
  }
  // pop-up roof with canvas sides, open at the back
  const roof = (z) => 2.2 + (0.95 - z) * 0.16;
  m.with({ slot: C2 }, () => bx(m, 0, roof(-0.45), -0.45, 1.56, 0.08, 2.6, shade(1), 0.158));
  for (const s of [-1, 1]) m.with({ edge: false }, () => { const X = s * 0.7; const q = [[X, 2.05, 0.8], [X, 2.05, -1.66], [X, roof(-1.66), -1.66], [X, roof(0.8), 0.8]]; m.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), undefined, 0xffb765); });
  m.quad([0.7, 2.05, -1.67], [-0.7, 2.05, -1.67], [-0.7, roof(-1.67), -1.67], [0.7, roof(-1.67), -1.67], undefined, 0xf2a24a);
  m.with({ edge: false }, () => m.quad([0.34, 2.16, -1.69], [-0.34, 2.16, -1.69], [-0.34, 2.46, -1.69], [0.34, 2.46, -1.69], undefined, 0x6d4a35));
  // surfboard strapped on the right, awning roll on the left
  ball(m, -0.98, 2.16, -0.2, 0.06, 0.2, 1.35, 0x2fc4b2, { seg: 8, rows: 6 }); ball(m, -1.0, 2.16, -0.2, 0.06, 0.06, 1.3, 0xfff3d2, { seg: 6, rows: 4 });
  for (const z of [0.6, -1.0]) bx(m, -0.94, 2.12, z, 0.24, 0.05, 0.06, 0x3a4256);
  bx(m, 0.95, 2.1, -0.35, 0.16, 0.16, 2.5, 0xf6f0e2); bx(m, 0.98, 2.02, -0.35, 0.1, 0.03, 2.5, 0xf2734e);
  // spare wheel on the tail with a smiling cover
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, b = (k + 1) / 16 * Math.PI * 2, R = (r, t, z) => [Math.sin(t) * r, 0.98 + Math.cos(t) * r, z]; m.quad(R(0.33, a, -2.15), R(0.33, b, -2.15), R(0.33, b, -2.32), R(0.33, a, -2.32), undefined, TYRE); m.tri([0, 0.98, -2.32], R(0.33, a, -2.32), R(0.33, b, -2.32), 0xfff3d2); }
  m.with({ edge: false }, () => { for (const s of [-1, 1]) plate(m, s * 0.1, 1.04, -2.33, 0.06, 0.09, -1, 0x35405e); for (let k = -2; k <= 2; k++) plate(m, k * 0.055, 0.86 + k * k * 0.012, -2.33, 0.06, 0.035, -1, 0x35405e); });
  running(m, { w, wheels: [1.36, -1.34], doors: [1.02, 0.04], belt: 1.06, sill: 0.48, mirror: [1.42, 1.62], bare });
  m.with({ edge: false }, () => { for (const [z, d] of [[2.17, 1], [-2.16, -1]]) { plate(m, 0, 0.5, z, 0.44, 0.16, d, INK); plate(m, 0, 0.5, z + d * 0.006, 0.4, 0.125, d, 0xf6f7f2); plate(m, 0, 0.5, z + d * 0.012, 0.28, 0.045, d, 0x39415a); } plate(m, 0, 0.36, 2.166, 1.5, 0.07, 1, CHROME); });
  lights(P.lamps, { w: 0.98, zf: 2.185, zr: -2.165, yf: 0.84, yr: 0.8, lw: 0.3, lh: 0.28, tw: 0.16, th: 0.34 });
  return P;
}
/** one wheel around the origin, for vehicles that spin and steer their wheels */
export function wheelModel(r, w, side) { const m = new ModelGeo(); wheel(m, 0, 0, r, w, side); for (let k = 1; k < m.p.length; k += 3) m.p[k] -= r; return m; }

/** city bus: low floor, big glass, route display */
function bus(d) {
  const P = parts(), m = P.body, w = 1.22, H = 2.95;
  loft(m, [{ z: 5.0, y0: 0.36, y1: H, w: 1.14 }, { z: 4.82, y0: 0.3, y1: H + 0.04, w }, { z: -4.86, y0: 0.3, y1: H + 0.04, w }, { z: -5.0, y0: 0.4, y1: H, w: 1.14 }], { bevel: 0.16, sill: 0.3 });
  m.with({ slot: C2, edge: false }, () => {
    for (const s of [-1, 1]) m.face([s * (w + 0.006), 0.62, 4.8], [s * (w + 0.006), 0.62, -4.84], [s * (w + 0.006), 0.86, -4.84], [s * (w + 0.006), 0.86, 4.8], shade(1), [0, 0.7, 0]);
  });
  const F = [[-1.02, 1.12, 5.004], [1.02, 1.12, 5.004], [1.02, 2.5, 5.004], [-1.02, 2.5, 5.004]];
  pane(m, ...F, [0, 1, 0, 1]);
  pane(m, [1.0, 1.7, -5.004], [-1.0, 1.7, -5.004], [-1.0, 2.6, -5.004], [1.0, 2.6, -5.004], [0, 1, 0, 1]);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
    const z1 = 4.5 - k * 1.53, z0 = z1 - 1.4, X = s * (w + 0.004), door = s < 0 && (k === 0 || k === 3), y0 = door ? 0.5 : 1.42; // doors on the kerb side (−x)
    const q = s > 0 ? [[X, y0, z1], [X, y0, z0], [X, 2.5, z0], [X, 2.5, z1]] : [[X, y0, z0], [X, y0, z1], [X, 2.5, z1], [X, 2.5, z0]];
    pane(m, ...q, [0, 1, 0, 1], door ? 0x28374f : GLASS, k % 2 === 0);
    if (door) m.with({ edge: false }, () => m.face([X * 1.012, y0, (z0 + z1) / 2 - 0.03], [X * 1.012, y0, (z0 + z1) / 2 + 0.03], [X * 1.012, 2.5, (z0 + z1) / 2 + 0.03], [X * 1.012, 2.5, (z0 + z1) / 2 - 0.03], CHROME, [0, 1, 0]));
  }
  bx(m, 0, 3.12, -1.6, 1.5, 0.24, 2.4, 0xd5dbe4);
  running(m, { w, wheels: [3.3, -2.9], r: 0.5 });
  for (const s of [-1, 1]) bx(m, s * 1.36, 2.2, 5.05, 0.16, 0.44, 0.12, INK);
  lights(P.lamps, { w: 1.14, zf: 5.012, zr: -5.012, yf: 0.8, yr: 1.05, lw: 0.4, lh: 0.2, tw: 0.2, th: 0.44 });
  decalQuad(P.decal, d.route, 0, 2.72, 5.02, 1.9, 0.36, 0);
  decalQuad(P.decal, d.routeNo, 0, 2.76, -5.02, 0.56, 0.3, Math.PI);
  decalQuad(P.decal, d.busAd, 1.232, 1.13, -0.4, 5.0, 0.5, Math.PI / 2);
  decalQuad(P.decal, d.busAd, -1.232, 1.13, -3.0, 2.8, 0.5, -Math.PI / 2);
  return P;
}
/** scooter without a rider, leaning on its side stand (fewer triangles: there are a few hundred along the kerbs) */
export function parkedScooter() {
  const P = scooter(null, { parked: true }), m = P.body;
  bx(m, .172, .18, -.112, .024, .365, .031, 0x343c46, -.29);
  const a = 0.1, c = Math.cos(a), s = Math.sin(a);
  for (const q of [m.p, m.n]) for (let k = 0; k < q.length; k += 3) { const x = q[k], y = q[k + 1]; q[k] = x * c + y * s; q[k + 1] = y * c - x * s; }
  return m;
}

/** scooter with a rider. slot 1 bodywork, slot 2 jacket, slot 3 helmet */
export function scooter(d, { delivery = false, parked = false, player = false } = {}) {
  const P = parts(), m = P.body, SK = 0xf6cfae;
  if (!player) for (const z of [0.62, -0.58]) for (const s of [-1, 1]) wheel(m, s * 0.03, z, 0.27, 0.1, s, parked ? 3 : 5, parked ? 9 : 14);
  // Horizontal elliptical sections. Each station controls height, centre,
  // width, depth and rise at the rear. The saddle follows the tail upsweep.
  const graphite = 0x161d26, alloy = 0x8794a4;
  function shell(rows, color, painted = false) {
    const n = player ? 24 : parked ? 8 : 10;
    const at = ([y,z,w,r,rise=0], i) => {
      const a = i * Math.PI * 2 / n, k = Math.cos(a);
      return [Math.sin(a)*w, y-k*rise, z+k*r];
    };
    m.with({slot:painted ? C1 : OWN, edge:false}, () => {
      for (let i=0; i<n; i++) {
        for (let j=1; j<rows.length; j++) {
          const a=rows[j-1], b=rows[j];
          m.quad(at(a,i),at(a,i+1),at(b,i+1),at(b,i),undefined,color);
          // Interpolate the normal around the arc without adding triangles.
          for (let k=0; k<4; k++) {
            const t = (i+(k===1 || k===2 ? 1 : 0))*2*Math.PI/n;
            const v = 3*(m.v-4+k), row = k<2 ? a : b;
            const nx = Math.sin(t)*row[3], nz = Math.cos(t)*row[2];
            const length = Math.hypot(m.n[v],m.n[v+2])/Math.hypot(nx,nz);
            m.n[v]=nx*length; m.n[v+2]=nz*length;
          }
        }
        const top=rows.at(-1);
        m.tri([0,top[0],top[1]],at(top,i),at(top,i+1),color);
      }
    });
  }
  bx(m,0,.338,.066,.404,.064,.776,graphite);
  shell([[.316,-.267,.162,.224,.05],[.527,-.393,.226,.437,.104],
    [.624,-.406,.241,.453,.092],[.736,-.37,.174,.397,.062]],shade(.77),true);
  shell([[.689,-.374,.179,.412,.059],[.755,-.36,.207,.434,.066],
    [.823,-.345,.151,.361,.057]],0x21252d);
  shell([[.307,.381,.164,.085],[.561,.5,.205,.191],[.76,.454,.241,.255],
    [.957,.378,.201,.179],[1.076,.355,.101,.088]],shade(.78),true);
  shell([[.517,.626,.085,.231,.028],[.573,.61,.097,.144,.009]],shade(.61),true);
  shell([[1.034,.359,.125,.073],[1.122,.379,.208,.137],
    [1.199,.335,.159,.066]],graphite);
  bx(m,0,1.131,.322,.68,.038,.051,graphite);
  // Painted fairing shoulders, black V-shaped intake and swept headlamps.
  for (const s of [-1,1]) {
    const face = (a,b,c,d,col) => m.face(a,b,c,d,col,[0,.7,.345]);
    face([0,.528,.702],[s*.164,.821,.624],[s*.131,.913,.552],[0,.834,.667],graphite);
    face([s*.018,.761,.717],[s*.168,.882,.6],[s*.136,.912,.567],[s*.021,.829,.678],0xc0d4da);
    face([s*.176,.766,.646],[s*.197,.828,.588],[s*.191,.86,.57],[s*.17,.797,.62],0xc38e47);
    bx(m,s*.084,.417,.594,.026,.341,.033,alloy,-.269);
    bx(m,s*.309,1.138,.311,.133,.052,.06,0x101318);
    // Raked mirror stalk and a dark, oval-backed mirror.
    for (const z of [.359,.376]) {
      m.face([s*.196,1.138,z],[s*.211,1.138,z],[s*.318,1.323,z],[s*.303,1.323,z],graphite,[0,1,z===.359 ? .4 : .3]);
    }
    m.face([s*.211,1.138,.359],[s*.211,1.138,.376],[s*.318,1.323,.376],[s*.318,1.323,.359],graphite,[0,1,.36]);
    m.face([s*.196,1.138,.359],[s*.196,1.138,.376],[s*.303,1.323,.376],[s*.303,1.323,.359],graphite,[s*.4,1,.36]);
    ball(m,s*.339,1.337,.366,.094,.051,.035,graphite,{seg:6,rows:3});
    plate(m,s*.339,1.339,.332,.107,.053,-1,0x76899e);
  }
  // Rear plate bracket, tail lens, heat shield and a narrow exhaust tip.
  bx(m,0,.477,-.833,.139,.274,.036,graphite,.22);
  plate(m,0,.505,-.859,.209,.103,-1,0xc4c8c9);
  plate(m,0,.495,-.861,.164,.027,-1,0x34394a);
  plate(m,0,.656,-.859,.251,.069,-1,0x9c1828);
  bx(m,-.163,.289,-.548,.094,.093,.579,graphite,.166);
  bx(m,-.209,.301,-.56,.021,.057,.392,alloy,.166);
  plate(m,-.161,.339,-.847,.075,.049,-1,0x0b0e12);
  if (parked) return P;
  const L = P.lamps;
  L.with({ slot: HEAD }, () => plate(L, 0, 1.114, .519, .178, .057, 1, HEAD_C));
  L.with({ slot: TAIL }, () => plate(L, 0, .66, -.866, .223, .036, -1, TAIL_C));
  for (const s of [-1, 1]) L.with({ slot: s > 0 ? LEFT : RIGHT }, () => { plate(L, s*.168, .826, .622, .057, .024, 1, IND_C); plate(L, s*.154, .66, -.86, .058, .034, -1, IND_C); });
  if (player) return P; // Helmet, rider and spinning wheels are assembled separately.
  // rider
  m.with({ slot: C2 }, () => {
    ball(m, 0, 1.16, -0.26, 0.25, 0.4, 0.2, shade(1), { tilt: 0.12 });
    for (const s of [-1, 1]) bx(m, s * 0.27, 1.24, 0.02, 0.12, 0.12, 0.58, shade(0.94), 0.2);
  });
  for (const s of [-1, 1]) { bx(m, s * 0.17, 0.86, -0.02, 0.17, 0.17, 0.52, 0x35405e); bx(m, s * 0.17, 0.62, 0.22, 0.15, 0.46, 0.16, 0x35405e, 0.14); bx(m, s * 0.17, 0.44, 0.28, 0.14, 0.09, 0.26, 0xf0f0f0); }
  ball(m, 0, 1.7, -0.19, 0.19, 0.2, 0.19, SK, { seg: 10, rows: 5 });
  m.with({ slot: C3 }, () => ball(m, 0, 1.75, -0.22, 0.245, 0.24, 0.26, shade(1), { v0: 0.42, rows: 5 }));
  m.with({ slot: C3 }, () => ball(m, 0, 1.74, -0.25, 0.24, 0.24, 0.235, shade(0.92), { v0: 0.2, v1: 0.44, rows: 2 }));
  m.with({ edge: false }, () => bx(m, 0, 1.73, 0.0, 0.32, 0.13, 0.08, 0x2f4468));
  if (delivery) {
    bx(m, 0, 1.24, -0.78, 0.56, 0.5, 0.5, 0xff8a1f);
    decalQuad(P.decal, d.delivery, 0, 1.25, -1.035, 0.5, 0.38, Math.PI);
    for (const s of [-1, 1]) decalQuad(P.decal, d.delivery, s * 0.285, 1.25, -0.78, 0.44, 0.34, s * Math.PI / 2);
  }
  return P;
}
/** pedestrian, 1.7 m. slot 1 shirt, slot 2 hair, slot 3 trousers / skirt. Arms and legs swing about their hinge. */
function person({ bag = false, police = false } = {}) {
  const P = parts(), m = P.body, SK = 0xf8d3b4;
  for (const s of [-1, 1]) {
    m.with({ limb: [s, 0.74] }, () => {
      m.with({ slot: C3 }, () => bx(m, s * 0.115, 0.46, 0, 0.17, 0.58, 0.19, shade(1)));
      bx(m, s*.115, .105, .033, .177, .127, .265, 0x31455b);
      bx(m, s*.115, .036, .043, .184, .058, .296, 0xfaf6e7);
      bx(m, s*.115, .1, .148, .17, .081, .082, 0xfff1de);
    });
    m.with({ limb: [-s * 0.8, 1.14] }, () => {
      m.with({ slot: C1 }, () => bx(m, s * 0.285, 1.02, 0, 0.12, 0.34, 0.14, shade(0.94)));
      bx(m, s*.285, .878, 0, .124, .043, .145, 0xfff5e3);
      ball(m, s * 0.29, 0.79, 0.01, 0.065, 0.085, 0.07, SK, { seg: 6, rows: 3 });
    });
  }
  m.with({ slot: C1 }, () => {
    ball(m, 0, 0.99, 0, 0.245, 0.34, 0.185, shade(1), { seg: 12, rows: 6 });
    m.with({ slot: C3 }, () => ball(m, 0, 0.78, 0, 0.23, 0.13, 0.18, shade(1), { seg: 10, rows: 3 }));
  });
  bx(m, 0, 1.068, .181, .014, .27, .014, 0xffefc7);
  ball(m, 0, 1.26, 0, .159, .065, .13, 0xfff5df, {seg:8,rows:4});
  ball(m, 0, 1.5, 0, .231, .245, .226, SK, { seg: 14, rows: 8 });
  for (const s of [-1,1]) ball(m, s*.226, 1.47, 0, .036, .055, .04, SK, {seg:6,rows:4});
  m.with({ slot: C2 }, () => {
    ball(m, 0, 1.535, -0.025, 0.275, 0.265, 0.265, shade(1), { seg: 14, rows: 5, v0: 0.5, tilt: -0.34 });
    ball(m, 0, 1.48, -0.07, 0.262, 0.25, 0.23, shade(0.9), { seg: 12, rows: 3, v0: 0.3, v1: 0.62, tilt: -0.5 });
  });
  m.with({ edge: false }, () => { // eyes and cheeks
    for (const s of [-1,1]) {
      plate(m,s*.082,1.492,.215,.033,.06,1,INK);
      plate(m,s*.082-.005,1.505,.217,.011,.015,1,0xfff9df);
      plate(m,s*.121,1.438,.19,.047,.017,1,0xef9a82);
    }
    plate(m,0,1.411,.218,.05,.01,1,0x884538);
  });
  if (bag) {
    bx(m,0,1,-.22,.36,.414,.17,0x1a607e);
    bx(m,0,.924,-.318,.294,.177,.053,0x238b9f);
    bx(m,0,1.111,-.309,.109,.04,.016,0xfff1d6);
    bx(m,.091,.968,-.348,.022,.063,.011,0xff673a);
    for (const s of [-1,1]) bx(m,s*.167,1.106,.126,.045,.263,.041,0x17435e);
  }
  if (police) {
    m.with({ edge: false }, () => { for (const z of [-1, 1]) for (const y of [0.92, 1.06]) plate(m, 0, y, z * 0.2, 0.4, 0.05, z, 0xf4f7d0); }); // reflective stripes
    ball(m,0,1.706,-.006,.286,.136,.272,0x1f3f7a,{seg:12,rows:5});
    bx(m,0,1.7,.251,.36,.03,.176,0x141c30);
    bx(m,0,1.753,.255,.049,.052,.026,0xefbc48);
  }
  return P;
}

/** umbrella carried in the rain, slot 1 = canopy */
function umbrella() {
  const P = parts(), m = P.body, n = 8, y = 1.98;
  m.with({ slot: C1 }, () => {
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2, b = (k + 1) / n * Math.PI * 2, Q = (r, t, yy) => [0.12 + Math.sin(t) * r, yy, 0.12 + Math.cos(t) * r];
      m.quad(Q(0.66, a, y), Q(0.66, b, y), Q(0.36, b, y + 0.22), Q(0.36, a, y + 0.22), undefined, shade(k % 2 ? 1 : 0.9));
      m.tri(Q(0.36, a, y + 0.22), Q(0.36, b, y + 0.22), [0.12, y + 0.3, 0.12], shade(k % 2 ? 1 : 0.9));
      m.quad(Q(0.66, b, y), Q(0.66, a, y), Q(0.3, a, y + 0.16), Q(0.3, b, y + 0.16), undefined, shade(0.6));
    }
  });
  m.with({ edge: false }, () => bx(m, 0.12, 1.5, 0.12, 0.03, 1.5, 0.03, 0x4a5166));
  return P;
}

/** every model the street needs; `half` is the half length used for bumper-to-bumper distances */
export function buildModels() {
  const { d, tex } = decals();
  return {
    tex,
    sedan: { ...sedan(), half: 2.16, width: 1.0 },
    hatch: { ...hatch(), half: 1.86, width: 0.95 },
    suv: { ...suv(), half: 2.2, width: 1.05 },
    taxi: { ...sedan({ taxi: true, d }), half: 2.16, width: 1.0 },
    van: { ...van(d), half: 2.3, width: 1.05 },
    bus: { ...bus(d), half: 5.0, width: 1.24 },
    scooter: { ...scooter(d), half: 0.88, width: 0.36, edge: 0.03 },
    delivery: { ...scooter(d, { delivery: true }), half: 1.05, width: 0.36, edge: 0.03 },
    person: { ...person(), half: 0.3, width: 0.3, edge: 0.024, swing: true },
    student: { ...person({ bag: true }), half: 0.3, width: 0.3, edge: 0.024, swing: true },
    umbrella: { ...umbrella(), half: 0.3, width: 0.3, edge: 0.02 },
    officer: { ...person({ police: true }), half: 0.3, width: 0.3, edge: 0.024, swing: true },
  };
}
