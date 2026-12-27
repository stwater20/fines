// Clusters of branches and foliage, instanced on the same tiles as the trunks.
import * as THREE from 'three';
import { toon, canvasTex } from './toon.js';
import { instancedTiles, rng } from './kit.js';
import { foliage, surface } from './env.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A single mipmapped spray shared by all trees. Paint the branches behind the leaves,
// so the same alpha cut-out also casts a detailed shadow on the pavement.
function sprayMap() {
  const R = rng(393);
  return canvasTex(384, 384, (g, w, h) => {
    const sprigs = [];
    for (let i = 0; i < 62; i++) {
      const a = i * 2.4, r = Math.sqrt(R()) * .421;
      const x = (.5 + Math.cos(a) * r) * w;
      const y = (.48 + Math.sin(a) * r * .91) * h + Math.abs(x - w / 2) * .11;
      g.lineWidth = R.range(1.2, 3); g.strokeStyle = '#605a50';
      g.beginPath(); g.moveTo(w * .5, h * .82);
      g.quadraticCurveTo(w * .5 + (x - w * .5) * .27, y + 32, x, y); g.stroke();
      sprigs.push([x, y, R.range(.67, 1.14)]);
    }
    for (const [x, y, light] of sprigs) for (let k = 0; k < 52; k++) {
      const a = k * 2.4, r = Math.sqrt(R()) * 35;
      const v = Math.min(255, Math.floor((k < 23 ? R.range(85, 156) : R.range(150, 265)) * light));
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + Math.floor(v * .9) + ')';
      g.beginPath(); g.ellipse(x + Math.cos(a)*r, y + Math.sin(a)*r*.74, R.range(3.5, 8.5), R.range(2.1,4.6), a*.6, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function branch(a, b, r0, r1, segments) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r1, r0, dir.length(), segments, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return g.translate(...from.lerp(to, .5).toArray());
}

function broadleaf() {
  const R = rng(380), p = [], n = [], c = [], sway = [], uv = [], idx = [];
  const wood = [branch([0,-.06,0],[.07,1.97,-.04],.205,.127,8), branch([.07,1.97,-.04],[-.08,4.38,.08],.134,.045,6)];
  // Distribute sprays around each of the main forks. Outward normals shade the
  // whole volume; a leaf is translucent whichever way the spray happens to face.
  function spray(x, y, z, angle, tilt, w, h) {
    const across = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const up = new THREE.Vector3(-Math.sin(angle) * Math.sin(tilt), Math.cos(tilt), Math.cos(angle) * Math.sin(tilt));
    const base = p.length / 3;
    for (const [u, v] of [[0,0],[1,0],[1,1],[0,1]]) {
      const pos = new THREE.Vector3(x, y, z).addScaledVector(across, (u-.5)*w).addScaledVector(up, (v-.5)*h);
      p.push(...pos.toArray()); uv.push(u, v);
      n.push(...new THREE.Vector3(pos.x, pos.y - 3.55, pos.z).normalize().toArray());
      const level = THREE.MathUtils.clamp((pos.y - 2.1) / 3.6, 0, 1);
      const b = (.49 + 1.23 * level) * R.range(.79,1.27);
      c.push(b * (.86 + .24*level), b, b); sway.push(.08 + level * .51);
    }
    idx.push(base,base+1,base+2, base,base+2,base+3);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399, reach = i < 5 ? 1.22 : .73;
    const x = Math.cos(a)*reach, z = Math.sin(a)*reach, y = 3.33 + .17*i + R.range(-.24,.24);
    const base = [.054,1.86+.16*i,-.03], fork = [x*.58, y-.72, z*.58];
    wood.push(branch(base,fork,.087,.053,5), branch(fork,[x,y,z],.054,.018,4));
    for (let j = 0; j < 3; j++) {
      const phi = a + j * 2.12, r = R.range(.21, .62);
      spray(x + Math.sin(phi)*r, y + j*.16, z + Math.cos(phi)*r, phi + R()*.58, R.range(-1.35,1.35), R.range(1.48,2.12), R.range(1.32,2.02));
    }
  }
  for (let i = 0; i < 5; i++) spray(R()-.5,4.85 + R()*.65,R()-.5,i*2.14,R.range(-1,1),1.94,1.97);
  const canopy = pack(p,n,c,sway); canopy.setIndex(idx);
  canopy.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const trunk = mergeGeometries(wood);
  for (const g of wood) g.dispose();
  return { trunk, canopy };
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

const LEAF = [0x6d8949, 0x83974b, 0xe0aaaf, 0x526e4b, 0x91964c].map(h => new THREE.Color(h));

/**
 * items: { x, z, s, kind, rot, prop?, palm? }. kind indexes LEAF. outer trees use a lighter model.
 * key(item) buckets the instances for culling; ground: height of the soil. onInst(mesh, items) binds instances to knockable props.
 */
export function plant(scene, items, { isOuter, onInst, key = null, ground = null }) {
  const M4 = (t, m, y, k = 1) => m.compose(P.set(t.x, y, t.z), Q.setFromEuler(E.set(0, t.rot, 0)), S.set(t.s * k, t.s * k, t.s * k));
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
  const { canopy, trunk } = broadleaf();
  const palmTrunk = new THREE.CylinderGeometry(0.17, 0.27, 8.2, 8, 3, true).translate(0, 4.1, 0);
  const leafMat = foliage(new THREE.MeshLambertMaterial({
    vertexColors: true, map: sprayMap(), alphaTest: .42, side: THREE.DoubleSide,
  }), 'crown');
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
    put(canopy, leafMat, round, y, { shadow: !outer || ground != null, color: leaf });
    put(palmTrunk, palmBark, palms, y, { shadow: !outer });
    put(palmTop(), palmMat, palms, y, { shadow: !outer, color: leaf });
  }
}
