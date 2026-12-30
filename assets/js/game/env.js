// Shared shader inputs (time, night, rain) and the world-space surface shading that needs them:
// asphalt with wear and puddles, meadows with rice paddies, paved sidewalks, soft shade at the foot of buildings.
import * as THREE from 'three';
import { toon } from './toon.js';

export const ENV = {
  street: { value: null }, project: { value: new THREE.Matrix4() }, reflect: { value: 0 },
  time: { value: 0 }, night: { value: 0 }, wet: { value: 0 }, sheen: { value: new THREE.Color(0x9fc6e8) }, noise: { value: null } };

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

// Disturb the reflected sky with patches of standing water and fine surface ripples.
const WET_STONE = `
  if (uWet > 0.01) {
    vec3 ray = normalize(cameraPosition - vW);
    float fr = pow(1.0 - clamp(ray.y, 0.0, 1.0), 3.0);
    vec3 q = texture2D(uNoise, vW.xz / 31.0).rgb;
    vec3 t = texture2D(uNoise, vW.xz / 4.7).rgb;
    float water = smoothstep(0.51, 0.59, q.g + (t.r - 0.5) * 0.32);
    float ripple = texture2D(uNoise, vW.xz / 2.3 + vec2(0.0, uTime * 0.25)).r;
    vec3 reflected = uSheen * (0.65 + 0.35 * ripple);
    outgoingLight += reflected * uWet * fr * mix(0.05, 0.23, water);
  }`;
