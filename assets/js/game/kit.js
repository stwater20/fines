// Map build kit: merged-geometry builder, canvas texture atlas and Taiwan road-sign painters.
// Everything repeated in the city is pushed into a few Geo buffers and drawn with one call each.
import * as THREE from 'three';
import { FONT } from './toon.js';

/** Road signs use a bold sans (黑體), never the rounded heading face. */
export const SIGN_FONT = FONT;
export const TW = {
  fwy: '#00703a',      // freeway guide green
  fwyDeep: '#00552c',
  city: '#00703a',     // 地名方向指示標誌「指22」: 綠底白字白色圖案白色邊線 (§96)
  plate: '#00703a',    // 路名標誌「指25」: 綠底白字白色邊線 (§99)
  reg: '#1d5fb8',      // 遵行標誌: 藍底白色圖案 (§57)
  prov: '#003876',     // provincial highway shield blue
  red: '#d7263d',
  white: '#ffffff',
  ink: '#1b1b22',
};

/* ------------------------------------------------------------------ seeded random */
export function rng(seed) {
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  r.pick = (a) => a[Math.floor(r() * a.length)];
  r.range = (a, b) => a + r() * (b - a);
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  return r;
}

/* ------------------------------------------------------------------ geometry builder */
const LIN = new Map();
function lin(col) {
  if (Array.isArray(col)) return col;
  if (col && col.isColor) return [col.r, col.g, col.b];
  let v = LIN.get(col);
  if (!v) { const c = new THREE.Color(col); v = [c.r, c.g, c.b]; LIN.set(col, v); }
  return v;
}
export const UV1 = [0, 0, 1, 1];

/** Growable indexed triangle soup with position / normal / uv / vertex colour. */
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.v = 0; }
  get empty() { return this.v === 0; }
  /** quad from corners bottom-left, bottom-right, top-right, top-left as seen from its front */
  quad(a, b, c, d, uv = UV1, col = 0xffffff) {
    const [r, g, bl] = lin(col);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const s = this.v, P = this.p, N = this.n, C = this.c;
    P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let k = 0; k < 4; k++) { N.push(nx, ny, nz); C.push(r, g, bl); }
    this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
    this.v += 4;
  }
  tri(a, b, c, col = 0xffffff, uv = [0, 0, 1, 0, 0.5, 1]) {
    const [r, g, bl] = lin(col);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const s = this.v;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let k = 0; k < 3; k++) { this.n.push(nx, ny, nz); this.c.push(r, g, bl); }
    this.u.push(...uv);
    this.i.push(s, s + 1, s + 2);
    this.v += 3;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
  /** build + wrap in a mesh (returns null when nothing was added) */
  mesh(material, { shadow = false, receive = true } = {}) {
    if (this.empty) return null;
    const m = new THREE.Mesh(this.build(), material);
    m.castShadow = shadow; m.receiveShadow = receive;
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.built = m; // knock.js moves captured vertex ranges of this mesh when a prop is knocked over
    return m;
  }
}

/**
 * Spatial tiles for frustum culling: the map is cut into 2 × 2 quadrants at the centre (x = 0, z = 0).
 * The shadow-casting merged batch and the big instanced props (trees, lamps, lanterns, scooters) are
 * split per quadrant, so the chase camera skips the quadrants behind it and the ±70 m sun-shadow camera
 * usually draws one. (Finer tiles cost more draw calls than the triangles they save: measured.)
 */
export const tileKey = (x, z) => (x < 0 ? 0 : 2) + (z < 0 ? 0 : 1);

