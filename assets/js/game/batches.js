// Scenery batches: every static prop of the city is merged into a handful of meshes (one draw call per
// material), plus instanced lanterns / parked scooters and a points-based steam system.
import * as THREE from 'three';
import { Geo, TiledGeo, instancedTiles, Atlas, box, cyl, rr, text, vtext, fit, SIGN_FONT } from './kit.js';
import { toon, OUTLINE } from './toon.js';
import { streetShade } from './env.js';
import { parkedScooter } from './models.js';

// Old-street plaques, wooden boards and the tower plaque use the same loaded 黑體 (Noto Sans TC 900) as the road signs:
// a serif stack fell back to synthetic-bold PMingLiU on Windows and to a random serif on Android.
const BOARD = SIGN_FONT;

/* ------------------------------------------------------------------ textures */
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** one window bay of an apartment facade (tiles horizontally per bay, vertically per floor) */
function windowTexture() {
  const t = canvas(64, 64, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#ece6dc'; g.fillRect(0, 58, 64, 6);           // floor slab line
    g.fillStyle = '#f4efe6'; g.fillRect(10, 10, 44, 40);          // frame
    const gr = g.createLinearGradient(0, 12, 0, 48);
    gr.addColorStop(0, '#b9cbd6'); gr.addColorStop(1, '#8ea5b6');
    g.fillStyle = gr; g.fillRect(12, 12, 40, 36);                 // glass
    g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(14, 14, 14, 12);
    g.fillStyle = '#e9e3d8'; g.fillRect(31, 12, 2, 36);           // mullion
    g.fillStyle = '#d8cfc1'; g.fillRect(9, 49, 46, 4);            // sill
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** 4×4 bays of night windows; sampled at 1/4 scale so every bay picks a lit / dark cell */
function nightTexture(R) {
  const t = canvas(256, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (R() < 0.42) continue;
      g.fillStyle = ['#ffcf8a', '#ffe2b0', '#ffd79a', '#ffc27a', '#cfe4ff'][Math.floor(R() * 5)];
      g.fillRect(i * 64 + 12, j * 64 + 12, 40, 36);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.25, 0.25);
  return t;
}
function softDot() {
  return canvas(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}

/* ------------------------------------------------------------------ painters: shop signboards */
const SHOPS = [
  ['晨光早餐', '#ffb43b', '#4a2600'], ['康健藥局', '#2f9e5a', '#ffffff'], ['阿明機車行', '#1f5fae', '#ffffff'], ['晴茶手搖飲', '#7a4b2a', '#ffe9c7'],
  ['老王鹽酥雞', '#ffd23a', '#8a1d12'], ['半夜四點牛肉麵', '#c8343b', '#fff3d6'], ['發財彩券行', '#d9432b', '#ffe066'], ['明亮眼鏡', '#18a0b5', '#ffffff'],
  ['仁心診所', '#ffffff', '#c8343b'], ['晴空補習班', '#6a4bd8', '#ffffff'], ['好味便當', '#f05a3c', '#ffffff'], ['金福銀樓', '#8a1d12', '#ffd36b'],
  ['豆花伯', '#f4e3c3', '#7a3a12'], ['晴光電器', '#2d5aa8', '#ffffff'], ['興隆五金', '#3d6b4a', '#ffffff'], ['小雅美髮', '#f4a6c0', '#5a1636'],
  ['阿嬤滷味', '#5a2d1a', '#ffcf6a'], ['廣東燒臘', '#b5361f', '#fff0c8'], ['新鮮水果', '#6e9a45', '#ffffff'], ['自助餐', '#ff8a3d', '#ffffff'],
  ['中醫診所', '#2e4a6b', '#ffe9b8'], ['牙醫診所', '#3e8ed0', '#ffffff'], ['小吃部', '#e8962e', '#3a1c08'], ['麻辣臭豆腐', '#a8221e', '#ffe6a0'],
];
function paintH(g, w, h, name, bg, fg) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.globalAlpha = 0.85; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1;
  const r = h * 0.27, cx = h * 0.46;
  g.fillStyle = fg; g.beginPath(); g.arc(cx, h / 2, r, 0, Math.PI * 2); g.fill();
  text(g, [...name][0], cx, h / 2 + 2, r * 1.5, r * 1.3, bg);
  text(g, name, (w + cx * 2) / 2, h / 2 + 2, w - cx * 2 - 24, h * 0.6, fg);
}
function paintV(g, w, h, name, bg, fg) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.globalAlpha = 0.8; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1;
  vtext(g, name, w / 2, 14, h - 14, 64, fg);
}
function wood(g, w, h, dark = false) {
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, dark ? '#3e2716' : '#8a5a35'); gr.addColorStop(0.5, dark ? '#5e3b22' : '#a8723f'); gr.addColorStop(1, dark ? '#3e2716' : '#7d4f2c');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = dark ? 'rgba(0,0,0,.25)' : 'rgba(60,30,10,.22)'; g.lineWidth = 1.5;
  for (let y = 6; y < h; y += 9) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 3, w * 0.7, y - 3, w, y + 1); g.stroke(); }
}

