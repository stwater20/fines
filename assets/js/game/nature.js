// Trees: rounded camphor-like crowns built from several lobes, royal palms, and shrubs. Instanced per map quadrant.
import * as THREE from 'three';
import { toon } from './toon.js';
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
      // Jagged silhouette without splits along shared triangles.
      const wobble = 1 + 0.085 * Math.sin(12 * vx + 7 * vz) + 0.075 * Math.cos(vy * 17 + 5 * vz);
      p.push(x + vx * wobble, y + vy * wobble, z + vz * wobble); n.push(vx / L, vy / squash / L, vz / L);
      const t = (y + vy - lo) / (hi - lo), k2 = (0.35 + 0.87 * t) * wobble; c.push(k2 * (0.94 + 0.08 * t), k2, k2 * 0.96); s.push(0.3 + 0.7 * t);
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

const LEAF = [0x547e49, 0x759c51, 0xf2a2bd, 0x396958, 0x8ea34c].map(h => new THREE.Color(h));

/**
 * items: { x, z, s, kind, rot, prop?, palm? }. kind indexes LEAF. outer trees use a lighter model.
 * key(item) buckets the instances for culling; ground: height of the soil. onInst(mesh, items) binds instances to knockable props.
 */
export function plant(scene, items, { isOuter, onInst, key = null, ground = null }) {
  const M4 = (t, m, y, k = 1) => m.compose(P.set(t.x, y, t.z), Q.setFromEuler(E.set(0, t.rot, 0)), S.set(t.s * k, t.s * k, t.s * k));
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
  const near = crown([[0, 3.55, 0, 1.62, 1], [1.12, 3.05, 0.35, 1.12, 1], [-0.95, 3.0, 0.62, 1.14, 1], [-0.1, 3.0, -1.12, 1.1, 1], [0.25, 4.55, 0.1, 1.06, 1]]);
  const far = crown([[0.08, 3.95, 0.1, 1.67, 1], [1.13, 3.22, 0.55, 1.17, 0], [-1.25, 3.26, 0.3, 1.38, 0], [0, 3.12, -1.06, 1.08, 0]]);
  const trunk = new THREE.CylinderGeometry(0.17, 0.3, 2.7, 7, 1, true).translate(0, 1.35, 0), palmTrunk = new THREE.CylinderGeometry(0.17, 0.27, 8.2, 8, 3, true).translate(0, 4.1, 0);
  const leafMat = foliage(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap }), 'crown');
  const palmMat = foliage(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap, side: THREE.DoubleSide }), 'palm');
  const bark = surface(toon(0x675043, { unique: true }), 'bark', {
    diffuse: `vec3 striation = texture2D(uNoise, vW.xz * 2.2 + vW.y * vec2(0.08, -0.09)).rgb;
       diffuseColor.rgb *= (0.55 + 0.8 * striation.r + 0.34 * striation.b) * (1.0 - smoothstep(1.18, 2.5, vW.y) * 0.59);`,
  });
  const palmBark = toon(0x938673);
  const leaf = (t) => LEAF[t.kind];
  const put = (geo, mat, list, y, opts) => { if (list.length) for (const { mesh, items: it } of instancedTiles(scene, geo, mat, list, (t, m) => M4(t, m, y), { key, ...opts })) onInst(mesh, it); };
  // A short contact shadow anchors the trunk even outside the moving sun shadow map.
  const soil = new THREE.PlaneGeometry(2.9, 2.9).rotateX(-Math.PI / 2);
  const shade = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `varying vec2 p; void main() {
      p = uv * 2.0 - 1.0;
      vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * v;
    }`,
    fragmentShader: `varying vec2 p; void main() {
      float r = dot(p, p);
      gl_FragColor = vec4(0.006, 0.01, 0.02, 0.59 * exp(-6.0 * r) + 0.18 * (1.0 - smoothstep(0.0, 1.0, r)));
    }`,
  });
  for (const outer of [false, true]) {
    const all = items.filter(t => isOuter(t) === outer), round = all.filter(t => !t.palm), palms = all.filter(t => t.palm), y = ground ?? (outer ? -0.1 : 0.2);
    if (!outer || ground != null) {
      // Leave the mark at ground level even if the player knocks the trunk over.
      instancedTiles(scene, soil, shade, all, (t, m) => M4(t, m, 0.208), { receive: false, key });
    }
    put(trunk, bark, round, y, { shadow: !outer });
    put(outer ? far : near, leafMat, round, y, { shadow: !outer || ground != null, color: leaf });
    put(palmTrunk, palmBark, palms, y, { shadow: !outer });
    put(palmTop(), palmMat, palms, y, { shadow: !outer, color: leaf });
  }
}