/** Geo split into spatial tiles by face centroid; same quad / tri / mesh API (mesh() returns a Group). */
export class TiledGeo {
  constructor() { this.tiles = new Map(); }
  at(x, z) { const k = tileKey(x, z); let g = this.tiles.get(k); if (!g) this.tiles.set(k, g = new Geo()); return g; }
  get empty() { for (const g of this.tiles.values()) if (!g.empty) return false; return true; }
  get v() { let n = 0; for (const g of this.tiles.values()) n += g.v; return n; }
  quad(a, b, c, d, uv, col) { this.at((a[0] + c[0]) / 2, (a[2] + c[2]) / 2).quad(a, b, c, d, uv, col); }
  tri(a, b, c, col, uv) { this.at((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3).tri(a, b, c, col, uv); }
  mesh(material, opts) {
    const grp = new THREE.Group();
    for (const k of [...this.tiles.keys()].sort((a, b) => a - b)) { const m = this.tiles.get(k).mesh(material, opts); if (m) grp.add(m); }
    grp.matrixAutoUpdate = false;
    return grp.children.length ? grp : null;
  }
}

/* Small detail (outlines of trees, parked scooters) is cut into 72 m cells that switch off beyond `far` metres. */
const LOD = [];
const cellKey = (x, z) => Math.floor(x / 72 + 40) * 100 + Math.floor(z / 72 + 40);
export function updateLOD(x, z, reach = 1) {
  for (const {mesh,far} of LOD) {
    const c=mesh.boundingSphere, dx=c.center.x-x, dz=c.center.z-z;
    const range=far*reach+c.radius;
    mesh.visible=dx*dx+dz*dz < range*range;
  }
}

/**
 * Instanced props bucketed per tile: items → one InstancedMesh per tile (frustum-culled by its own
 * instance bounds). place(item, matrix) fills the matrix; color(item) → THREE.Color | null.
 * pad widens the bounds for instances that move a little afterwards (swaying lanterns).
 */
export function instancedTiles(scene, geometry, material, items, place, { color = null, shadow = false, receive = true, pad = 0, key = null, far = 0 } = {}) {
  const groups = new Map();
  for (const it of items) { const k = key ? key(it) : (far ? cellKey : tileKey)(it.x, it.z); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
  const out = [], M = new THREE.Matrix4();
  for (const [, list] of [...groups].sort((a, b) => a[0] - b[0])) {
    const im = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((it, n) => { place(it, M); im.setMatrixAt(n, M); if (color) im.setColorAt(n, color(it)); });
    im.castShadow = shadow; im.receiveShadow = receive;
    im.computeBoundingSphere();
    if (pad && im.boundingSphere) im.boundingSphere.radius += pad;
    if (far) LOD.push({ mesh: im, far });
    scene.add(im);
    out.push({ mesh: im, items: list });
  }
  return out;
}

/** local→world transform for a frame centred at (x,y,z) rotated ry about +Y */
export function frame(x, y, z, ry = 0) {
  const cs = Math.cos(ry), sn = Math.sin(ry);
  return (lx, ly, lz) => [x + lx * cs + lz * sn, y + ly, z - lx * sn + lz * cs];
}

/**
 * Box centred at (x, y, z), size w (local x) × h × d (local z), rotated ry about Y.
 * faces: { px, nx, py, ny, pz, nz } → false to skip, or { uv, col, geo } to texture / colour / route a face.
 */
export function box(geo, x, y, z, w, h, d, col, ry = 0, faces = null) {
  const T = frame(x, y, z, ry), a = w / 2, b = h / 2, c = d / 2;
  const F = {
    pz: [T(-a, -b, c), T(a, -b, c), T(a, b, c), T(-a, b, c)],
    nz: [T(a, -b, -c), T(-a, -b, -c), T(-a, b, -c), T(a, b, -c)],
    px: [T(a, -b, c), T(a, -b, -c), T(a, b, -c), T(a, b, c)],
    nx: [T(-a, -b, -c), T(-a, -b, c), T(-a, b, c), T(-a, b, -c)],
    py: [T(-a, b, c), T(a, b, c), T(a, b, -c), T(-a, b, -c)],
    ny: [T(-a, -b, -c), T(a, -b, -c), T(a, -b, c), T(-a, -b, c)],
  };
  for (const k in F) {
    const f = faces ? faces[k] : undefined;
    if (f === false) continue;
    (f && f.geo || geo).quad(...F[k], f && f.uv || UV1, f && f.col != null ? f.col : col);
  }
}
/** axis-aligned box from min/max corners */
export function boxMM(geo, x0, y0, z0, x1, y1, z1, col, faces = null) {
  box(geo, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col, 0, faces);
}
/** inverted-hull outline for a box (draw with OUTLINE material, BackSide) */
export function hull(geo, x, y, z, w, h, d, t = 0.12, ry = 0) {
  box(geo, x, y, z, w + 2 * t, h + 2 * t, d + 2 * t, 0, ry, { ny: false });
}
export function hullMM(geo, x0, y0, z0, x1, y1, z1, t = 0.12) {
  hull(geo, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, t);
}

/** cylinder / cone / frustum standing on y (bottom), seg sides, optional caps */
export function cyl(geo, x, y, z, rt, rb, h, seg, col, { caps = true, ry = 0, uvScale = null } = {}) {
  const P = (r, a, yy) => [x + Math.sin(a) * r, yy, z + Math.cos(a) * r];
  for (let k = 0; k < seg; k++) {
    const a0 = ry + k / seg * Math.PI * 2, a1 = ry + (k + 1) / seg * Math.PI * 2;
    const uv = uvScale ? [k / seg * uvScale[0], 0, (k + 1) / seg * uvScale[0], uvScale[1]] : UV1;
    if (rt > 0.0001) geo.quad(P(rb, a0, y), P(rb, a1, y), P(rt, a1, y + h), P(rt, a0, y + h), uv, col);
    else geo.tri(P(rb, a0, y), P(rb, a1, y), [x, y + h, z], col);
    if (caps && rt > 0.0001) geo.tri([x, y + h, z], P(rt, a0, y + h), P(rt, a1, y + h), col);
    if (caps === 'both') geo.tri([x, y, z], P(rb, a1, y), P(rb, a0, y), col);
  }
}

/** thin square member (cord, cable, brace) of thickness t from point a to point b, any orientation, no end caps */
export function beam(geo, a, b, t, col) {
  let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
  const ref = Math.abs(dy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ux = dy * ref[2] - dz * ref[1], uy = dz * ref[0] - dx * ref[2], uz = dx * ref[1] - dy * ref[0];
  const ul = Math.hypot(ux, uy, uz) / (t / 2); ux /= ul; uy /= ul; uz /= ul;
  const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux; // d × u, already |t/2|
  const C = [[ux + vx, uy + vy, uz + vz], [-ux + vx, -uy + vy, -uz + vz], [-ux - vx, -uy - vy, -uz - vz], [ux - vx, uy - vy, uz - vz]];
  for (let k = 0; k < 4; k++) {
    const p = C[k], q = C[(k + 1) % 4];
    geo.quad([a[0] + p[0], a[1] + p[1], a[2] + p[2]], [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [b[0] + q[0], b[1] + q[1], b[2] + q[2]], [b[0] + p[0], b[1] + p[1], b[2] + p[2]], UV1, col);
  }
}

/** hipped roof over a w×d rectangle centred (x,z) at eave height y, rise h, eave overhang o */
export function hipRoof(geo, x, y, z, w, d, h, col, o = 0.6, ry = 0, soffit = null) {
  const long = w >= d;
  const W = (long ? w : d) / 2 + o, D = (long ? d : w) / 2 + o, r = Math.max(0, W - D);
  const T = frame(x, y, z, ry + (long ? 0 : Math.PI / 2));
  geo.quad(T(-W, 0, D), T(W, 0, D), T(r, h, 0), T(-r, h, 0), UV1, col);
  geo.quad(T(W, 0, -D), T(-W, 0, -D), T(-r, h, 0), T(r, h, 0), UV1, col);
  geo.tri(T(W, 0, D), T(W, 0, -D), T(r, h, 0), col);
  geo.tri(T(-W, 0, -D), T(-W, 0, D), T(-r, h, 0), col);
  geo.quad(T(-W, 0, -D), T(W, 0, -D), T(W, 0, D), T(-W, 0, D), UV1, soffit ?? col);
}

/** thin vertical panel (both faces) – used for signs: front uv / back uv (mirrored) */
export function panel(geo, x, y, z, w, h, ry, uvFront, uvBack = null, backCol = 0x9aa0a8, backGeo = null) {
  const T = frame(x, y, z, ry), a = w / 2, b = h / 2;
  geo.quad(T(-a, -b, 0), T(a, -b, 0), T(a, b, 0), T(-a, b, 0), uvFront, 0xffffff);
  if (uvBack) geo.quad(T(a, -b, 0), T(-a, -b, 0), T(-a, b, 0), T(a, b, 0), uvBack, 0xffffff);
  else if (backGeo) backGeo.quad(T(a, -b, -0.01), T(-a, -b, -0.01), T(-a, b, -0.01), T(a, b, -0.01), UV1, backCol);
}

/* ------------------------------------------------------------------ canvas atlas */
export class Atlas {
  constructor(w, h, { pad = 6 } = {}) {
    this.W = w; this.H = h; this.pad = pad;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.g = this.canvas.getContext('2d');
    this.x = pad; this.y = pad; this.row = 0;
    this.solid = new Map();
  }
  /** reserve a w×h region, paint it with draw(g, w, h) and return its uv rect */
  add(w, h, draw) {
    const p = this.pad;
    if (this.x + w + p > this.W) { this.x = p; this.y += this.row + 2 * p; this.row = 0; }
    if (this.y + h + p > this.H) { // never crash the game over a sign: warn once and reuse the first region
      if (!this.warned) { this.warned = true; console.warn('atlas full', this.W, this.H); }
      const r = { u0: 0, v0: 1 - 8 / this.H, u1: 8 / this.W, v1: 1, w, h }; r.uv = [r.u0, r.v0, r.u1, r.v1]; r.flip = [r.u1, r.v0, r.u0, r.v1];
      return r;
    }
    const x = this.x, y = this.y, g = this.g;
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    draw(g, w, h);
    g.restore();
    // bleed edges into the padding so mipmaps do not pick up neighbours
    const c = this.canvas;
    g.drawImage(c, x, y, w, 1, x, y - p, w, p);
    g.drawImage(c, x, y + h - 1, w, 1, x, y + h, w, p);
    g.drawImage(c, x, y - p, 1, h + 2 * p, x - p, y - p, p, h + 2 * p);
    g.drawImage(c, x + w - 1, y - p, 1, h + 2 * p, x + w, y - p, p, h + 2 * p);
    this.x += w + 2 * p; this.row = Math.max(this.row, h);
    const r = { u0: x / this.W, v0: 1 - (y + h) / this.H, u1: (x + w) / this.W, v1: 1 - y / this.H, w, h };
    r.uv = [r.u0, r.v0, r.u1, r.v1];
    r.flip = [r.u1, r.v0, r.u0, r.v1];
    return r;
  }
  /** uv rect of a flat colour swatch (for sign edges and backs) */
  swatch(color) {
    if (!this.solid.has(color)) {
      const r = this.add(8, 8, (g) => { g.fillStyle = color; g.fillRect(0, 0, 8, 8); });
      const du = (r.u1 - r.u0) * 0.3, dv = (r.v1 - r.v0) * 0.3;
      this.solid.set(color, [r.u0 + du, r.v0 + dv, r.u1 - du, r.v1 - dv]);
    }
    return this.solid.get(color);
  }
  /** sub-rect of a region (fractions, y measured from the top like the canvas) */
  static sub(r, fx0, fy0, fx1, fy1) {
    const du = r.u1 - r.u0, dv = r.v1 - r.v0;
    return [r.u0 + du * fx0, r.v1 - dv * fy1, r.u0 + du * fx1, r.v1 - dv * fy0];
  }
  texture({ anisotropy = 8 } = {}) {
    const t = new THREE.CanvasTexture(this.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return t;
  }
}

/* ------------------------------------------------------------------ paint helpers */
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
/** set a bold font that fits text into maxW, returns the px size used */
export function fit(g, text, maxW, px, weight = 900, family = SIGN_FONT) {
  let s = px;
  g.font = `${weight} ${s}px ${family}`;
  while (s > 8 && g.measureText(text).width > maxW) { s -= 1; g.font = `${weight} ${s}px ${family}`; }
  return s;
}
export function text(g, str, x, y, maxW, px, color, { weight = 900, align = 'center', base = 'middle', family = SIGN_FONT } = {}) {
  g.fillStyle = color; g.textAlign = align; g.textBaseline = base;
  fit(g, str, maxW, px, weight, family);
  g.fillText(str, x, y);
}
/** vertical (top-to-bottom) Chinese text centred on cx between y0 and y1 */
export function vtext(g, str, cx, y0, y1, maxPx, color, weight = 900) {
  const chars = [...str];
  const px = Math.min(maxPx, (y1 - y0) / chars.length);
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${weight} ${px * 0.92}px ${SIGN_FONT}`;
  const top = (y0 + y1) / 2 - px * chars.length / 2;
  chars.forEach((ch, k) => g.fillText(ch, cx, top + px * (k + 0.52)));
}
/** filled arrow: tip at distance len from the centre in direction ang (0 = up, +π/2 = right) */
export function arrow(g, cx, cy, len, ang, color, shaft = 0.26) {
  g.save(); g.translate(cx, cy); g.rotate(ang); g.fillStyle = color;
  const head = len * 0.5, hw = len * 0.42, sw = len * shaft / 2;
  g.beginPath();
  g.moveTo(0, -len); g.lineTo(hw, -len + head); g.lineTo(sw, -len + head); g.lineTo(sw, len * 0.62);
  g.lineTo(-sw, len * 0.62); g.lineTo(-sw, -len + head); g.lineTo(-hw, -len + head); g.closePath(); g.fill();
  g.restore();
}
/** 國道 plum-blossom shield: white rim, green band, white core, black number */
export function plum(g, cx, cy, R, num) {
  const petal = (k) => -Math.PI / 2 + k * Math.PI * 2 / 5;
  const shape = (s) => {
    g.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = petal(k), px = cx + Math.cos(a) * R * 0.5 * s, py = cy + Math.sin(a) * R * 0.5 * s;
      g.moveTo(px + R * 0.5 * s, py); g.arc(px, py, R * 0.5 * s, 0, Math.PI * 2);
    }
    g.moveTo(cx + R * 0.62 * s, cy); g.arc(cx, cy, R * 0.62 * s, 0, Math.PI * 2);
  };
  g.fillStyle = '#ffffff'; shape(1); g.fill('nonzero');
  g.fillStyle = '#007a36'; shape(0.88); g.fill('nonzero');
  g.fillStyle = '#ffffff'; shape(0.7); g.fill('nonzero');
  g.fillStyle = '#111111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, String(num), R * 0.9, R * 0.95, 900);
  g.fillText(String(num), cx, cy + R * 0.06);
}
/** 省道 shield (台1線): rounded shoulders tapering to a point, blue with white rim and number */
export function provShield(g, cx, cy, H, num) {
  const path = (s) => {
    const w = H * 0.46 * s, top = cy - H * 0.5 * s, bot = cy + H * 0.5 * s;
    g.beginPath();
    g.moveTo(cx, top + H * 0.05 * s);
    g.quadraticCurveTo(cx + w * 0.5, top - H * 0.02 * s, cx + w, top + H * 0.06 * s);
    g.quadraticCurveTo(cx + w * 1.04, cy + H * 0.12 * s, cx + w * 0.55, cy + H * 0.34 * s);
    g.quadraticCurveTo(cx + w * 0.2, bot - H * 0.08 * s, cx, bot);
    g.quadraticCurveTo(cx - w * 0.2, bot - H * 0.08 * s, cx - w * 0.55, cy + H * 0.34 * s);
    g.quadraticCurveTo(cx - w * 1.04, cy + H * 0.12 * s, cx - w, top + H * 0.06 * s);
    g.quadraticCurveTo(cx - w * 0.5, top - H * 0.02 * s, cx, top + H * 0.05 * s);
    g.closePath();
  };
  g.fillStyle = '#ffffff'; path(1); g.fill();
  g.fillStyle = TW.prov; path(0.9); g.fill();
  g.fillStyle = '#ffffff'; path(0.8); g.fill();
  g.fillStyle = TW.prov; path(0.74); g.fill();
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, String(num), H * 0.5, H * 0.46, 900);
  g.fillText(String(num), cx, cy - H * 0.02);
}
/** red-ring maximum speed sign */
export function speedMax(g, cx, cy, R, num) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = TW.red; g.lineWidth = R * 0.2; g.beginPath(); g.arc(cx, cy, R * 0.86, 0, Math.PI * 2); g.stroke();
  g.fillStyle = TW.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, String(num), R * 1.2, R * 0.9, 900); g.fillText(String(num), cx, cy + R * 0.05);
}
/** blue round minimum speed sign (藍底白字白邊) */
export function speedMin(g, cx, cy, R, num) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1d5fb8'; g.beginPath(); g.arc(cx, cy, R * 0.9, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, String(num), R * 1.2, R * 0.9, 900); g.fillText(String(num), cx, cy + R * 0.05);
}
