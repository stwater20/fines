// 晴空宮: a southern-Taiwanese temple with swallow-tail roofs, dragon columns, a 牌樓 gate and a slab-paved court.
import * as THREE from 'three';
import { box, hull, cyl, beam, vtext } from './kit.js';
import { slabs, streetShade } from './env.js';
import { canvasTex, toon } from './toon.js';

const RED = 0x813529, DEEP = 0x54261f, GOLD = 0xb28a51, JADE = 0x32594e, STONE = 0x9c9a90, GREY = 0x676863;
const CERAMIC = [0x46665a, 0xc0985c, 0x8c4843, 0x416374, 0xb7b1a3, 0x975037]; // 剪黏 mosaic colours

/** double-pitched tile roof along x with rising eaves and a ridge that sweeps up into swallow tails */
export function swallowRoof(B, cx, y, cz, w, d, h, { tail = 1.8, lift = 0.7, tile = [0x9f5742, 0x814433] } = {}) {
  const k0 = Math.min(1, 0.35 + w / 32), g = B.solid, N = Math.max(8, Math.round(w / 0.34) | 1), ROWS = 3;
  const up = (t) => Math.abs(t) ** 3, prof = (s) => 0.62 * s + 0.38 * s * s;
  const P = (t, s, e) => [cx + t * w / 2, y + lift * up(t) * (1 - s) + (h + lift * 0.9 * up(t)) * prof(s), cz + e * d / 2 * (1 - s)];
  for (let k = 0; k < N; k++) {
    const t0 = -1 + 2 * k / N, t1 = -1 + 2 * (k + 1) / N, col = tile[k % 2];
    for (const e of [-1, 1]) {
      const [a, b] = e > 0 ? [t0, t1] : [t1, t0];
      for (let r = 0; r < ROWS; r++) g.quad(P(a, r / ROWS, e), P(b, r / ROWS, e), P(b, (r + 1) / ROWS, e), P(a, (r + 1) / ROWS, e), undefined, col);
      const p = P(a, 0, e), q = P(b, 0, e), dy = k % 2 ? 0.2 : 0.34; // drip tiles along the eave
      g.quad([p[0], p[1] - dy, p[2]], [q[0], q[1] - dy, q[2]], q, p, undefined, k % 2 ? JADE : GOLD);
    }
    const a = P(t0, 0, 1), b = P(t1, 0, 1), c = P(t1, 0, -1), f = P(t0, 0, -1);
    g.quad([f[0], f[1] - 0.12, f[2]], [c[0], c[1] - 0.12, c[2]], [b[0], b[1] - 0.12, b[2]], [a[0], a[1] - 0.12, a[2]], undefined, DEEP);
  }
  for (const s of [-1, 1]) { // gable walls and the ridges running down the slopes
    const E = P(s, 0, 1), F = P(s, 0, -1), T = P(s, 1, 1), x = cx + s * (w / 2 - 0.25), at = (p) => [x, p[1] - 0.1, p[2]];
    if (s > 0) g.tri(at(E), at(F), at(T), RED); else g.tri(at(F), at(E), at(T), RED);
    for (const u of [0.985, 0.66]) for (const e of [-1, 1]) for (let r = 0; r < 4; r++) {
      const p = P(s * u, r / 4, e), q = P(s * u, (r + 1) / 4, e);
      beam(g, [p[0], p[1] + 0.14, p[2]], [q[0], q[1] + 0.14, q[2]], 0.3 * k0, JADE);
      if (r === 0) beam(g, [p[0], p[1] + 0.1, p[2]], [p[0] + s * 0.12, p[1] + 0.75 * k0, p[2] + e * 0.5 * k0], 0.2 * k0, GOLD);
    }
  }
  // ridge: ceramic mosaic between two jade rails, ends curling up
  const M = 30, top = (t) => { const o = Math.max(0, Math.abs(t) - 0.72) / 0.34; return y + h + lift * 0.9 * up(Math.min(1, Math.abs(t)) * Math.sign(t)) + tail * o * o; };
  const size = (t) => 0.72 - 0.5 * Math.max(0, (Math.abs(t) - 0.8) / 0.26);
  for (let k = 0; k < M; k++) {
    const t0 = 1.06 * (-1 + 2 * k / M), t1 = 1.06 * (-1 + 2 * (k + 1) / M), x0 = cx + t0 * w / 2, x1 = cx + t1 * w / 2, y0 = top(t0) - 0.1, y1 = top(t1) - 0.1, a = size(t0), b = size(t1), z = 0.2;
    const band = (lo, hi, dz, col) => {
      g.quad([x0, y0 + a * lo, cz + dz], [x1, y1 + b * lo, cz + dz], [x1, y1 + b * hi, cz + dz], [x0, y0 + a * hi, cz + dz], undefined, col);
      g.quad([x1, y1 + b * lo, cz - dz], [x0, y0 + a * lo, cz - dz], [x0, y0 + a * hi, cz - dz], [x1, y1 + b * hi, cz - dz], undefined, col);
      g.quad([x0, y0 + a * hi, cz + dz], [x1, y1 + b * hi, cz + dz], [x1, y1 + b * hi, cz - dz], [x0, y0 + a * hi, cz - dz], undefined, col);
    };
    band(0, 0.24, z + 0.07, JADE); band(0.24, 0.78, z, CERAMIC[k * 5 % CERAMIC.length]); band(0.78, 1, z + 0.07, JADE);
    const lo = -0.08, up2 = 0.1, o = 0.36, O = B.outline; // inverted hull: faces point outwards, only the far ones are drawn
    O.quad([x0, y0 + lo, cz + o], [x1, y1 + lo, cz + o], [x1, y1 + b + up2, cz + o], [x0, y0 + a + up2, cz + o], undefined, 0);
    O.quad([x1, y1 + lo, cz - o], [x0, y0 + lo, cz - o], [x0, y0 + a + up2, cz - o], [x1, y1 + b + up2, cz - o], undefined, 0);
    O.quad([x0, y0 + a + up2, cz + o], [x1, y1 + b + up2, cz + o], [x1, y1 + b + up2, cz - o], [x0, y0 + a + up2, cz - o], undefined, 0);
  }
  return (t) => top(t) + size(t) - 0.1; // height of the ridge line
}

