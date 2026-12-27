// Shared material for the apartment blocks in 晴空市 and the four kinds of building in 信義區.
// A single quad covers a whole wall. The daytime map's alpha stores glass reflectance.
// Interior lights and furniture share the same window coordinates on a separate night map.
import * as THREE from 'three';
import { rng } from './kit.js';
import { surface } from './env.js';

export const BAYS = 8;
const WARM = ['#ffbf8b', '#ffdaaa', '#ffe9c8', '#ffc588', '#c1dfff'];
const OFFICE = ['#bcd8ec', '#e1f2ff', '#c4dce0', '#ffdbac', '#fee5ca'];
const rect = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
function shade(g, x, y, w, h, top, bottom) {
  const ramp = g.createLinearGradient(0, y, 0, y + h);
  ramp.addColorStop(0, top); ramp.addColorStop(1, bottom);
  rect(g, ramp, x, y, w, h);
}
function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  return c.getContext('2d');
}

// One pane of glass. Draw the cutouts before the mullions so the metal never reflects the sky.
function pane(day, lit, R, x, y, w, h, col, glass, home = false) {
  const blind = R() < (home ? .47 : .18) ? Math.floor(h * R.range(.15, .72)) : 0;
  const desk = R() < .6;
  shade(day, x, y, w, h, glass ? '#698890' : '#546871', glass ? '#35424d' : '#222c34');
  if (col) {
    lit.save();
    lit.globalAlpha = R.range(.74, 1);
    shade(lit, x, y, w, h, col, '#302f38');
    rect(lit, '#191d2370', x, y, w, h * .07);
    rect(lit, '#fffcf7', x + w * .16, y + h * .085, w * .68, 4);
    rect(lit, '#fffbe3bd', x + w * .28, y + h * .25, w * .44, 2);
    if (!home) {
      const mullion = Math.floor(x + R.range(.15,.8) * w);
      rect(lit, '#171c2744', mullion, y + 6, 3, h - 6);
      rect(lit, '#ede6df33', x, y + .38 * h, w, 2);
    }
    if (desk) {
      const left = x + w * R.range(.12, .53);
      rect(lit, '#161d31bb', left, y + .6 * h, w * .32, h * .15);
      rect(lit, '#11182bd9', x, y + h * .76, w, h * .24);
      rect(lit, '#233343cf', x + 4, y + h * .37, 4, h * .39);
    }
    if (home && R() < .45) {
      for (let i = 0; i < 3; i++) rect(lit, '#57301c88', x + 5 * i, y, 3, h);
    }
    lit.restore();
  }
  if (blind) {
    rect(day, '#bfc4ba62', x, y, w, blind);
    rect(lit, '#231b22a0', x, y, w, blind);
    for (let j = 2; j < blind; j += 4) {
      rect(day, '#25375655', x, y + j, w, 1);
      rect(lit, '#180e1577', x, y + j, w, 1);
    }
  }
  day.save();
  day.globalCompositeOperation = 'destination-out';
  day.globalAlpha = (glass ? .91 : .6) * R.range(.93, 1);
  day.fillStyle = '#000';
  day.fillRect(x, y, w, h);
  day.restore();
}

function apartment(g, e, R, i) {
  rect(g, '#faf9f6', 0, 0, 128, 128);
  for (let j = 0; j < 128; j += 8) {
    rect(g, '#50546619', j, 0, 1, 128);
    rect(g, '#50546619', 0, j, 128, 1);
  }
  shade(g, 0, 0, 128, 17, '#2524287d', '#35384700');
  rect(g, '#aaa9a3', 0, 125, 128, 3);
  const balcony = i % 4 === 2, col = R.pick(WARM);
  const h = balcony ? 58 : 64;
  for (let k = 0; k < 15; k++)
    shade(g, R.int(15, 110), 90, R.int(1, 6), R.int(10, 38), '#34322e33', '#342e2c00');
  rect(g, '#8a8c8c', 13, 17, 102, 75);
  rect(g, '#263138', 15, 18, 98, 73);
  for (const x of [18, 66]) pane(g, e, R, x, 22, 44, h, col, false, true);
  rect(g, '#849093', 62, 22, 2, h);
  rect(g, '#283338', 17, 39, 94, 2);
  rect(e, '#191a1e', 17, 39, 94, 2);
  shade(g, 11, 94, 106, 14, '#18191cab', '#4e443000');
  rect(g, '#c8c9c4', 11, 90, 106, 5);
  if (balcony) {
    rect(g, '#8a8f95', 8, 81, 112, 28);
    shade(g, 8, 82, 112, 25, '#6f7882', '#d8d8cd');
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      g.arc(18 + k * 7, 78, R.range(4, 9), 0, Math.PI * 2);
      g.fillStyle = R.pick(['#446e47', '#749342', '#538542']); g.fill();
    }
    for (let x = 10; x < 120; x += 8) rect(g, '#e5e9ed', x, 76, 3, 33);
    rect(g, '#fff', 8, 74, 112, 3);
  } else if (R() < .55) {
    // A/C condenser below the sill.
    rect(g, '#55526666', 76, 103, 32, 20);
    shade(g, 73, 99, 33, 21, '#ffffff', '#c1c8cc');
    g.beginPath(); g.arc(84, 109, 8, 0, 7); g.fillStyle = '#7d8793'; g.fill();
    for (let x = 77; x < 104; x += 4) rect(g, '#fff9', x, 102, 1, 15);
  }
}

