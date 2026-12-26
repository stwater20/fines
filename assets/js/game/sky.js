// Sky dome: gradient, sun or moon with halo, stylised clouds and stars, all in one draw call. Also the distant ridges.
import * as THREE from 'three';
import { ENV, noise } from './env.js';
import { Geo, rng } from './kit.js';

export const SUN_DIR = new THREE.Vector3(-60, 62, -62).normalize();

export function makeSky() {
  noise();
  const c = (h) => ({ value: new THREE.Color(h) });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: c(0x3b76d6), mid: c(0x8cc6ff), hor: c(0xffe4cf), lit: c(0xffffff), dim: c(0xb9d2ee), glow: c(0xfff2cf),
      sun: { value: SUN_DIR }, cover: { value: 0.5 }, uTime: ENV.time, uNight: ENV.night, uWet: ENV.wet, uNoise: ENV.noise,
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top, mid, hor, lit, dim, glow, sun; uniform float cover, uTime, uNight, uWet; uniform sampler2D uNoise; varying vec3 vP;
      float n(vec2 p) { return texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 2.7 + 0.31).g * 0.38; }
      float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        vec3 d = normalize(vP); float h = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.2, h)); c = mix(c, top, smoothstep(0.16, 0.72, h));
        c += glow * (pow(s, 6.0) * 0.16 + pow(s, 48.0) * 0.3) * (1.0 - uWet * 0.85) * (1.0 - uNight * 0.55);
        // stars
        if (uNight > 0.3 && d.y > 0.02) {
          vec2 g = vec2(atan(d.z, d.x) * 46.0, asin(d.y) * 46.0), id = floor(g), f = fract(g) - 0.5;
          float r = h21(id), tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
          c += vec3(0.9, 0.95, 1.0) * step(0.965, r) * smoothstep(0.16, 0.02, length(f + (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.6)) * tw * smoothstep(0.3, 0.9, uNight) * smoothstep(0.02, 0.25, d.y) * (1.0 - uWet);
        }
        // sun by day, moon with maria by night
        float disc = smoothstep(0.99860, 0.99885, s);
        vec3 moon = vec3(1.0, 0.98, 0.9) * (1.18 - 0.28 * smoothstep(0.5, 0.62, texture2D(uNoise, d.xy * 3.2).r));
        c = mix(c, mix(glow * 2.6, moon, smoothstep(0.55, 0.9, uNight)), disc * (1.0 - uWet));
        // high clouds on a plane, plus a bank of cumulus towards the horizon
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.16) * 0.115 + vec2(uTime * 0.0011, uTime * 0.0006), L = normalize(sun.xz) * 0.022;
          float cut = mix(0.60, 0.40, cover), a = n(p), b = n(p + L);
          float m = smoothstep(cut, cut + 0.035, a) * smoothstep(0.05, 0.2, d.y);
          vec3 cl = mix(dim, lit, smoothstep(-0.035, 0.035, a - b + 0.012)); cl = mix(cl, lit, smoothstep(cut + 0.05, cut, a) * 0.5);
          c = mix(c, cl, m * 0.94);
          float az = atan(d.z, d.x), u = az / 6.28318 * 5.0;
          float lift = texture2D(uNoise, vec2(u * 0.4 + uTime * 0.0004, 0.13)).r, e = d.y * 3.4;
          float bank = n(vec2(u + uTime * 0.0007, d.y * 1.5)) + (lift - 0.5) * 0.75 - e * 0.9 + mix(-0.08, 0.2, cover);
          float lb = n(vec2(u + uTime * 0.0007 + 0.012, d.y * 1.5 + 0.03)) + (lift - 0.5) * 0.75 - (d.y + 0.02) * 3.06 + mix(-0.08, 0.2, cover);
          float w = smoothstep(0.5, 0.525, bank);
          vec3 cb = mix(dim, lit, smoothstep(0.0, 0.05, bank - lb - 0.03)); cb = mix(cb, hor, 0.45 * smoothstep(0.16, 0.0, d.y));
          c = mix(c, cb, w * 0.92);
        }
        if (vP.y < 0.0) c = hor;
        c += (h21(gl_FragCoord.xy) - 0.5) / 180.0;   // hides banding
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 20), mat);
  sky.renderOrder = -1; sky.frustumCulled = false;
  return sky;
}

/**
 * Three layered mountain ranges as faceted ridges. gap: half angle (radians) left open around +x for the tunnel hills. k: scale.
 */
export function ridges(geo, { gap = 0.3, k: K = 1 } = {}) {
  const R = rng(4111);
  const layers = [[545, 60, 62, [0x2f7d62, 0x3c8f6c, 0x4aa077]], [650, 110, 90, [0x3f8f87, 0x4b9f96, 0x58aea3]], [780, 175, 120, [0x5b9fc0, 0x67abca, 0x74b8d4]]];
  layers.forEach(([rad, base, amp, cols], li) => {
    const N = 120, ph = R() * 9, H = [], J = [];
    for (let k = 0; k <= N; k++) {
      const a = (k % N) / N * Math.PI * 2;
      const v = 0.5 + 0.28 * Math.sin(a * 3 + ph) + 0.2 * Math.sin(a * 7 + ph * 2.1) + 0.16 * Math.sin(a * 13 + ph * 3.7) + (((k % N) * 7919 + li * 31) % 13) / 13 * 0.24;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), open = li < 2 ? Math.min(1, Math.max(0, (off - gap) / 0.28)) : Math.min(1, 0.35 + off);
      H.push(open ? Math.max(2, (base * 0.55 + amp * v) * open) : 0); // 0 = left out: the tunnel road runs through here
      J.push(((k % N) * 131 + li * 17) % 11 / 11 - 0.5);
    }
    const P = (k, r, y) => { const a = k / N * Math.PI * 2; return [Math.cos(a) * r * K, y * K, Math.sin(a) * r * K]; };
    for (let k = 0; k < N; k++) { // two rows of facets: foothill and crest, zig-zagged so that light catches the spurs
      if (!H[k] || !H[k + 1]) continue;
      const m0 = 0.5 + J[k] * 0.3, m1 = 0.5 + J[k + 1] * 0.3, d0 = rad - 46 - J[k] * 46, d1 = rad - 46 - J[k + 1] * 46;
      const A = P(k, d0 - 52, -3), B = P(k + 1, d1 - 52, -3), C = P(k, d0, H[k] * m0), D = P(k + 1, d1, H[k + 1] * m1), E = P(k, rad, H[k]), F = P(k + 1, rad, H[k + 1]);
      const col = (q) => cols[(k * 3 + q * 5 + ((k * k) % 7)) % 3];
      geo.tri(A, B, C, col(0)); geo.tri(B, D, C, col(1)); geo.tri(D, E, C, col(2)); geo.tri(D, F, E, col(1));
    }
  });
}
