// Signal faces whose picture changes at run time (道路交通標誌標線號誌設置規則 §200–204):
//  · 行人專用號誌: square lenses, 「站立行人」 red above 「行走行人」 green (animated, flashing near the end)
//  · countdown displays: green seconds on the pedestrian signal, red seconds left on the vehicle signal
// One quad per cell, all cells of a kind in one InstancedMesh. A per-instance frame index picks the picture
// from a strip texture and a per-instance colour lights it (values above 1 feed the bloom pass).
import * as THREE from 'three';

const DIGIT_W = 40, DIGIT_H = 64, LENS = 64;
export const BLANK = 10;                 // digit strip: 0–9, then an empty cell
export const STAND = 0, WALK_A = 1, WALK_B = 2;

function strip(frames, fw, fh, draw) {
  const c = document.createElement('canvas');
  c.width = fw * frames; c.height = fh;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  for (let k = 0; k < frames; k++) { g.save(); g.translate(k * fw, 0); draw(g, k, fw, fh); g.restore(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; // no mip bleeding between frames
  return tex;
}

/* seven-segment digits */
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function digits() {
  return strip(11, DIGIT_W, DIGIT_H, (g, k, w, h) => {
    if (k === BLANK) return;
    const m = 8, A = [m, m], B = [w - m, m], C = [m, h / 2], D = [w - m, h / 2], E = [m, h - m], F = [w - m, h - m];
    const S = { a: [A, B], b: [B, D], c: [D, F], d: [E, F], e: [C, E], f: [A, C], g: [C, D] };
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round';
    for (const s of SEG[k]) { const [p, q] = S[s]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  });
}

/* pedestrian pictograms (站立行人 / 行走行人, two walking frames) */
function lenses() {
  return strip(3, LENS, LENS, (g, k) => {
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (w, ...pts) => { g.lineWidth = w; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
    if (k === STAND) {
      g.beginPath(); g.arc(32, 12, 6.5, 0, Math.PI * 2); g.fill();
      g.fillRect(25, 20, 14, 21);
      line(5, 22, 22, 22, 39); line(5, 42, 22, 42, 39);
      line(6, 29, 41, 29, 58); line(6, 35, 41, 35, 58);
    } else {
      const wide = k === WALK_A;
      g.beginPath(); g.arc(34, 11, 6.5, 0, Math.PI * 2); g.fill();
      line(9, 33, 21, 30, 37);
      line(5, 32, 23, wide ? 39 : 36, 30, wide ? 43 : 38, 36);
      line(5, 32, 23, wide ? 25 : 28, 30, wide ? 22 : 26, 37);
      line(6, 30, 38, wide ? 38 : 34, 47, wide ? 42 : 35, 58);
      line(6, 30, 38, wide ? 25 : 28, 48, wide ? 19 : 25, 57);
    }
  });
}

function material(tex, frames) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex } },
    vertexShader: `attribute float aFrame; attribute vec3 aCol; varying vec2 vUv; varying vec3 vCol;
      void main() {
        vUv = vec2((uv.x + aFrame) / ${frames.toFixed(1)}, uv.y); vCol = aCol;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vCol;
      void main() {
        vec3 t = texture2D(map, vUv).rgb;
        gl_FragColor = vec4(vec3(0.03) + t * vCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class SignalFaces {
  constructor() { this.cells = { digit: [], lens: [] }; this.meshes = {}; }
  /** register a cell: centre p [x,y,z], facing ry (local +z towards the viewer), size w × h; returns its index */
  digit(p, ry, w, h) { this.cells.digit.push({ p, ry, w, h }); return this.cells.digit.length - 1; }
  lens(p, ry, s) { this.cells.lens.push({ p, ry, w: s, h: s }); return this.cells.lens.length - 1; }

  build(scene) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const [kind, tex, frames, first] of [['digit', digits(), 11, BLANK], ['lens', lenses(), 3, STAND]]) {
      const list = this.cells[kind];
      if (!list.length) continue;
      const geo = new THREE.PlaneGeometry(1, 1);
      const F = new Float32Array(list.length).fill(first), C = new Float32Array(list.length * 3).fill(0.08);
      geo.setAttribute('aFrame', new THREE.InstancedBufferAttribute(F, 1));
      geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(C, 3));
      const mesh = new THREE.InstancedMesh(geo, material(tex, frames), list.length);
      list.forEach((c, k) => mesh.setMatrixAt(k, M.compose(P.set(c.p[0], c.p[1], c.p[2]), Q.setFromAxisAngle(Y, c.ry), S.set(c.w, c.h, 1))));
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.meshes[kind] = mesh;
    }
  }

  /** set a cell's frame and colour (rgb array); only touches the GPU buffers when something changed */
  set(kind, k, frame, col) {
    const m = this.meshes[kind];
    if (!m) return;
    const F = m.geometry.attributes.aFrame, C = m.geometry.attributes.aCol, a = C.array, i = k * 3;
    if (F.array[k] === frame && a[i] === col[0] && a[i + 1] === col[1] && a[i + 2] === col[2]) return;
    F.array[k] = frame; a[i] = col[0]; a[i + 1] = col[1]; a[i + 2] = col[2];
    F.needsUpdate = true; C.needsUpdate = true;
  }
}