/** running-bond brickwork */
function bricks(g, w, h, face, mortar) {
  g.fillStyle = face; g.fillRect(0, 0, w, h);
  g.fillStyle = mortar;
  for (let y = 0, r = 0; y < h; y += 8, r++) {
    g.fillRect(0, y, w, 1.5);
    for (let x = (r % 2) * 9; x < w; x += 18) g.fillRect(x, y, 1.5, 8);
  }
  g.fillStyle = 'rgba(255,255,255,.06)'; for (let k = 0; k < 40; k++) g.fillRect((k * 37) % w, (k * 23) % h, 16, 6);
}
function archPath(g, x0, x1, y0, y1) {
  const r = (x1 - x0) / 2;
  g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0 + r); g.arc(x0 + r, y0 + r, r, Math.PI, 0); g.lineTo(x1, y1); g.closePath();
}
function archWindow(g, w, h) {
  g.fillStyle = '#f6eedd'; archPath(g, 32, 96, 14, 116); g.fill();         // white trim
  g.fillStyle = '#2f6b6a'; archPath(g, 38, 90, 20, 110); g.fill();         // teal shutters
  g.fillStyle = '#7fa6b8'; archPath(g, 46, 82, 28, 102); g.fill();         // glass
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(50, 46, 10, 20);
  g.fillStyle = '#f6eedd'; g.fillRect(62.5, 28, 3, 74); g.fillRect(46, 60, 36, 3);
  g.fillRect(28, 112, 72, 7); g.fillRect(58, 8, 12, 12);                    // sill, keystone
}
function archGlass(g, w, h, col) { g.fillStyle = col; archPath(g, 46, 82, 28, 102); g.fill(); g.fillStyle = '#000'; g.fillRect(62.5, 28, 3, 74); g.fillRect(46, 60, 36, 3); }