/** dragon crawling along a path of [x, y, z] points */
function dragon(g, path, r) {
  for (let k = 0; k + 1 < path.length; k++) {
    const t = k / (path.length - 1), th = r * (1 - 0.7 * t);
    beam(g, path[k], path[k + 1], th, k % 2 ? JADE : 0x4b7763);
    const [x, y, z] = path[k]; box(g, x, y + th * 0.7, z, th * 0.4, th * 0.5, th * 0.4, GOLD);
  }
  const [x, y, z] = path[0]; box(g, x, y + r * 0.2, z, r * 1.5, r * 1.3, r * 1.3, GOLD); box(g, x, y + r * 1.1, z, r * 0.4, r * 0.8, r, 0xe8597a);
}

export function buildTemple({ scene, B, world, colliders, a, b, G, signTex }) {
  const g = B.solid, cx = a + G / 2, hz = b + G / 2 + 9, front = hz - 6;
  const court = new THREE.Mesh(new THREE.PlaneGeometry(G - 24, G - 22), slabs(0x959084, cx, 2.6));
  court.rotation.x = -Math.PI / 2; court.position.set(cx, 0.22, b + G / 2); court.receiveShadow = true; scene.add(court);
  for (const dx of [-1, 1]) for (const z of [b + 20, b + G - 16]) world.trees.push([cx + dx * (G / 2 - 16), z, 1.05]);

  /* hall */
  const slab = (x, y, z, w, h, d, col, t = 0.08) => { box(g, x, y, z, w, h, d, col); if (t) hull(B.outline, x, y, z, w, h, d, t); };
  slab(cx, 0.55, hz, 29, 0.7, 17, STONE); slab(cx, 0.36, hz - 9.1, 11, 0.34, 1.4, STONE, 0); slab(cx, 0.72, hz - 8.8, 9, 0.34, 0.8, STONE, 0);
  slab(cx, 3.8, hz + 1.8, 23, 5.8, 9.6, RED, 0.1); box(g, cx, 1.6, hz + 1.8, 23.12, 1.4, 9.72, GREY);
  colliders.boxes.push({ x0: cx - 14.5, x1: cx + 14.5, z0: hz - 9, z1: hz + 8.5 });
  const door = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#7d211b'; c.fillRect(0, 0, w, h);
    const D = [[24, 292], [344, 336], [708, 292]];
    for (const [x, dw] of D) {
      c.fillStyle = '#e9b949'; c.fillRect(x - 10, 34, dw + 20, h); c.fillStyle = '#a82a22'; c.fillRect(x, 44, dw, h);
      for (const s of [0, 1]) { // door gods, reduced to bold shapes
        const mx = x + dw * (0.25 + 0.5 * s), k = s ? 1 : -1;
        c.fillStyle = s ? '#1f6f8f' : '#2f8f6a'; c.beginPath(); c.moveTo(mx - 52, 500); c.lineTo(mx - 34, 220); c.lineTo(mx + 34, 220); c.lineTo(mx + 52, 500); c.fill();
        c.fillStyle = '#f0b83c'; c.fillRect(mx - 40, 316, 80, 20); c.fillRect(mx - 46, 420, 92, 12); c.beginPath(); c.arc(mx, 268, 20, 0, 7); c.fill();
        c.fillStyle = s ? '#f4c9a4' : '#d9705a'; c.beginPath(); c.arc(mx, 180, 34, 0, 7); c.fill();
        c.fillStyle = '#1c1a22'; c.beginPath(); c.moveTo(mx - 24, 194); c.lineTo(mx, 254); c.lineTo(mx + 24, 194); c.fill();
        c.fillStyle = '#f0b83c'; c.beginPath(); c.moveTo(mx - 42, 162); c.lineTo(mx - 28, 112); c.lineTo(mx, 138); c.lineTo(mx + 28, 112); c.lineTo(mx + 42, 162); c.fill();
        c.strokeStyle = '#f4efe0'; c.lineWidth = 8; c.beginPath(); c.moveTo(mx + k * 56, 130); c.lineTo(mx + k * 56, 500); c.stroke();
      }
      c.strokeStyle = '#5d1712'; c.lineWidth = 6; c.beginPath(); c.moveTo(x + dw / 2, 44); c.lineTo(x + dw / 2, h); c.stroke();
    }
  });
  const face = (w, h, tex, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), streetShade(new THREE.MeshToonMaterial({ map: tex, gradientMap: toon(0xffffff).gradientMap }), 'temple')); m.position.set(x, y, z); m.rotation.y = Math.PI; m.receiveShadow = true; scene.add(m); return m; };
  face(17, 4.2, door, cx, 3.0, hz - 3.05);
  const name = signTex('晴空宮', '#1f2a4a', '#ffd76a', false);
  slab(cx, 5.75, front - 0.2, 6.9, 1.7, 0.24, GOLD, 0.06); face(6.5, 1.42, name, cx, 5.75, front - 0.34);
  for (const [k, dx] of [-10.6, -6.4, -2.9, 2.9, 6.4, 10.6].entries()) {
    const x = cx + dx, z = front - 0.6, stone = k === 2 || k === 3;
    cyl(g, x, 0.9, z, 0.62, 0.72, 0.4, 10, GREY); cyl(g, x, 1.3, z, 0.4, 0.42, 4.9, 10, stone ? 0x9fb0a4 : RED);
    if (stone) for (let q = 0; q < 16; q++) { const u = q * 0.62, v = u + 0.62, yy = 1.7 + q * 0.27; beam(g, [x + Math.sin(u) * 0.46, yy, z + Math.cos(u) * 0.46], [x + Math.sin(v) * 0.46, yy + 0.27, z + Math.cos(v) * 0.46], 0.24, q % 2 ? GOLD : JADE); }
    else for (const yy of [1.7, 5.5]) cyl(g, x, yy, z, 0.45, 0.45, 0.2, 10, GOLD);
  }
  box(g, cx, 6.25, front - 0.6, 23.5, 0.5, 0.5, 0x304b50);
  for (let k = 0; k < 24; k++) box(g, cx - 11.3 + k * 0.983, 6.25, front - 0.88, 0.42, 0.3, 0.08, CERAMIC[k % 6]);
  const low = swallowRoof(B, cx, 6.9, hz - 0.4, 30, 19, 3.3, { lift: 1.0, tail: 1.4 });
  slab(cx, 10.4, hz - 0.4, 17, 2.4, 5.4, RED, 0.08); box(g, cx, 11.2, hz - 0.4, 17.2, 0.36, 5.6, GOLD);
  for (let k = 0; k < 9; k++) box(g, cx - 7.2 + k * 1.8, 10.4, hz - 3.14, 1.1, 0.8, 0.08, k % 2 ? 0x304b50 : JADE);
  const high = swallowRoof(B, cx, 11.6, hz - 0.4, 21, 9.5, 2.5, { lift: 0.9, tail: 2.2 });
  for (const s of [-1, 1]) {
    dragon(g, Array.from({ length: 13 }, (_, k) => { const x = s * (1.9 + k * 0.42), t = x / 10.5; return [cx + x, high(t) + 0.42 + Math.sin(k * 0.95) * 0.3 * (1 - k / 16), hz - 0.4]; }), 0.46);
    dragon(g, Array.from({ length: 9 }, (_, k) => [cx + s * (10.4 + k * 0.4), low(0.7) + 0.4 + Math.sin(k) * 0.2, hz - 0.4]), 0.36);
    // stone lions
    const x = cx + s * 6.6, z = hz - 10.6;
    slab(x, 0.6, z, 1.5, 0.8, 2.1, GREY, 0.05); cyl(g, x, 1, z + 0.35, 0.42, 0.62, 1.1, 8, STONE); cyl(g, x, 1, z - 0.45, 0.24, 0.3, 0.9, 8, STONE);
    cyl(g, x, 1.9, z - 0.25, 0.42, 0.62, 0.3, 9, 0xc4bcac); cyl(g, x, 2.2, z - 0.25, 0.3, 0.6, 0.5, 9, 0xc4bcac); box(g, x, 2.15, z - 0.72, 0.52, 0.42, 0.4, STONE);
    for (const e of [-1, 1]) box(g, x + e * 0.15, 2.3, z - 0.94, 0.1, 0.1, 0.04, 0x2a2f3e);
    colliders.circles.push({ x, z, r: 1.1 });
    B.lantern(cx + s * 4.6, 5.2, front - 1.3, 1.9, 0xffa090, 0.4);
  }
  cyl(B.glow, cx, high(0) + 0.35, hz - 0.4, 0.3, 0.42, 0.7, 10, [2.6, 1.7, 0.4]);
  for (let k = -5; k <= 5; k++) if (Math.abs(k) !== 2) B.lantern(cx + k * 2.1, 5.95, front - 1.5, 0.75, 0xffb0a0, 0.5);

  /* 牌樓 gate */
  const gz = b + 12;
  for (const s of [-1, 1]) {
    for (const [dx, h] of [[7, 8.2], [11.6, 6.2]]) {
      const x = cx + s * dx;
      // Layered granite plinth, lacquered timber and corbel brackets.
      box(g, x, .36, gz, 1.54, .32, 1.72, GREY);
      box(g, x, .57, gz, 1.42, .11, 1.54, STONE);
      cyl(g, x, .61, gz, .57, .68, .52, 12, STONE);
      cyl(g, x, 1.13, gz, .52, .59, .16, 12, GREY);
      cyl(g, x, 1.29, gz, .43, .46, h - 1.09, 16, RED);
      for (const y of [1.3, 1.46, h - 1.38, h - 1.24]) cyl(g, x, y, gz, .47, .47, .07, 16, GOLD);
      for (let k = 0; k < 3; k++) {
        const span = 1.04 + k * .33;
        box(g, x, h - .46 + k * .27, gz, span, .23, span * .88, k === 1 ? JADE : DEEP);
        box(g, x, h - .35 + k * .27, gz, span + .05, .045, span * .9, GOLD);
      }
      const tablet = B.region('pillar' + s, 64, 448, (ctx, w, height) => {
        ctx.fillStyle = '#392321'; ctx.fillRect(0, 0, w, height);
        ctx.strokeStyle = '#a5844e'; ctx.lineWidth = 2; ctx.strokeRect(3, 3, w - 6, height - 6);
        vtext(ctx, s < 0 ? '晴光普照千家福' : '空谷長迎萬里春', w / 2, 15, height - 15, 47, '#d7b579', 600);
      });
      if (dx === 7) B.signBox(x, 3.82, gz - .46, .46, 3.47, .1, Math.PI, tablet, 'front', B.edgeWood);
      colliders.circles.push({ x, z: gz, r: 0.95 });
    }
    slab(cx + s * 9.3, 5.5, gz, 4.2, 0.9, 0.6, 0x304b50, 0.05);
    swallowRoof(B, cx + s * 9.5, 6.6, gz, 6.6, 3, 0.95, { tail: 0.9, lift: 0.4 });
  }
  slab(cx, 6.2, gz, 14, 0.7, 0.7, 0x304b50, 0.06); slab(cx, 8.1, gz, 14.4, 0.6, 0.8, JADE, 0.06); box(g, cx, 7.15, gz, 13.2, 1.3, 0.3, DEEP);
  for (let k = 0; k < 13; k++) for (const e of [-1, 1]) box(g, cx - 6 + k, 6.2, gz + e * 0.37, 0.5, 0.34, 0.06, CERAMIC[k % 6]);
  swallowRoof(B, cx, 8.7, gz, 17.5, 4, 1.5, { tail: 1.7, lift: 0.6 });
  for (const e of [-1, 1]) { const m = face(6.2, 1.35, name, cx, 7.15, gz + e * 0.2); if (e > 0) m.rotation.y = 0; }

  /* incense burner, joss-paper furnace, lantern rows over the court */
  const bz = hz - 13.5;
  for (const u of [0, 2.1, 4.2]) cyl(g, cx + Math.sin(u) * 0.8, 0.2, bz + Math.cos(u) * 0.8, 0.2, 0.14, 0.6, 6, 0x6d5426);
  cyl(g, cx, 0.75, bz, 1.35, 0.85, 0.9, 14, 0x8a6a30, { caps: false }); cyl(g, cx, 1.65, bz, 1.5, 1.5, 0.16, 14, GOLD); cyl(B.glow, cx, 1.8, bz, 1.2, 1.2, 0.05, 14, [1.7, 0.7, 0.2]);
  for (let k = 0; k < 9; k++) { const u = k * 2.4, r = 0.2 + k * 0.09; beam(g, [cx + Math.sin(u) * r, 1.8, bz + Math.cos(u) * r], [cx + Math.sin(u) * r * 1.2, 2.6, bz + Math.cos(u) * r * 1.2], 0.05, 0xd9705a); }
  colliders.circles.push({ x: cx, z: bz, r: 1.6 });
  B.steam(cx - 0.4, bz - 0.4, cx + 0.4, bz + 0.4, 2.5, 6, 0.9, 4, 0.55);
  const fx = cx - 19, fz = hz - 4;
  for (const [k, r] of [2.1, 1.7, 1.25].entries()) {
    const y = 0.2 + k * 2.3; cyl(g, fx, y, fz, r, r, 1.9, 6, k ? 0xe8d9b8 : RED); cyl(g, fx, y + 1.9, fz, r * 0.75, r + 0.6, 0.6, 6, k % 2 ? JADE : 0xe0762a);
    cyl(g, fx, y + 1.78, fz, r + 0.62, r + 0.62, 0.14, 6, GOLD);
  }
  cyl(g, fx, 7.0, fz, 0, 0.5, 1.5, 6, GOLD); box(B.glow, fx, 1.1, fz - 1.75, 0.9, 1.0, 0.3, [2.4, 1.0, 0.25]);
  colliders.circles.push({ x: fx, z: fz, r: 2.4 });
  for (const s of [-1, 1]) {
    const L = bz + 2.6 - gz, at = (u) => [cx + s * 7, 6.7 - Math.sin(u * Math.PI) * 0.9, gz + u * L];
    for (let k = 0; k < 12; k++) { beam(g, at(k / 12), at((k + 1) / 12), 0.05, 0x4a4038); if (k) { const q = at(k / 12); B.lantern(q[0], q[1] - 0.25, q[2], 0.62, k % 2 ? 0xffb6a0 : 0xffffff, 0.7); } }
    const z = bz + 2.6; slab(cx + s * 7, 3.5, z, 0.24, 6.6, 0.24, DEEP, 0); colliders.circles.push({ x: cx + s * 7, z, r: 0.4 });
  }
  world.temple = { x: cx, z: hz };
}
