// Toon (cel-shaded) material helpers + outlines
import * as THREE from 'three';

let gradient;
function gradientMap() {
  if (gradient) return gradient;
  // Half-Lambert ramp. Keep the illustrated shadows and soften the steps on curved surfaces.
  const ramp = [16, 25, 34, 44, 52, 60, 68, 77, 88, 104, 128, 158, 188, 214, 237, 255];
  const data = new Uint8Array(ramp.flatMap(v => [v, v, v, 255]));
  gradient = new THREE.DataTexture(data, ramp.length, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.LinearFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!opts.unique && cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...opts.params });
  if (!opts.unique) cache.set(key, m);
  return m;
}

export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x2a2546, side: THREE.BackSide });

/** Adds an inverted-hull outline to a box mesh of size w×h×d. */
export function outlineBox(mesh, w, h, d, t = 0.12) {
  const o = new THREE.Mesh(mesh.geometry, OUTLINE);
  o.scale.set((w + 2 * t) / w, (h + 2 * t) / h, (d + 2 * t) / d);
  o.castShadow = false;
  o.receiveShadow = false;
  mesh.add(o);
  return o;
}

export function outline(mesh, s = 1.06) {
  const o = new THREE.Mesh(mesh.geometry, OUTLINE);
  o.scale.setScalar(s);
  mesh.add(o);
  return o;
}

export function box(w, h, d, color, { outline: ol = true, t = 0.12, shadow = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'object' ? color : toon(color));
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (ol) outlineBox(m, w, h, d, t);
  return m;
}

/** Canvas texture helper for signs and labels. */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