/* ------------------------------------------------------------------ painters: details (+ glow twin) */
const DETAILS = {
  grille: [128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7); g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h);
    for (let x = 16; x < w - 8; x += 12) g.fillRect(x, 0, 3, h);
    g.fillRect(0, 44, w, 4); g.fillRect(0, 86, w, 4);
    g.lineWidth = 3; g.strokeStyle = '#ffffff';
    for (let x = 22; x < w - 16; x += 28) { g.beginPath(); g.arc(x + 6, 24, 9, 0, Math.PI * 2); g.stroke(); }
  }],
  shutter: [128, 128, (g, w, h) => {
    g.fillStyle = '#f2f2f0'; g.fillRect(0, 0, w, h);
    for (let y = 4; y < h; y += 7) { g.fillStyle = '#c9cbcc'; g.fillRect(0, y, w, 2); g.fillStyle = '#ffffff'; g.fillRect(0, y + 2, w, 1); }
    g.fillStyle = '#9da2a6'; g.fillRect(0, 0, w, 8); g.fillRect(56, h - 14, 16, 5);
    g.fillStyle = 'rgba(40,40,40,.25)'; g.font = `900 16px ${SIGN_FONT}`; g.textAlign = 'center'; g.fillText('請勿停車', w / 2, h / 2);
  }],
  shopGoods: [128, 128, (g, w, h) => {
    g.fillStyle = '#f7efe0'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) {
      g.fillStyle = '#c9b79c'; g.fillRect(6, 22 + r * 26, w - 12, 3);
      for (let k = 0; k < 9; k++) { g.fillStyle = ['#e8573c', '#3e8ed0', '#f2b33d', '#6e9a45', '#d96aa0', '#ffffff'][(k * 7 + r * 3) % 6]; g.fillRect(8 + k * 13, 8 + r * 26, 10, 14); }
    }
    g.fillStyle = '#8a5a35'; g.fillRect(0, h - 10, w, 10);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a4a32'; g.fillRect(4, 4, w - 8, h - 16); }],
  shopFood: [128, 128, (g, w, h) => {
    g.fillStyle = '#fff3dc'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8343b'; g.fillRect(0, 0, w, 22);
    g.fillStyle = '#fff'; g.font = `900 15px ${SIGN_FONT}`; g.textAlign = 'center'; g.fillText('牛肉麵 · 滷肉飯 · 燙青菜', w / 2, 16);
    g.fillStyle = '#d9cbb0'; g.fillRect(8, 74, w - 16, 26);
    g.fillStyle = '#b5b5b5'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(28 + k * 34, 72, 11, Math.PI, 0); g.fill(); }
    g.fillStyle = '#8a5a35'; g.fillRect(0, h - 26, w, 26);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a4220'; g.fillRect(4, 24, w - 8, h - 52); }],
  shopGlass: [128, 128, (g, w, h) => {
    g.fillStyle = '#dfe9ee'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#9fb7c4'; g.fillRect(6, 6, 56, h - 12); g.fillRect(66, 6, 56, h - 12);
    g.fillStyle = '#f4efe6'; g.fillRect(14, 18, 36, 46); g.fillStyle = '#f28c28'; g.fillRect(18, 24, 28, 10);
    g.fillStyle = '#3e8ed0'; g.fillRect(78, 30, 30, 40);
    g.fillStyle = '#5a6670'; g.fillRect(60, 60, 8, 3);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a4636'; g.fillRect(6, 6, 116, h - 12); }],
  motor: [128, 128, (g, w, h) => {
    g.fillStyle = '#4a4e55'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2c30'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(16 + k * 24, 24, 10, 0, Math.PI * 2); g.fill(); }
    for (let k = 0; k < 3; k++) {
      const x = 14 + k * 38; g.fillStyle = ['#e8573c', '#f4f4f4', '#3e8ed0'][k]; g.fillRect(x, 70, 28, 22);
      g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(x + 4, 98, 7, 0, Math.PI * 2); g.arc(x + 24, 98, 7, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#7a7f86'; g.fillRect(0, h - 12, w, 12);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#30302a'; g.fillRect(0, 0, w, h - 12); }],
  store: [128, 128, (g, w, h) => {
    g.fillStyle = '#eef6f8'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 10; k++) { g.fillStyle = ['#f28c28', '#3e8ed0', '#d9432b', '#6e9a45', '#ffd23a'][(k + r * 2) % 5]; g.fillRect(6 + k * 12, 20 + r * 24, 9, 13); }
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, 6);
    g.fillStyle = 'rgba(150,180,195,.55)'; g.fillRect(0, 0, 3, h); g.fillRect(62, 0, 4, h); g.fillRect(w - 3, 0, 3, h);
    g.fillStyle = '#c7d3d8'; g.fillRect(0, h - 8, w, 8);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8ecf2'; g.fillRect(0, 0, w, h - 8); }],
  corrugated: [128, 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { g.fillStyle = '#d6d6d6'; g.fillRect(x, 0, 3, h); g.fillStyle = '#ececec'; g.fillRect(x + 3, 0, 2, h); }
    g.fillStyle = 'rgba(120,60,20,.16)'; g.fillRect(0, h - 14, w, 14);
    g.fillStyle = '#e9e1cf'; g.fillRect(44, 40, 40, 32); g.fillStyle = '#9fb3c0'; g.fillRect(48, 44, 32, 24);
  }],
  // 晴空老街: red-brick bay with a tall arched window (white trim, teal shutters)
  brickWin: [128, 128, (g, w, h) => { bricks(g, w, h, '#b8553a', '#9a4129'); archWindow(g, w, h); },
    (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); archGlass(g, w, h, '#ffbf6a'); }],
  plasterWin: [128, 128, (g, w, h) => {
    g.fillStyle = '#efe2c8'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(160,120,80,.12)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1);
    archWindow(g, w, h);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); archGlass(g, w, h, '#ffbf6a'); }],
  // arcade (亭仔腳) band between two columns: brick with an arched opening, white archivolt
  arch: [256, 64, (g, w, h) => {
    bricks(g, w, h, '#b8553a', '#9a4129');
    g.fillStyle = '#f6eedd'; g.fillRect(0, 0, w, 7);
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.ellipse(w / 2, h + 2, w / 2 - 4, h - 14, 0, Math.PI, 0); g.fill(); g.restore();
    g.strokeStyle = '#f6eedd'; g.lineWidth = 6;
    g.beginPath(); g.ellipse(w / 2, h + 2, w / 2 - 4, h - 14, 0, Math.PI, 0); g.stroke();
    g.fillStyle = '#f6eedd'; g.fillRect(w / 2 - 7, 7, 14, 12);
  }],
  // wooden shop front: 門板 boards, an open middle with goods on display, red 春聯 strips
  oldDoor: [128, 128, (g, w, h) => {
    wood(g, w, h, true);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 8; x < w; x += 12) g.fillRect(x, 0, 2, h);
    g.fillStyle = '#f3e4c4'; g.fillRect(34, 18, 60, h - 26);
    for (let r = 0; r < 3; r++) {
      g.fillStyle = '#b08a5a'; g.fillRect(36, 44 + r * 26, 56, 3);
      for (let k = 0; k < 6; k++) { g.fillStyle = ['#c8202f', '#f2b33d', '#6e9a45', '#8a5a35', '#e8d2a8'][(k + r * 2) % 5]; g.fillRect(38 + k * 9, 30 + r * 26, 7, 13); }
    }
    for (const x of [12, 104]) { g.fillStyle = '#c8202f'; g.fillRect(x, 16, 12, 84); g.fillStyle = '#f2c23a'; for (let y = 24; y < 96; y += 14) g.fillRect(x + 4, y, 4, 6); }
    g.fillStyle = '#c8202f'; g.fillRect(30, 4, 68, 10);
  }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a5a30'; g.fillRect(34, 18, 60, h - 26); }],
  barrier: [128, 128, (g, w, h) => {
    g.fillStyle = '#c9d6c8'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = '#b3c3b1'; g.fillRect(x, 0, 4, h); g.fillStyle = '#dfe8de'; g.fillRect(x + 4, 0, 2, h); }
    g.fillStyle = '#9fb09e'; g.fillRect(0, 0, w, 10); g.fillRect(0, 62, w, 4);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 10, w, 8);
  }],
  stone: [128, 128, (g, w, h) => {
    g.fillStyle = '#d9cbb3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b9a88c'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? -16 : 0; x < w; x += 32) g.strokeRect(x + 1, y + 1, 30, 30);
  }],
};