/** Grid streets have paired tyre tracks. On both maps, sample aggregate in metres so it stays fixed as the player moves. */
export function asphalt(color, grid = true) {
  return surface(toon(color, { unique: true }), grid ? 'asphalt' : 'asphalt-plain', {
    uniforms: { uStreet: ENV.street, uProject: ENV.project, uReflect: ENV.reflect },
    pars: 'uniform sampler2D uStreet; uniform mat4 uProject; uniform float uReflect;',
    diffuse: `
      vec3 tar = texture2D(uNoise, vW.xz / 33.0).rgb;
      vec3 stone = texture2D(uNoise, vW.xz / 9.4).rgb;
      vec3 grit = texture2D(uNoise, vW.xz / 3.65).rgb;
      float chips = 0.92 * (grit.b - 0.5) + 0.65 * (stone.b - 0.5);
      float wear = 0.65 * (tar.r - 0.5) + 0.34 * (stone.g - 0.5) + 0.22 * (grit.r - 0.5);
      float seam = smoothstep(0.66, 0.69, tar.g + 0.07 * (stone.r - 0.5));
      float k = 1.0 + wear + chips - 0.2 * seam;
      ${grid ? `vec2 d = abs(mod(vW.xz + 50.0, 100.0) - 50.0);
      float inside = step(max(abs(vW.x), abs(vW.z)), 252.0);
      float across = d.x < 6.0 && d.y > 9.0 ? d.x : d.y < 6.0 && d.x > 9.0 ? d.y : 99.0;
      float lane = abs(across - 3.0 + 0.22 * (tar.g - 0.5));
      k -= inside * 0.26 * (1.0 - smoothstep(0.09, 0.60, abs(lane - 0.82))) * (0.4 + stone.r);
      k -= inside * 0.25 * smoothstep(4.9, 6.0, min(d.x, d.y));` : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.098, 0.112), 0.76);
      diffuseColor.rgb *= max(0.14, k) * (1.0 - 0.48 * uWet);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.22, 1.12, 1.0), uNight);`,
    light: `
      vec3 ray = normalize(cameraPosition - vW);
      float fr = pow(1.0 - clamp(ray.y, 0.0, 1.0), 3.0);
      vec3 rough = texture2D(uNoise, vW.xz / 12.3).rgb;
      float film = 0.68 + (rough.b - 0.5) * 0.75 + (rough.r - 0.5) * 0.62;
      outgoingLight += film * (fr * uSheen * 0.101 + uNight * vec3(0.016, 0.019, 0.029));
      if (uWet > 0.01 || uReflect > 0.0) {
        vec3 drops = texture2D(uNoise, vW.xz / 4.7).rgb - 0.5;
        float water = smoothstep(0.46, 0.61, texture2D(uNoise, vW.xz / 31.0).g + drops.r * 0.35);
        vec3 reflection = uSheen;
        if (uReflect > 0.0) {
          vec4 q = uProject * vec4(vW, 1.0);
          vec2 uv = q.xy * (0.5 / max(q.w, 0.01)) + 0.5;
          float fade = smoothstep(0.0, 0.08, 0.5 - max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
          vec2 jitter = drops.rg + rough.gb - 0.5;
          if (uWet > 0.01) {
            vec2 flow = texture2D(uNoise, vW.xz / 3.7 + vec2(.011, .095) * uTime).rg - .5;
            jitter += flow * water * uWet * .82;
          }
          uv += jitter * vec2(.018, .082) * (1.0 - .68 * water * uWet);
          vec3 buildings = texture2D(uStreet, uv).rgb;
          reflection = mix(reflection, buildings, fade);
        }
        float strength = uWet * (.17 + .72 * water) + uNight * uReflect * (.28 + .22 * water);
        outgoingLight += reflection * (0.12 + 0.88 * fr) * strength * (0.85 + drops.b * 0.53);
      }`,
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
      tile *= 0.88 + 0.24 * texture2D(uNoise, vW.xz / 4.6).b - far * 0.2 * smoothstep(0.44, 0.48, max(f.x * 0.98, f.y));
      vec3 lot = diffuseColor.rgb * vec3(0.93, 0.93, 0.92) * (0.92 + a.r * 0.18);
      vec3 col = mix(tile, lot, smoothstep(10.0, 10.15, e));
      float strip = step(9.12, e) * step(e, 9.5) * step(12.0, max(d.x, d.y));
      vec2 s = fract(vW.xz * 3.2) - 0.5;
      col = mix(col, vec3(0.95, 0.66, 0.16) * (1.0 - far * 0.18 * step(0.1, dot(s, s))), strip * 0.86);
      diffuseColor.rgb = col * mix(1.0, 0.7, uWet);`,
    light: WET_STONE,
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
      tile *= 0.88 + 0.24 * texture2D(uNoise, vW.xz / 4.6).b - far * 0.18 * smoothstep(0.44, 0.48, max(f.x * 0.98, f.y));
      diffuseColor.rgb = tile * mix(1.0, 0.7, uWet);`,
    light: WET_STONE,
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
    light: WET_STONE,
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
  const leaves = surface(mat, 'leaf-' + key, {
    vpars: 'attribute float aSway;\n',
    vertex: `{ vec4 o = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float ph = o.x * 0.21 + o.z * 0.17;
      transformed.xz += aSway * vec2(sin(uTime * 1.35 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.3 + position.y), 0.7 * cos(uTime * 1.1 + ph * 1.4)) * 0.11; }`,
    diffuse: `diffuseColor.rgb *= (1.0 - .22 * uWet);`,
    light: `outgoingLight += diffuseColor.rgb * vec3(1.0, .64, .25) * uNight * .27 * exp(-max(vW.y, 0.0)/4.0);`,
  });
  if (key === 'crown') {
    const prepare = leaves.onBeforeCompile;
    leaves.onBeforeCompile = sh => {
      prepare(sh);
      // Only the shadow caster needs double-sided normals. Both sides of a leaf share the crown lighting.
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    };
  }
  return leaves;
}

/** Shared road paint. Pigment follows the same aggregate as the asphalt beneath it. */
export function roadPaint(color) {
  const mat = new THREE.MeshLambertMaterial({ color: color ?? 0xffffff, vertexColors: color == null });
  return surface(mat, 'reflective-markings', {
    diffuse: `
      vec3 grain = texture2D(uNoise, vW.xz / 3.65).rgb;
      float rubbed = texture2D(uNoise, vW.xz / 7.8).r * .67 + .33 * grain.g;
      float holes = smoothstep(.64,.78, rubbed * .7 + grain.b * .3);
      diffuseColor.rgb *= (.64 + .36 * grain.b - holes * .67) * (1. - .14 * uWet);`,
    light: `outgoingLight += diffuseColor.rgb * (uNight * .24 + uWet * .13);`,
  });
}

/** Turf shares one draw with footpaths in 晴空市. Leave the paving colours alone. */
export function urbanLawn(color) {
  const mat = new THREE.MeshLambertMaterial({ color: color ?? 0xffffff, vertexColors: color == null });
  return surface(mat, 'urban-lawn', {
    diffuse: `
      vec3 a = texture2D(uNoise, vW.xz / 63.).rgb;
      vec3 b = texture2D(uNoise, vW.xz / 4.1).rgb;
      float turf = smoothstep(.01,.1,diffuseColor.g - diffuseColor.r);
      vec3 grass = mix(vec3(.043,.095,.048), vec3(.24,.31,.087), smoothstep(.2,.79,.77*a.g + .23*b.r));
      diffuseColor.rgb = mix(diffuseColor.rgb, grass, turf) * (.69 + .64*b.b) * (1. - .24*uWet);`,
  });
}
