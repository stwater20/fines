// Shared shader inputs (time, night, rain) and the world-space surface shading that needs them:
// asphalt with wear and puddles, meadows with rice paddies, paved sidewalks, soft shade at the foot of buildings.
import * as THREE from 'three';
import { toon } from './toon.js';

export const ENV = { time: { value: 0 }, night: { value: 0 }, wet: { value: 0 }, sheen: { value: new THREE.Color(0x9fc6e8) }, noise: { value: null } };

/* ------------------------------------------------------------------ tileable noise: r, g smooth · b fine grain */
function hash(x, y, s) { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }
function fbm(x, y, per, s) {
  let v = 0, a = 0.5, p = per;
  for (let o = 0; o < 4; o++) {
    const fx = x * p, fy = y * p, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, w = fy - iy;
    const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w), H = (i, j) => hash((ix + i) % p, (iy + j) % p, s + o * 13);
    v += a * ((H(0, 0) * (1 - su) + H(1, 0) * su) * (1 - sw) + (H(0, 1) * (1 - su) + H(1, 1) * su) * sw);
    a *= 0.5; p *= 2;
  }
  return v / 0.9375;
}
function noiseTexture(n = 256) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    d[i] = 255 * fbm(x / n, y / n, 4, 1); d[i + 1] = 255 * fbm(x / n, y / n, 5, 7); d[i + 2] = 255 * hash(x, y, 3); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
export function noise() { return (ENV.noise.value ||= noiseTexture()); }

/* ------------------------------------------------------------------ patched toon materials */
const PARS = 'uniform float uTime, uNight, uWet; uniform vec3 uSheen; uniform sampler2D uNoise; varying vec3 vW;\n';
/** insert GLSL into a lit material. diffuse: edits diffuseColor.rgb; light: edits outgoingLight; vertex: moves transformed */
export function surface(mat, key, { pars = '', diffuse = '', light = '', vertex = '', vpars = '', uniforms = {} }) {
  noise();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: ENV.time, uNight: ENV.night, uWet: ENV.wet, uSheen: ENV.sheen, uNoise: ENV.noise }, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime;\n' + vpars)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${vertex}
        #ifdef USE_INSTANCING
          vW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + pars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{' + diffuse + '}')
      .replace('#include <opaque_fragment>', '{' + light + '}\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'surface-' + key;
  return mat;
}

const WET_LIGHT = `
  if (uWet > 0.01) {
    vec3 V = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float fr = pow(1.0 - clamp(dot(V, up), 0.0, 1.0), 3.0);
    vec4 q = texture2D(uNoise, vW.xz / 61.0);
    float puddle = smoothstep(0.52, 0.6, q.g), rip = texture2D(uNoise, vW.xz / 2.3 + vec2(0.0, uTime * 0.35)).r;
    vec3 neon = mix(vec3(1.0, 0.42, 0.24), vec3(0.24, 0.52, 1.0), smoothstep(0.35, 0.65, q.r));
    vec3 refl = mix(uSheen, uSheen * 0.6 + neon * 0.42, uNight);
    outgoingLight += refl * uWet * fr * mix(0.22, 0.95, puddle) * (0.75 + 0.5 * rip);
  }`;

/** grid: 晴空市's 100 m street grid gets wheel tracks along its lanes; real streets (false) only general wear */
export function asphalt(color, grid = true) {
  return surface(toon(color, { unique: true }), grid ? 'asphalt' : 'asphalt-plain', {
    diffuse: `
      vec3 a = texture2D(uNoise, vW.xz / 43.0).rgb, b = texture2D(uNoise, vW.xz / 5.3).rgb;
      float k = 1.0 + (a.r - 0.5) * 0.26 + (b.b - 0.5) * 0.16 + (b.r - 0.5) * 0.08;
      ${grid ? `vec2 d = abs(mod(vW.xz + 50.0, 100.0) - 50.0);           // distance to the nearest street in x and z
      float inside = step(max(abs(vW.x), abs(vW.z)), 252.0);
      float q = d.x < 6.0 && d.y > 9.0 ? d.x : d.y < 6.0 && d.x > 9.0 ? d.y : 99.0, lane = abs(q - 3.0);
      k -= inside * (0.085 * smoothstep(0.5, 0.12, abs(lane - 0.82)) + 0.05 * smoothstep(0.4, 0.0, lane)) * (0.5 + a.g);` : ''}
      diffuseColor.rgb *= k * mix(1.0, 0.6, uWet);`,
    light: WET_LIGHT,
  });
}