/* ------------------------------------------------------------------ lantern & scooter models */
function lanternGeo() {
  const g = new Geo(), seg = 8, rings = 5;
  const body = (t) => 0.06 + 0.36 * Math.pow(Math.sin(Math.PI * t), 0.7);
  for (let r = 0; r < rings; r++) {
    const t0 = r / rings, t1 = (r + 1) / rings, y0 = -0.95 + t0 * 0.74, y1 = -0.95 + t1 * 0.74;
    const col = r % 2 ? [1.0, 0.36, 0.07] : [0.92, 0.25, 0.04]; // linear: lantern orange #FFA24A / deeper #F6893A ribs
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      const P = (a, rad, y) => [Math.sin(a) * rad, y, Math.cos(a) * rad];
      g.quad(P(a0, body(t0), y0), P(a1, body(t0), y0), P(a1, body(t1), y1), P(a0, body(t1), y1), undefined, col);
    }
  }
  const dark = [0.12, 0.07, 0.05];
  cyl(g, 0, -0.24, 0, 0.17, 0.17, 0.1, 6, dark, { caps: 'both' });
  cyl(g, 0, -1.03, 0, 0.17, 0.17, 0.1, 6, dark, { caps: 'both' });
  box(g, 0, -0.12, 0, 0.03, 0.24, 0.03, dark);
  box(g, 0, -1.18, 0, 0.06, 0.26, 0.06, [0.9, 0.12, 0.08]);
  return g.build();
}
/** parked scooter split in two: bodywork takes the instance colour, seat, wheels and lamps keep their own */
function scooterGeos() {
  const m = parkedScooter(), geo = m.build(), slot = m.s, idx = [...geo.index.array];
  const pick = (paint) => { const g = geo.clone(), i = []; for (let k = 0; k < idx.length; k += 3) if ((slot[idx[k]] === 1) === paint) i.push(idx[k], idx[k + 1], idx[k + 2]); g.setIndex(i); return g; };
  return { paint: pick(true), rest: pick(false), edge: m.outline(0.03) };
}

