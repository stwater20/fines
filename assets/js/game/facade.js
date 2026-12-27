// Shared material for the apartment blocks in 晴空市 and the four kinds of building in 信義區.
// A single quad covers a whole wall. The daytime map's alpha stores glass reflectance.
// Interior lights and furniture share the same window coordinates on a separate night map.
import * as THREE from 'three';
import { rng } from './kit.js';
import { surface } from './env.js';

export const BAYS = 8;
const WARM = ['#ffb473', '#ffcf94', '#ffe9c8', '#ffc588', '#a5d4ff'];
const OFFICE = ['#9ccfff', '#e1f2ff', '#a6e6ec', '#ffdbac', '#fee5ca'];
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
  const blind = R() < .4 ? Math.floor(h * R.range(.15, .72)) : 0;
  const desk = R() < .6;
  shade(day, x, y, w, h, glass ? '#b6cadd' : '#819baf', glass ? '#7691a6' : '#364d64');
  if (col) {
    lit.save();
    lit.globalAlpha = R.range(.4, 1);
    shade(lit, x, y, w, h, col, '#5b4850');
    rect(lit, '#fff7e5', x + w * .16, y + 2, w * .68, 3);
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
    rect(day, '#d2d6cc99', x, y, w, blind);
    rect(lit, '#2e20276b', x, y, w, blind);
    for (let j = 2; j < blind; j += 4) {
      rect(day, '#25375655', x, y + j, w, 1);
      rect(lit, '#180e1577', x, y + j, w, 1);
    }
  }
  day.save();
  day.globalCompositeOperation = 'destination-out';
  day.globalAlpha = (glass ? .81 : .57) * R.range(.81, 1);
  day.fillRect(x, y, w, h);
  day.restore();
}

function apartment(g, e, R, i) {
  rect(g, '#faf9f6', 0, 0, 128, 128);
  for (let j = 0; j < 128; j += 8) {
    rect(g, '#50546619', j, 0, 1, 128);
    rect(g, '#50546619', 0, j, 128, 1);
  }
  shade(g, 0, 0, 128, 10, '#2d20384a', '#35384700');
  rect(g, '#b5b2ac', 0, 124, 128, 4);
  const balcony = i % 4 === 2, col = R() < .56 ? R.pick(WARM) : null;
  const h = balcony ? 58 : 63;
  rect(g, '#b2bac1', 18, 18, 92, 77);
  rect(g, '#394858', 20, 20, 88, 73);
  for (const x of [23, 66]) pane(g, e, R, x, 24, 39, h, col, false, true);
  rect(g, '#f4f1df', 62, 22, 3, h + 4);
  shade(g, 14, 94, 100, 14, '#2c2e436b', '#4e443000');
  rect(g, '#d4d6d2', 14, 90, 100, 6);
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
  const y = glass ? 5 : 28, h = glass ? 96 : 73;
  shade(g, 0, 0, 128, 128, glass ? '#5f7b98' : '#fffefd', glass ? '#344d65' : '#eeeae5');
  rect(g, '#405063', 0, y - 4, 128, h + 8);
  rect(g, '#ffffff70', 0, y - 6, 128, 2);
  for (const x of [4, 68]) {
    const col = R() < floor.activity ? (R() < .8 ? floor.color : R.pick(OFFICE)) : null;
    pane(g, e, R, x, y, 59, h, col, glass);
    rect(g, '#d8f5ff99', x - 4, y, 2, h);
    rect(g, '#162b4577', x - 2, y, 2, h);
  }
  shade(g, 0, y + h + 4, 128, 18, '#1118276e', '#26324600');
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
    for (const x of [5, 68]) pane(g, e, R, x, 16, 57, 98, R() < .7 ? R.pick(WARM) : null, false);
    rect(g, '#b69b71', 0, 116, 128, 5);
    rect(e, '#cd9954', 0, 116, 128, 3);
  }
  rect(g, '#363e4d66', 0, 125, 128, 3);
}

function maps(kind) {
  const R = rng(716 + kind), day = canvas(512, 512), lit = canvas(512, 512);
  rect(lit, '#000', 0, 0, 512, 512);
  for (let row = 0; row < BAYS; row++) {
    const floor = { activity: R.range(.14, .75), color: R.pick(OFFICE) };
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
    uniforms: { uSkyline: { value: skyline() } },
    vpars: 'varying vec3 vFacadeNormal;',
    vertex: 'vFacadeNormal = mat3(modelMatrix) * normal;',
    pars: 'varying vec3 vFacadeNormal; uniform sampler2D uSkyline;',
    diffuse: `
      float shade = smoothstep(.0, 15., vW.y);
      diffuseColor.rgb *= mix(.56, .97, shade) * (1. - .15 * uWet);`,
    light: `
      vec3 eye = normalize(vW - cameraPosition);
      vec3 N = normalize(vFacadeNormal);
      vec3 R = reflect(eye, N);
      float grazing = 1. - clamp(-dot(eye, N), 0., 1.);
      vec2 uv = vec2(atan(R.z, R.x) / 6.283185 + .5, .22 + R.y * .88 + vW.y * .003);
      vec3 strip = texture2D(uSkyline, uv).rgb;
      vec3 sky = mix(uSheen * 1.28 + vec3(.31,.23,.17), uSheen * .73, smoothstep(.02,.75,R.y));
      vec3 opposite = mix(vec3(.068,.115,.17), vec3(.28,.36,.44), strip.g);
      vec3 day = mix(opposite, sky, strip.r) * mix(vec3(1.), vColor.rgb, .46);
      vec3 night = (.012 + strip.r * .058 + strip.g * .024) * vec3(.35,.58,1.) + vec3(.18,.14,.1) * strip.b;
      float glass = (1. - diffuseColor.a) * (.56 + .42 * grazing * grazing);
      vec3 light = totalEmissiveRadiance;
      vec3 ambient = outgoingLight - light;
      ambient *= 1. - .44 * uNight;
      ambient += diffuseColor.rgb * vec3(.54,.25,.105) * uNight * exp(-max(vW.y, 0.) / 4.5);
      float occupancy = texture2D(uNoise, vec2((vW.x + vW.z) * .009, vW.y * .017)).g;
      outgoingLight = mix(ambient, mix(day, night, uNight), glass) + light * (.55 + .98 * occupancy);
      diffuseColor.a = 1.;`,
  });
}
