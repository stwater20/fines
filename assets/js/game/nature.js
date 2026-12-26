// Trees: rounded camphor-like crowns built from several lobes, royal palms, and shrubs. Instanced per map quadrant.
import * as THREE from 'three';
import { toon, OUTLINE } from './toon.js';
import { instancedTiles } from './kit.js';
import { foliage, surface } from './env.js';

/** merge lobes [x, y, z, r, detail] into one crown with a light-to-dark gradient and per-vertex sway */
function crown(lobes, squash = 0.86) {
  const p = [], n = [], c = [], s = [];
  let lo = Infinity, hi = -Infinity;
  for (const [, y, , r] of lobes) { lo = Math.min(lo, y - r * squash); hi = Math.max(hi, y + r * squash); }
  for (const [x, y, z, r, det] of lobes) {
    const g = new THREE.IcosahedronGeometry(r, det), P = g.attributes.position;
    const buried = (k) => lobes.some(o => o[0] !== x && Math.hypot(x + P.getX(k) - o[0], (y + P.getY(k) * squash - o[1]) / squash, z + P.getZ(k) - o[2]) < o[3] * 0.93);
    for (let k = 0; k < P.count; k++) {
      if (k % 3 === 0 && buried(k) && buried(k + 1) && buried(k + 2)) { k += 2; continue; } // hidden inside another lobe
      const vx = P.getX(k), vy = P.getY(k) * squash, vz = P.getZ(k), L = Math.hypot(vx, vy / squash, vz) || 1;
      p.push(x + vx, y + vy, z + vz); n.push(vx / L, vy / squash / L, vz / L);
      const t = (y + vy - lo) / (hi - lo), k2 = 0.7 + 0.42 * t; c.push(k2 * (0.94 + 0.08 * t), k2, k2 * 0.96); s.push(0.3 + 0.7 * t);
    }
  }
  return pack(p, n, c, s);
}
function pack(p, n, c, s) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(s, 1));
  return g;
}
/** royal palm: arching fronds around the top of a tall trunk (unit scale: 9 m) */
function palmTop() {
  const p = [], n = [], c = [], s = [], N = 11;
  const tri = (a, b, d, k, w) => { for (const v of [a, b, d]) { p.push(...v[0]); n.push(0.15 * v[0][0], 0.98, 0.15 * v[0][2]); c.push(k, k, k * 0.92); s.push(w * v[1]); } };
  for (let f = 0; f < N; f++) {
    const a = f / N * Math.PI * 2 + (f % 2) * 0.12, up = f % 2 ? 1.1 : 0.45, L = f % 2 ? 2.7 : 3.2, W = 0.44;
    const at = (t, side) => { const r = L * t, y = 8.1 + up * Math.sin(t * 2.1) * 1.1 - t * t * (f % 2 ? 1.3 : 2.3), w = W * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) * side; return [[Math.cos(a) * r - Math.sin(a) * w, y - Math.abs(side) * 0.16, Math.sin(a) * r + Math.cos(a) * w], 0.4 + t]; };
    for (let k = 0; k < 4; k++) for (const e of [-1, 1]) {
      const t0 = k / 4, t1 = (k + 1) / 4, A = at(t0, 0), B = at(t1, 0), C = at(t0, e), D = at(t1, e), tone = 0.78 + 0.1 * (e > 0) + 0.16 * t1;
      tri(A, B, D, tone, 0.9); tri(A, D, C, tone, 0.9);
    }
  }
  return pack(p, n, c, s);
}

const LEAF = [0x58b05f, 0x74c46c, 0xf2a2bd, 0x49a26a, 0x9ccc5e].map(h => new THREE.Color(h));

/**
 * items: { x, z, s, kind, rot, prop?, palm? }. kind indexes LEAF. outer trees use a lighter model without outline.
 * key(item) buckets the instances for culling; ground: height of the soil. onInst(mesh, items) binds instances to knockable props.
 */
export function plant(scene, items, { isOuter, onInst, key = null, ground = null }) {
  const M4 = (t, m, y, k = 1) => m.compose(P.set(t.x, y, t.z), Q.setFromEuler(E.set(0, t.rot, 0)), S.set(t.s * k, t.s * k, t.s * k));
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
  const near = crown([[0, 3.55, 0, 1.62, 1], [1.12, 3.05, 0.35, 1.12, 1], [-0.95, 3.0, 0.62, 1.14, 1], [-0.1, 3.0, -1.12, 1.1, 1], [0.25, 4.55, 0.1, 1.06, 1]]);
  const far = crown([[0, 3.5, 0, 1.9, 1], [1.15, 2.95, 0.4, 1.2, 0], [-1.05, 2.9, -0.4, 1.25, 0]]);
  const hullOf = (g, k) => { const h = g.clone(), a = h.attributes.position, b = h.attributes.normal; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) + b.getX(i) * k, a.getY(i) + b.getY(i) * k, a.getZ(i) + b.getZ(i) * k); return h; };
  const trunk = new THREE.CylinderGeometry(0.17, 0.3, 2.7, 7, 1, true).translate(0, 1.35, 0), palmTrunk = new THREE.CylinderGeometry(0.17, 0.27, 8.2, 8, 3, true).translate(0, 4.1, 0);
  const leafMat = foliage(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap }), 'crown');
  const palmMat = foliage(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap, side: THREE.DoubleSide }), 'palm');
  const sway = { vpars: 'attribute float aSway;\n', vertex: '{ vec4 o = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float ph = o.x * 0.21 + o.z * 0.17; transformed.xz += aSway * vec2(sin(uTime * 1.35 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.3 + position.y), 0.7 * cos(uTime * 1.1 + ph * 1.4)) * 0.11; }' };
  const edgeMat = surface(OUTLINE.clone(), 'leaf-edge', sway);
  const bark = toon(0x8f6549), palmBark = toon(0xb9ab97);
  const leaf = (t) => LEAF[t.kind];
  const put = (geo, mat, list, y, opts) => { if (list.length) for (const { mesh, items: it } of instancedTiles(scene, geo, mat, list, (t, m) => M4(t, m, y), { key, ...opts })) onInst(mesh, it); };
  for (const outer of [false, true]) {
    const all = items.filter(t => isOuter(t) === outer), round = all.filter(t => !t.palm), palms = all.filter(t => t.palm), y = ground ?? (outer ? -0.1 : 0.2);
    put(trunk, bark, round, y, { shadow: !outer });
    put(outer ? far : near, leafMat, round, y, { shadow: !outer, color: leaf });
    if (!outer) put(hullOf(near, 0.075), edgeMat, round, y, { receive: false, far: 95 });
    put(palmTrunk, palmBark, palms, y, { shadow: !outer });
    put(palmTop(), palmMat, palms, y, { shadow: !outer, color: leaf });
  }
}