/* ------------------------------------------------------------------ batches */
export function makeBatches(R) {
  const gradientMap = toon(0xffffff).gradientMap;
  const B = {
    solid: new TiledGeo(),   // toon, vertex colours, casts shadows; per quadrant so the shadow pass culls it
    solidNS: new Geo(),      // toon, vertex colours, no shadows (tower, distant mountains)
    facade: new Geo(),       // toon + repeating window texture + night emissive
    detail: new Geo(),       // toon + detail atlas (alpha-tested, double sided) + glow twin
    outline: new Geo(),      // inverted hulls
    sign: new Geo(),         // unlit signboard atlas, glows at night
    glow: new Geo(),         // unlit vertex colours (lamps, neon, lantern cores)
    paper: new Geo(),        // toon + warm emissive that lights up at night (unused since the signal tower)
    lanterns: [], scooters: [], emitters: [],
  };

  /* shop signboard atlas */
  const shop = new Atlas(2048, 3072, { pad: 4 });
  const cache = new Map();
  const region = (key, w, h, draw) => { if (!cache.has(key)) cache.set(key, shop.add(w, h, draw)); return cache.get(key); };
  B.edge = shop.swatch('#59616b');
  B.edgeWood = shop.swatch('#4a2e1a');
  B.shops = SHOPS;
  B.hSign = (name, bg, fg) => region('h:' + name, 384, 96, (g, w, h) => paintH(g, w, h, name, bg, fg));
  B.vSign = (name, bg, fg) => region('v:' + name, 96, 240, (g, w, h) => paintV(g, w, h, name, bg, fg));
  B.region = region;
  B.plaque = (name) => region('plaque:' + name, 384, 96, (g, w, h) => {
    g.fillStyle = '#f6ecd6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a1d12'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.lineWidth = 2; g.strokeRect(16, 16, w - 32, h - 32);
    text(g, name, w / 2, h / 2 + 3, w - 60, 58, '#8a1d12', { family: BOARD });
  });
  B.woodSign = (name, vertical = true) => region('wood:' + name, vertical ? 96 : 512, vertical ? 384 : 128, (g, w, h) => {
    wood(g, w, h, true);
    g.strokeStyle = '#c9a25a'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
    if (vertical) {
      const chars = [...name], px = Math.min(64, (h - 40) / chars.length);
      g.fillStyle = '#ffe2a8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${px * 0.9}px ${BOARD}`;
      chars.forEach((c, k) => g.fillText(c, w / 2, (h - px * chars.length) / 2 + px * (k + 0.5)));
    } else text(g, name, w / 2, h / 2 + 3, w - 40, 76, '#ffe2a8', { family: BOARD });
  });

  for (const [n, bg, fg] of SHOPS) B.hSign(n, bg, fg);
  B.storeSign = region('store', 1024, 128, (g, w, h) => { // aspect 8 = the long convenience-store fascia
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f28c28'; g.fillRect(0, 0, w, 18); g.fillStyle = '#2f9e8f'; g.fillRect(0, 18, w, 9);
    g.fillStyle = '#2f9e8f'; g.fillRect(0, h - 18, w, 18); g.fillStyle = '#f28c28'; g.fillRect(0, h - 27, w, 9);
    const sx = 92;
    g.fillStyle = '#ffb547'; g.beginPath(); g.arc(sx, h / 2, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffb547'; g.lineWidth = 5;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(sx + Math.cos(a) * 36, h / 2 + Math.sin(a) * 36); g.lineTo(sx + Math.cos(a) * 44, h / 2 + Math.sin(a) * 44); g.stroke(); }
    text(g, '晴天超商', 400, h / 2 - 6, 420, 64, '#d9681a');
    text(g, 'QINGTIAN MART', 400, h / 2 + 30, 420, 19, '#2f6f66', { weight: 700 });
    g.fillStyle = 'rgba(47,158,143,.35)'; g.fillRect(640, 36, 3, h - 72);
    text(g, '全年無休', 770, h / 2 - 8, 200, 36, '#2f6f66');
    text(g, 'OPEN 24H', 770, h / 2 + 26, 200, 18, '#d9681a', { weight: 700 });
    g.fillStyle = '#2f9e8f'; g.beginPath(); g.arc(948, h / 2, 30, 0, Math.PI * 2); g.fill();
    text(g, '24', 948, h / 2 + 2, 46, 30, '#fff');
  });
  B.betelSign = region('betel', 640, 128, (g, w, h) => { // aspect 5 = the 5.2 m x 1 m board
    g.fillStyle = '#1d9e5a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffe066'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    text(g, '檳榔 · 香菸 · 飲料', w / 2, h / 2 + 3, w - 50, 66, '#ffffff');
  });
  for (const [n, bg, fg] of SHOPS) B.vSign(n, bg, fg);
  B.betelV = region('betelV', 128, 320, (g, w, h) => {
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ff9be0'; g.lineWidth = 7; g.strokeRect(8, 8, w - 16, h - 16);
    vtext(g, '檳榔', w / 2, 24, h - 24, 110, '#fff6a8');
  });
  B.towerSign = region('tower', 512, 112, (g, w, h) => {
    g.fillStyle = '#1e5bd8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.strokeRect(7, 7, w - 14, h - 14);
    for (const [k, col] of [[0, '#e8343a'], [1, '#ffc400'], [2, '#12a150']]) { g.fillStyle = col; g.beginPath(); g.arc(34 + k * 0, 26 + k * 30, 12, 0, Math.PI * 2); g.fill(); }
    text(g, '號誌塔', 190, h / 2 + 2, 230, 66, '#ffffff', { family: BOARD });
    text(g, 'SIGNAL TOWER', 400, h / 2 + 2, 190, 26, '#ffffff', { weight: 700 });
  });

  /* detail atlas + emissive twin (same packing order → same uv rects) */
  const det = new Atlas(1024, 1024, { pad: 4 }), detG = new Atlas(1024, 1024, { pad: 4 });
  B.d = {};
  for (const [k, [w, h, draw, glow]] of Object.entries(DETAILS)) {
    B.d[k] = det.add(w, h, draw).uv;
    detG.add(w, h, glow || ((g) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }));
  }

  /* api */
  /** sign box: textured front (local +z), metal edges / back. faces: 'front' | 'both' | 'sides' (px & nx) */
  B.signBox = (x, y, z, w, h, d, ry, reg, mode = 'front', edge = B.edge) => {
    const e = { uv: edge }, f = { uv: reg.uv || reg };
    const faces = mode === 'sides' ? { px: f, nx: f, pz: e, nz: e, py: e, ny: e }
      : mode === 'both' ? { pz: f, nz: f, px: e, nx: e, py: e, ny: e } : { pz: f, nz: e, px: e, nx: e, py: e, ny: e };
    box(B.sign, x, y, z, w, h, d, 0xffffff, ry, faces);
  };
  /**
   * Knockable prop: everything fn() draws into the batches (and the road-sign geo in B.extraGeos) is
   * recorded as vertex ranges, and one collider circle is registered for it. knock.js tips those
   * vertices over when the car hits the prop, and restores them later.
   */
  B.extraGeos = [];
  B.props = [];
  const allGeos = () => {
    const out = [];
    for (const g of [B.solid, B.solidNS, B.facade, B.detail, B.outline, B.sign, B.glow, B.paper, ...B.extraGeos]) {
      if (g.tiles) out.push(...g.tiles.values()); else out.push(g);
    }
    return out;
  };
  B.prop = (kind, x, z, r, fn) => {
    const snap = new Map(allGeos().map(g => [g, g.v]));
    fn();
    const parts = [];
    for (const g of allGeos()) { const v0 = snap.get(g) ?? 0; if (g.v > v0) parts.push({ geo: g, v0, v1: g.v }); }
    const prop = { kind, x, z, r, parts, inst: [] };
    prop.collider = { x, z, r, kind, prop };
    B.colliders.circles.push(prop.collider);
    B.props.push(prop);
    return prop;
  };
  B.lantern = (x, y, z, s = 1, col = 0xffffff, sway = 1) => B.lanterns.push({ x, y, z, s, col, sway, ph: R() * 6.28 });
  B.scooter = (x, z, ry, col) => { const it = { x, z, ry, col }; B.scooters.push(it); return it; };
  /** steam emitter: rect (x0,z0)-(x1,z1) at height y, n particles, rise speed, top height */
  B.steam = (x0, z0, x1, z1, y, n = 8, rise = 1.4, top = 7, size = 1) => B.emitters.push({ x0, z0, x1, z1, y, n, rise, top, size });

  /* finish: build meshes */
  B.finish = (scene) => {
    const mats = {};
    const add = (geo, mat, opts) => { const m = geo.mesh(mat, opts); if (m) scene.add(m); return m; };
    mats.solid = streetShade(new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap }), 'solid');
    add(B.solid, mats.solid, { shadow: true });
    add(B.solidNS, mats.solid, { shadow: false });
    mats.facade = streetShade(new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap, map: windowTexture(), emissive: 0xffffff, emissiveMap: nightTexture(R), emissiveIntensity: 0 }), 'facade');
    add(B.facade, mats.facade, { shadow: true });
    const dt = det.texture(), dg = detG.texture();
    mats.detail = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap, map: dt, emissive: 0xffffff, emissiveMap: dg, emissiveIntensity: 0.25, alphaTest: 0.5, side: THREE.DoubleSide });
    streetShade(mats.detail, 'detail');
    add(B.detail, mats.detail);
    add(B.outline, OUTLINE, { receive: false });
    mats.sign = new THREE.MeshBasicMaterial({ map: shop.texture() });
    add(B.sign, mats.sign, { receive: false });
    mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    add(B.glow, mats.glow, { receive: false });
    mats.paper = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap, emissive: 0xff8a2a, emissiveIntensity: 0.12 });
    add(B.paper, mats.paper, { receive: false });

    // swaying lanterns and parked scooters: instanced, one mesh per quadrant (culled per quadrant)
    const c = new THREE.Color();
    if (B.lanterns.length) {
      mats.lantern = new THREE.MeshBasicMaterial({ vertexColors: true });
      B.lanternTiles = instancedTiles(scene, lanternGeo(), mats.lantern, B.lanterns,
        (l, M) => M.makeTranslation(l.x, l.y, l.z).multiply(Ms.makeScale(l.s, l.s, l.s)), { color: (l) => c.set(l.col), receive: false, pad: 1.5 });
      // night halo: one additive soft sprite per lantern, drawn around (not over) the paper body. The
      // lanterns themselves stay under the bloom threshold: bloom adds ~2× a pixel's own value back onto
      // it, which turned the orange paper cream / yellow.
      const n = B.lanterns.length, pos = new Float32Array(n * 3), size = new Float32Array(n);
      B.lanterns.forEach((l, k) => { pos.set([l.x, l.y - 0.58 * l.s, l.z], k * 3); size[k] = 2.6 * l.s; });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
      mats.lanternGlow = new THREE.ShaderMaterial({
        uniforms: { map: { value: softDot() }, color: { value: new THREE.Color(1.0, 0.36, 0.06) }, k: { value: 0 }, scale: { value: 400 } },
        vertexShader: 'attribute float aSize; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * scale / max(0.5, -mv.z); }',
        fragmentShader: 'uniform sampler2D map; uniform vec3 color; uniform float k; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(color * (a * a * k), 1.0); }',
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      });
      const glow = new THREE.Points(geo, mats.lanternGlow);
      const sz = new THREE.Vector2();
      glow.onBeforeRender = (renderer) => { mats.lanternGlow.uniforms.scale.value = renderer.getDrawingBufferSize(sz).y / 2; };
      glow.renderOrder = 3; glow.visible = false;
      scene.add(glow);
      B.lanternGlow = glow;
    }
    if (B.scooters.length) {
      const Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
      const place = (s, M) => M.compose(P.set(s.x, 0.2, s.z), Q.setFromAxisAngle(Y, s.ry), S), { paint, rest, edge } = scooterGeos();
      for (const [geo, mat, opts] of [[paint, mats.solid, { color: (s) => c.set(s.col), shadow: true, far: 130 }], [rest, mats.solid, { far: 130 }], [edge, OUTLINE, { receive: false, far: 45 }]])
        for (const { mesh, items } of instancedTiles(scene, geo, mat, B.scooters, place, opts)) items.forEach((it, n) => { if (it.prop) it.prop.inst.push({ im: mesh, n }); });
    }
    // steam (points with per-particle alpha / size)
    const parts = [];
    for (const e of B.emitters) for (let k = 0; k < e.n; k++) parts.push({ e, age: R() * (e.top / e.rise), x: 0, z: 0, seed: R() * 100 });
    if (parts.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(parts.length * 3), 3));
      geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(new Float32Array(parts.length), 1));
      geo.setAttribute('aSize', new THREE.Float32BufferAttribute(new Float32Array(parts.length), 1));
      mats.steam = new THREE.PointsMaterial({ map: softDot(), size: 5.5, sizeAttenuation: true, transparent: true, depthWrite: false, color: 0xfff6ea, opacity: 0.5 });
      mats.steam.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlpha;\nattribute float aSize;\nvarying float vAlpha;')
          // fade puffs that come closer than ~7 m to the camera so drifting steam never smears the view
          .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;\nvAlpha = aAlpha * smoothstep(2.5, 7.0, -mvPosition.z);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;')
          .replace('#include <alphatest_fragment>', 'diffuseColor.a *= vAlpha;\n#include <alphatest_fragment>');
      };
      const pts = new THREE.Points(geo, mats.steam);
      pts.frustumCulled = false;
      pts.renderOrder = 2;
      scene.add(pts);
      B.steamPts = { pts, parts };
    }
    B.mats = mats;
    return mats;
  };

  const Mx = new THREE.Matrix4(), Mr = new THREE.Matrix4(), Ms = new THREE.Matrix4(), E = new THREE.Euler();
  B.update = (t, dt) => {
    if (B.lanternTiles) for (const { mesh: im, items } of B.lanternTiles) {
      items.forEach((l, k) => {
        const a = Math.sin(t * 1.3 + l.ph) * 0.09 * l.sway, b = Math.cos(t * 0.9 + l.ph * 1.7) * 0.06 * l.sway;
        Mx.makeTranslation(l.x, l.y, l.z); Mr.makeRotationFromEuler(E.set(a, 0, b)); Ms.makeScale(l.s, l.s, l.s);
        im.setMatrixAt(k, Mx.multiply(Mr).multiply(Ms));
      });
      im.instanceMatrix.needsUpdate = true;
    }
    const st = B.steamPts;
    if (st) {
      const pos = st.pts.geometry.attributes.position, al = st.pts.geometry.attributes.aAlpha, sz = st.pts.geometry.attributes.aSize;
      st.parts.forEach((p, k) => {
        const e = p.e;
        p.age += dt;
        const life = e.top / e.rise;
        if (p.age > life || p.x === 0) { p.age = p.age > life ? 0 : p.age; p.x = e.x0 + R() * (e.x1 - e.x0); p.z = e.z0 + R() * (e.z1 - e.z0); }
        const u = p.age / life, drift = Math.sin(t * 0.7 + p.seed) * 0.6 * u * e.top / 6;
        pos.setXYZ(k, p.x + drift + u * 1.2, e.y + p.age * e.rise, p.z + Math.cos(t * 0.5 + p.seed) * 0.4 * u);
        al.setX(k, Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.55);
        sz.setX(k, e.size * (0.45 + u * 0.9));
      });
      pos.needsUpdate = al.needsUpdate = sz.needsUpdate = true;
    }
  };

  B.setNight = (k) => {
    const m = B.mats;
    if (!m) return;
    m.facade.emissiveIntensity = k * 1.15;
    m.detail.emissiveIntensity = 0.22 + k * 1.25;
    m.sign.color.setScalar(0.96 + k * 0.22); // painted boards stay readable: below the bloom threshold
    m.glow.color.setScalar(0.9 + k * 0.9);
    m.paper.emissiveIntensity = 0.12 + k * 1.5;
    // Lantern paper stays below the bloom threshold (luminance < 1.35) so it reads orange, not cream:
    // night ≈ #FF9942 / #FF8236 ribs, vermilion-tinted ones ≈ #FF6B2B. The glow comes from the halo sprites.
    if (m.lantern) m.lantern.color.setRGB(1 + k * 2.6, 1 - k * 0.1, 1 - k * 0.2);
    if (m.lanternGlow) { m.lanternGlow.uniforms.k.value = k * 0.85; B.lanternGlow.visible = k > 0.03; }
    if (m.steam) { m.steam.color.setRGB(1, 0.96 - k * 0.12, 0.92 - k * 0.3); m.steam.opacity = 0.5 + k * 0.15; }
  };
  return B;
}
