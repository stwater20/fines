// Sky dome: gradient, sun or moon with halo, layered clouds and stars, all in one draw call. Also the distant ridges.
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
      float n(vec2 p) {
        vec2 q = mat2(1.9, 1.6, -1.6, 1.9) * p;
        return texture2D(uNoise, p).r * 0.56 + texture2D(uNoise, q).g * 0.26
             + texture2D(uNoise, p * 6.7).g * 0.13 + texture2D(uNoise, q * 8.0).r * 0.05;
      }
      float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        vec3 d = normalize(vP); float h = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.28, h)); c = mix(c, top, smoothstep(0.14, 0.74, h));
        c += glow * (pow(s, 6.0) * 0.16 + pow(s, 48.0) * 0.3) * (1.0 - uWet * 0.85) * (1.0 - uNight * 0.55);
        // stars
        if (uNight > 0.3 && d.y > 0.02) {
          vec2 g = vec2(atan(d.z, d.x) * 46.0, asin(d.y) * 46.0), id = floor(g), f = fract(g) - 0.5;
          float r = h21(id), tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
          c += vec3(0.9, 0.95, 1.0) * step(0.9, r) * (1.0 - smoothstep(0.01, 0.079, length(f + (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.6))) * tw * smoothstep(0.3, 0.9, uNight) * smoothstep(0.02, 0.25, d.y) * (1.0 - uWet);
        }
        // sun by day, moon with maria by night
        float disc = smoothstep(0.99969, 0.99974, s);
        vec3 moon = vec3(1.0, 0.98, 0.9) * (1.74 - 0.86 * smoothstep(0.4, 0.64, n(d.xy * 6.5)));
        c += glow * (0.35 * pow(s, 280.0) + 0.68 * pow(s, 1700.0)) * (1.0 - uWet);
        c = mix(c, mix(glow * 2.6, moon, smoothstep(0.55, 0.9, uNight)), disc * (1.0 - uWet));
        // Backlit billows, with a high, thin layer of wind-swept cloud.
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.085) * 0.23 + uTime * vec2(0.00092, 0.00045);
          vec2 L = normalize(sun.xz) * 0.025;
          float cut = mix(0.64, 0.29, cover), a = n(p), b = n(p + L);
          float edge = clamp((a - b) * 4.2 + 0.58, 0.0, 1.0);
          float cloud = smoothstep(cut - 0.025, cut + 0.1, a);
          float haze = smoothstep(0.48, 0.72, n(p * vec2(0.36, 1.27) - uTime * 0.001));
          vec3 cb = mix(dim, lit, edge * 0.84 + 0.16 * (1.0 - cloud));
          cb += glow * pow(s, 10.0) * (0.3 + edge * 0.38) * (1.0 - 0.88 * uNight) * (1.0 - uWet);
          c = mix(c, lit, haze * 0.25);
          c = mix(c, cb, cloud * smoothstep(0.02, 0.24, h) * (0.98 - uNight * 0.43));
        }
        if (vP.y < 0.0) c = hor;
        c += (h21(gl_FragCoord.xy) - 0.5) / 640.0;   // hides banding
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
    const N = 768, ph = R() * 9, H = [], J = [];
    for (let k = 0; k <= N; k++) {
      const a = (k % N) / N * Math.PI * 2;
      const v = 0.5 + 0.28 * Math.sin(a * 3 + ph) + 0.2 * Math.sin(a * 7 + ph * 2.1) + 0.16 * Math.sin(a * 13 + ph * 3.7) + 0.055 * Math.sin(41 * a + ph) + 0.034 * Math.sin(97 * a) + 0.045 * R();
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), open = li < 2 ? Math.min(1, Math.max(0, (off - gap) / 0.28)) : Math.min(1, 0.35 + off);
      H.push(open ? Math.max(2, (base * 0.55 + amp * v) * open) : 0); // 0 = left out: the tunnel road runs through here
      J.push(((k % N) * 131 + li * 17) % 11 / 11 - 0.5);
    }
    H[N] = H[0];
    const P = (k, r, y) => { const a = k / N * Math.PI * 2; return [Math.cos(a) * r * K, y * K * (K > 1 ? 0.50 : 0.78), Math.sin(a) * r * K]; };
    for (let k = 0; k < N; k++) { // two rows of facets: foothill and crest, zig-zagged so that light catches the spurs
      if (!H[k] || !H[k + 1]) continue;
      const m0 = 0.5 + J[k] * 0.3, m1 = 0.5 + J[k + 1] * 0.3, d0 = rad - 46 - J[k] * 46, d1 = rad - 46 - J[k + 1] * 46;
      const A = P(k, d0 - 52, -3), B = P(k + 1, d1 - 52, -3), C = P(k, d0, H[k] * m0), D = P(k + 1, d1, H[k + 1] * m1), E = P(k, rad, H[k]), F = P(k + 1, rad, H[k + 1]);
      const col = (q) => cols[(k * 3 + q * 5 + ((k * k) % 7)) % 3];
      geo.tri(A, B, C, col(0)); geo.tri(B, D, C, col(1)); geo.tri(D, E, C, col(2)); geo.tri(D, F, E, col(1));
    }
  });
}