const PADDIES = 12;
/** meadow with three grass tones and rice paddies at the given rectangles [x0, z0, x1, z1] */
export function meadow(color, paddies) {
  const list = Array.from({ length: PADDIES }, (_, k) => new THREE.Vector4(...(paddies[k] || [0, 0, 0, 0])));
  return surface(toon(color, { unique: true }), 'meadow', {
    uniforms: { uPaddy: { value: list } },
    pars: `uniform vec4 uPaddy[${PADDIES}];\n`,
    diffuse: `
      vec3 a = texture2D(uNoise, vW.xz / 170.0).rgb, b = texture2D(uNoise, vW.xz / 23.0).rgb;
      float t = a.r * 0.65 + b.g * 0.35;
      vec3 deep = diffuseColor.rgb * vec3(0.72, 0.86, 0.74), pale = diffuseColor.rgb * vec3(1.12, 1.07, 0.86);
      vec3 col = mix(deep, diffuseColor.rgb, smoothstep(0.43, 0.46, t)); col = mix(col, pale, smoothstep(0.56, 0.59, t));
      col *= 1.0 + (texture2D(uNoise, vW.xz / 3.7).b - 0.5) * 0.1;
      for (int i = 0; i < ${PADDIES}; i++) {
        vec4 r = uPaddy[i];
        if (vW.x < r.x || vW.x > r.z || vW.z < r.y || vW.z > r.w) continue;
        vec2 p = vW.xz - r.xy, cell = vec2(26.0, 19.0), f = mod(p, cell), e = min(f, cell - f);
        float id = fract(sin(dot(floor(p / cell), vec2(12.99, 78.23)) + float(i)) * 437.5);
        float path = smoothstep(1.1, 0.8, min(e.x, e.y)), far = smoothstep(170.0, 40.0, vViewPosition.z);
        vec3 rice = id < 0.3 ? vec3(0.36, 0.56, 0.17) : id < 0.68 ? vec3(0.25, 0.5, 0.16) : id < 0.86 ? vec3(0.62, 0.55, 0.16) : vec3(0.3, 0.44, 0.42);
        float rows = sin(f.y * 7.5 + texture2D(uNoise, p / 31.0).r * 4.0);
        rice *= 1.0 + rows * 0.16 * far + (a.g - 0.5) * 0.3;
        col = mix(rice, vec3(0.5, 0.52, 0.27), path);
      }
      diffuseColor.rgb = col * mix(1.0, 0.72, uWet);`,
  });
}

/** sidewalk slab: pavers and a tactile strip near the street, plain concrete further in */
export function pavement(color) {
  return surface(toon(color, { unique: true }), 'pavement', {
    diffuse: `
      vec2 d = abs(mod(vW.xz + 50.0, 100.0) - 50.0); float e = min(d.x, d.y);
      vec3 a = texture2D(uNoise, vW.xz / 37.0).rgb;
      vec2 g = vW.xz * vec2(1.25, 2.5); g.x += 0.5 * mod(floor(g.y), 2.0);
      vec2 c = floor(g), f = abs(fract(g) - 0.5);
      float far = smoothstep(70.0, 18.0, vViewPosition.z), id = texture2D(uNoise, (c + 0.5) / 256.0).b;
      vec3 tile = diffuseColor.rgb * mix(1.0, 0.9 + id * 0.2, far); tile = mix(tile, tile * vec3(1.0, 0.86, 0.76), step(0.7, id) * far * 0.8);
      tile *= 1.0 - far * 0.2 * smoothstep(0.44, 0.48, max(f.x * 0.98, f.y));
      vec3 lot = diffuseColor.rgb * vec3(0.93, 0.93, 0.92) * (0.92 + a.r * 0.18);
      vec3 col = mix(tile, lot, smoothstep(10.0, 10.15, e));
      float strip = step(9.12, e) * step(e, 9.5) * step(12.0, max(d.x, d.y));
      vec2 s = fract(vW.xz * 3.2) - 0.5;
      col = mix(col, vec3(0.95, 0.66, 0.16) * (1.0 - far * 0.18 * step(0.1, dot(s, s))), strip * 0.86);
      diffuseColor.rgb = col * mix(1.0, 0.7, uWet);`,
    light: WET_LIGHT.replace('0.22, 0.95', '0.08, 0.4'),
  });
}