function office(g, e, R, floor, glass) {
  const y = glass ? 5 : 23, h = glass ? 101 : 82;
  shade(g, 0, 0, 128, 128, glass ? '#a7b6b9' : '#e0dfd8', glass ? '#63777c' : '#faf8f5');
  rect(g, '#293940', 0, y - 4, 128, h + 8);
  rect(g, '#ffffff70', 0, y - 6, 128, 2);
  for (const x of [4, 68]) {
    const col = R() < .92 ? floor : R.pick(OFFICE);
    pane(g, e, R, x, y, 59, h, col, glass);
    rect(g, '#ced3d5ba', x - 4, y, 1.8, h);
    rect(g, '#152229bf', x - 2, y, 2, h);
    rect(g, '#16212a', x, y + h - 18, 59, 2);
    rect(e, '#161e27', x, y + h - 18, 59, 2);
  }
  shade(g, 0, y + h + 4, 128, 16, '#1118279e', '#26324600');
  if (!glass) shade(g, 0, 0, 128, 18, '#161b219b', '#1d2d3100');
  rect(g, '#27324b59', 0, 125, 128, 3);
  rect(g, '#27324b1c', 0, 0, 2, 128);
}

// Department stores have deep vertical ribs, champagne trim and pairs of display windows.
function mall(g, e, R, i) {
  shade(g, 0, 0, 128, 128, '#edeced', '#fffcf3');
  if (i % 4 === 0) {
    for (let x = 7; x < 125; x += 17) {
      rect(g, '#99999f', x, 0, 8, 128);
      rect(g, '#fff', x + 8, 0, 3, 128);
      shade(e, x + 2, 0, 4, 128, '#ffd087', '#693921');
    }
  } else {
    rect(g, '#413f47', 0, 12, 128, 107);
    for (const x of [5, 68]) pane(g, e, R, x, 16, 57, 98, R.pick(WARM), false);
    rect(g, '#b69b71', 0, 116, 128, 5);
    rect(e, '#cd9954', 0, 116, 128, 3);
  }
  rect(g, '#363e4d66', 0, 125, 128, 3);
}