/** pavers that follow no particular street: the pavements of the real map */
export function paving(color) {
  return surface(toon(color, { unique: true }), 'paving', {
    diffuse: `
      vec3 a = texture2D(uNoise, vW.xz / 37.0).rgb;
      vec2 g = vW.xz * vec2(1.25, 2.5); g.x += 0.5 * mod(floor(g.y), 2.0);
      vec2 c = floor(g), f = abs(fract(g) - 0.5);
      float far = smoothstep(60.0, 14.0, vViewPosition.z), id = texture2D(uNoise, (c + 0.5) / 256.0).b;
      vec3 tile = diffuseColor.rgb * mix(1.0, 0.9 + id * 0.2, far) * (0.93 + a.r * 0.14); tile = mix(tile, tile * vec3(1.0, 0.87, 0.78), step(0.74, id) * far * 0.7);
      tile *= 1.0 - far * 0.18 * smoothstep(0.44, 0.48, max(f.x * 0.98, f.y));
      diffuseColor.rgb = tile * mix(1.0, 0.7, uWet);`,
    light: WET_LIGHT.replace('0.22, 0.95', '0.08, 0.4'),
  });
}

/** granite court: large slabs, a lighter processional way along x = cx and scattered darker stones */
export function slabs(color, cx, half) {
  return surface(toon(color, { unique: true }), 'slabs', {
    pars: 'uniform vec2 uWay;\n', uniforms: { uWay: { value: new THREE.Vector2(cx, half) } },
    diffuse: `
      float way = step(abs(vW.x - uWay.x), uWay.y), edge = smoothstep(0.16, 0.1, abs(abs(vW.x - uWay.x) - uWay.y - 0.2));
      vec2 g = mix(vec2(vW.x / 1.9, vW.z / 1.25), vec2((vW.x - uWay.x) / (uWay.y * 2.0) + 0.5, vW.z / 2.2), way);
      g.x += 0.5 * mod(floor(g.y), 2.0) * (1.0 - way);
      vec2 c = floor(g), f = abs(fract(g) - 0.5);
      float far = smoothstep(90.0, 22.0, vViewPosition.z), id = texture2D(uNoise, (c + 0.5) / 256.0).b, a = texture2D(uNoise, vW.xz / 41.0).r;
      vec3 col = diffuseColor.rgb * mix(1.0, 0.88 + id * 0.2, far) * (0.9 + a * 0.2);
      col = mix(col, col * vec3(0.92, 0.8, 0.74), step(0.78, id) * far);
      col = mix(col, vec3(0.9, 0.86, 0.78) * (0.93 + id * 0.1), way * 0.75);
      col *= 1.0 - far * 0.24 * smoothstep(0.45, 0.485, max(f.x, f.y));
      col = mix(col, vec3(0.62, 0.27, 0.2), edge * 0.8);
      diffuseColor.rgb = col * mix(1.0, 0.7, uWet);`,
    light: WET_LIGHT.replace('0.22, 0.95', '0.08, 0.4'),
  });
}

/** still water with drifting highlights */
export function water(color) {
  return surface(toon(color, { unique: true }), 'water', {
    diffuse: `
      float a = texture2D(uNoise, vW.xz / 19.0 + uTime * 0.006).r, b = texture2D(uNoise, vW.xz / 13.0 - uTime * 0.008).g, w = abs(a - b);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.97, 1.0), smoothstep(0.022, 0.008, w) * 0.75) * (0.86 + a * 0.3);`,
    light: 'outgoingLight += uSheen * 0.12 * (1.0 - uNight * 0.7);',
  });
}

/** buildings: a little darker at the foot by day, warmed by the street at night */
export function streetShade(mat, key) {
  return surface(mat, 'shade-' + key, {
    diffuse: 'diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(0.0, 5.0, vW.y)) * mix(1.0, 0.86, uWet);',
    light: 'outgoingLight += diffuseColor.rgb * vec3(1.0, 0.56, 0.25) * uNight * 0.6 * exp(-max(vW.y, 0.0) / 4.5);',
  });
}

/** leaves: brighter towards the top, swaying in the wind */
export function foliage(mat, key) {
  return surface(mat, 'leaf-' + key, {
    vpars: 'attribute float aSway;\n',
    vertex: `{ vec4 o = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float ph = o.x * 0.21 + o.z * 0.17;
      transformed.xz += aSway * vec2(sin(uTime * 1.35 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.3 + position.y), 0.7 * cos(uTime * 1.1 + ph * 1.4)) * 0.11; }`,
    light: 'outgoingLight += diffuseColor.rgb * vec3(1.0, 0.6, 0.28) * uNight * 0.3 * exp(-max(vW.y, 0.0) / 6.0);',
  });
}