function maps(kind) {
  const R = rng(716 + kind), day = canvas(512, 512), lit = canvas(512, 512);
  rect(lit, '#000', 0, 0, 512, 512);
  for (let row = 0; row < BAYS; row++) {
    const floor = R.pick(OFFICE);
    for (let i = 0; i < BAYS; i++) {
      for (const g of [day, lit]) g.setTransform(.5, 0, 0, .5, i * 64, row * 64);
      if (kind === 0) apartment(day, lit, R, i);
      else if (kind === 3) mall(day, lit, R, i);
      else office(day, lit, R, floor, kind === 2);
    }
  }
  return [day, lit].map(g => {
    const t = new THREE.CanvasTexture(g.canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}

// A cylindrical reflection strip. R = sky visibility, G = lit side of a tower, B = office lights.
// One filtered lookup replaces a second render of the street and works in the mirrors as well.
let strip;
function skyline() {
  if (strip) return strip;
  const R = rng(312), g = canvas(1024, 256);
  rect(g, '#ff0000', 0, 0, 1024, 256);
  for (let layer = 0; layer < 2; layer++) {
    for (let x = -4; x < 1024;) {
      const w = R.int(12, 45), y = (layer ? 158 : 114) + R.int(-47, 48), level = layer ? 85 : 157;
      rect(g, `rgb(0,${level},0)`, x, y, w, 256 - y);
      rect(g, '#00000069', x, y, Math.floor(w * .36), 256 - y);
      for (let j = y + 3; j < 256; j += 6) {
        rect(g, '#00000048', x, j, w, 3);
        if (R() < .5) rect(g, '#0059bf', x + R.int(0, w / 2), j, w * .35, 2);
      }
      x += w;
    }
  }
  strip = new THREE.CanvasTexture(g.canvas);
  strip.wrapS = THREE.RepeatWrapping;
  return strip;
}

export function facadeMaterial(kind, gradientMap) {
  const [map, emissiveMap] = maps(kind);
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0 });
  mat.userData.windows = true;
  return surface(mat, 'windows', {
    uniforms: { uSkyline: { value: skyline() }, uSuiteSize: { value: [1, 2, 3, 4][kind] } },
    vpars: 'varying vec3 vFacadeNormal;',
    vertex: 'vFacadeNormal = mat3(modelMatrix) * normal;',
    // Address suites in unwrapped wall coordinates. Adjacent windows share the
    // same interior and switch, even when the frame texture starts repeating.
    pars: `varying vec3 vFacadeNormal;
      uniform sampler2D uSkyline;
      uniform float uSuiteSize;
      float randomSuite(vec2 id) {
        vec3 p = fract(id.xyx * vec3(.1031, .103, .0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }`,
    diffuse: `
      vec2 wall = vec2(dot(vW.xz, vec2(vFacadeNormal.z, -vFacadeNormal.x)), vW.y);
      vec3 streaks = texture2D(uNoise, wall / vec2(12., 73.)).rgb;
      float blotches = texture2D(uNoise, wall / vec2(3.1, 11.)).r;
      float shade = smoothstep(.0, 23., vW.y);
      float patina = .66 + .44 * streaks.g + .21 * blotches + .1 * (streaks.b - .5);
      diffuseColor.rgb *= patina * mix(.46, .96, shade) * (1. - .15 * uWet);`,
    light: `
      vec3 eye = normalize(vW - cameraPosition);
      vec3 N = normalize(vFacadeNormal);
      vec3 R = reflect(eye, N);
      float grazing = 1. - clamp(-dot(eye, N), 0., 1.);
      vec2 uv = vec2(atan(R.z, R.x) / 6.283185 + .5, .22 + R.y * .88 + vW.y * .003);
      vec3 strip = texture2D(uSkyline, uv).rgb;
      vec3 sky = mix(uSheen * .63 + vec3(.24,.22,.18), uSheen * .42, smoothstep(.02,.75,R.y));
      vec3 opposite = mix(vec3(.018,.032,.044), vec3(.16,.23,.24), strip.g);
      vec3 day = mix(opposite, sky, strip.r) * mix(vec3(1.), vColor.rgb, .57);
      vec3 night = (.007 + strip.r * .028 + strip.g * .014) * vec3(.35,.62,1.) + vec3(.18,.14,.1) * strip.b;
      float glass = (1. - diffuseColor.a) * (.49 + .51 * grazing * grazing);
      vec3 light = totalEmissiveRadiance;
      vec3 ambient = outgoingLight - light;
      ambient *= 1. - .44 * uNight;
      ambient += diffuseColor.rgb * vec3(.54,.25,.105) * uNight * exp(-max(vW.y, 0.) / 4.5);
      vec2 room = floor(vMapUv * ${BAYS}.);
      vec2 suite = vec2(floor(room.x / uSuiteSize), room.y);
      float floorUse = randomSuite(vec2(floor(vColor.g * 43.), room.y));
      float activity = randomSuite(suite) + (floorUse - .5) * .87;
      float occupied = smoothstep(.53, .78, activity);
      float outputLevel = occupied * (.2 + .86 * randomSuite(suite + 11.));
      outputLevel *= .64 + .54 * randomSuite(room - 9.);
      float distant = smoothstep(240., 740., vViewPosition.z);
      float lights = mix(outputLevel, .13 + .18 * floorUse, distant);
      outgoingLight = mix(ambient, mix(day, night, uNight), glass) + light * lights;
      diffuseColor.a = 1.;`,
  });
}
