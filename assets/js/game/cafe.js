// 晴空咖啡: the coffee shop beside the temple. Going in opens the author's 小額贊助 page.
import * as THREE from 'three';
import { box, hull, cyl, beam, frame } from './kit.js';
import { canvasTex, toon, FONT } from './toon.js';
import { streetShade } from './env.js';

const WOOD = 0x554136, DARK = 0x292829, CREAM = 0xbeb9ab, BRICK = 0x805244, AWN = [0x594841, 0x7d6a58], STEEL = 0x4d5051;
const W = 9.6, H = 3.5, D = 6, TW = 1024, TH = Math.round(TW * H / W); // shop size in metres, facade texture

/** shop front: shelves, espresso machine and lamps behind the glass, door on the right. glow = the parts lit at night */
function front(g, w, h, glow) {
  const c = (day, night = '#000') => { g.fillStyle = glow ? night : day; };
  c('#7a4a2b'); g.fillRect(0, 0, w, h);
  if (!glow) for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(40,20,8,.22)'; g.fillRect(x, 0, 3, h); }
  const room = (x, y, rw, rh) => { // warm interior
    const s = g.createLinearGradient(0, y, 0, y + rh);
    if (glow) { s.addColorStop(0, '#b8752c'); s.addColorStop(1, '#5c3310'); } else { s.addColorStop(0, '#ffdf9e'); s.addColorStop(1, '#d99a55'); }
    g.fillStyle = s; g.fillRect(x, y, rw, rh);
  };
  const wx = 40, wy = 54, ww = 620, wh = h - 116;
  c('#3d2415'); g.fillRect(wx - 14, wy - 14, ww + 28, wh + 28);
  room(wx, wy, ww, wh);
  // shelves with cups and jars
  for (let r = 0; r < 2; r++) {
    const y = wy + 66 + r * 50;
    c('#8a5a35', '#4a2a10'); g.fillRect(wx + 26, y, 250, 8);
    for (let k = 0; k < 8; k++) { c(['#fffaf0', '#e8573c', '#2f9e8f', '#ffb547'][(k + r) % 4], ['#a08a60', '#7a2a18', '#1c5a50', '#8a5a18'][(k + r) % 4]); g.fillRect(wx + 36 + k * 30, y - 22 - (k % 3) * 4, 18, 22 + (k % 3) * 4); }
  }
  // counter, espresso machine, cake dome
  c('#5a3520', '#2a1608'); g.fillRect(wx, wy + wh - 62, ww, 62);
  c('#fffaf0', '#8a7448'); g.fillRect(wx, wy + wh - 68, ww, 8);
  c('#c9ced3', '#6a6458'); g.fillRect(wx + 330, wy + wh - 136, 130, 68);
  c('#e8573c', '#8a2a18'); g.fillRect(wx + 330, wy + wh - 148, 130, 14);
  c('#3b3f46', '#1c1a18'); g.fillRect(wx + 346, wy + wh - 112, 98, 8); for (const k of [0, 1, 2]) g.fillRect(wx + 360 + k * 32, wy + wh - 104, 8, 14);
  c('#fff7e4', '#9a8450'); g.beginPath(); g.arc(wx + 540, wy + wh - 70, 34, Math.PI, 0); g.fill();
  c('#d9682a', '#7a3010'); g.fillRect(wx + 520, wy + wh - 88, 40, 18);
  // the owner: a shiba in a green apron
  const px = wx + 268, py = wy + wh - 96;
  c('#e09a4e', '#8a5420'); g.beginPath(); g.arc(px, py, 30, 0, 7); g.fill();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px + s * 28, py - 8); g.lineTo(px + s * 26, py - 42); g.lineTo(px + s * 6, py - 26); g.fill(); }
  c('#fff3dc', '#a08a60'); g.beginPath(); g.ellipse(px, py + 10, 17, 13, 0, 0, 7); g.fill();
  c('#2a1a12', '#1a0c04'); for (const s of [-1, 1]) { g.beginPath(); g.arc(px + s * 11, py - 4, 3.6, 0, 7); g.fill(); } g.beginPath(); g.arc(px, py + 5, 4.4, 0, 7); g.fill();
  c('#2f7f5e', '#184a34'); g.fillRect(px - 26, py + 28, 52, 10);
  // pendant lamps
  for (const x of [120, 300, 480]) {
    c('#3d2415', '#1a0c04'); g.fillRect(wx + x - 1.5, wy, 3, 26);
    c('#2f7f5e', '#1c5a40'); g.beginPath(); g.moveTo(wx + x - 24, wy + 44); g.lineTo(wx + x - 9, wy + 24); g.lineTo(wx + x + 9, wy + 24); g.lineTo(wx + x + 24, wy + 44); g.fill();
    c('#fff6c8', '#ffe9a0'); g.beginPath(); g.arc(wx + x, wy + 46, 9, 0, 7); g.fill();
  }
  // mullions and the lettering on the glass
  c('#3d2415'); g.fillRect(wx + ww / 2 + 2, wy, 8, wh); g.fillRect(wx, wy + 32 - 32, ww, 6);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  c('#ffe2a8', '#c89a50'); g.font = `900 32px ${FONT}`; g.fillText('請作者喝杯咖啡 · 支持繼續更新', wx + ww / 2, h - 23);
  // door
  const dx = 716, dw = 190, dy = 38, dh = h - 46;
  c('#2f7f5e', '#0e2a1e'); g.fillRect(dx - 12, dy - 12, dw + 24, dh + 12);
  room(dx + 20, dy + 20, dw - 40, dh - 90);
  c('#255f47', '#0a2016'); g.fillRect(dx + 20, dy + dh - 62, dw - 40, 46);
  c('#ffcf4a', '#8a6a18'); g.fillRect(dx + dw - 18, dy + dh * 0.46, 8, 52);
  c('#fffaf0', '#b0a070'); g.beginPath(); g.roundRect(dx + 38, dy + 74, dw - 76, 54, 8); g.fill();
  c('#b5402a', '#5a1a0c'); g.font = `900 30px ${FONT}`; g.fillText('營業中', dx + dw / 2, dy + 103);
  c('#f4efe0', '#4a4030'); g.fillRect(944, 70, 52, 190); c('#7a4a2b', '#2a1408'); g.font = `900 26px ${FONT}`;
  [...'手沖拿鐵'].forEach((t, k) => g.fillText(t, 970, 96 + k * 44));
}

function cupIcon(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = g.strokeStyle = col; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-24, -10); g.lineTo(20, -10); g.lineTo(20, 8); g.quadraticCurveTo(20, 26, 2, 26); g.lineTo(-6, 26); g.quadraticCurveTo(-24, 26, -24, 8); g.fill();
  g.lineWidth = 6; g.beginPath(); g.arc(22, 5, 9, -1.4, 1.4); g.stroke();
  g.lineWidth = 5; for (const k of [-14, -2, 10]) { g.beginPath(); g.moveTo(k, -20); g.quadraticCurveTo(k + 6, -27, k, -34); g.stroke(); }
  g.restore();
}

/** x, z: middle of the shop; the front faces −z (the street). stop: where a car pulls up */
export function buildCafe({ scene, B, world, colliders, x, z, stop }) {
  const g = B.solid, ry = Math.PI, T = frame(x, 0, z, ry), Y = 0.2, F = D / 2;
  const put = (lx, y, lz, w, h, d, col, t = 0) => { const p = T(lx, y, lz); box(g, p[0], y, p[2], w, h, d, col, ry); if (t) hull(B.outline, p[0], y, p[2], w, h, d, t, ry); };
  const at = (lx, y, lz) => { const p = T(lx, 0, lz); return [p[0], y, p[2]]; };

  /* building */
  put(0, Y + H / 2, 0, W, H, D, CREAM, 0.1);
  for (const s of [-1, 1]) { put(s * (W / 2 + 0.03), Y + 0.5, 0, 0.1, 1, D + 0.06, BRICK); put(s * (W / 2 + 0.04), Y + 2.1, -0.4, 0.1, 1.3, 2.4, DARK); put(s * (W / 2 + 0.07), Y + 2.1, -0.4, 0.1, 1.08, 2.18, 0xffd58a); }
  put(0, Y + H + 0.12, 0, W + 0.5, 0.26, D + 0.5, WOOD, 0.07);
  put(0, Y + H + 0.5, -0.2, W - 0.4, 0.5, D - 1, 0x83786c);
  const tex = (glow) => canvasTex(TW, TH, (c, w, h) => front(c, w, h, glow));
  const mat = streetShade(new THREE.MeshToonMaterial({ map: tex(false), gradientMap: toon(0xffffff).gradientMap, emissive: 0xffffff, emissiveMap: tex(true), emissiveIntensity: 0.1 }), 'cafe');
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, H - 0.05), mat);
  face.position.set(...at(0, Y + H / 2, F + 0.03)); face.rotation.y = ry; face.receiveShadow = true; scene.add(face);

  /* sign board */
  const board = B.region('cafe', 1024, 144, (c, w, h) => {
    c.fillStyle = '#292622'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8a7755'; c.lineWidth = 2; c.strokeRect(9, 9, w - 18, h - 18);
    cupIcon(c, 84, 78, 1.45, '#ffe2a8');
    c.fillStyle = '#ffe2a8'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.font = `900 88px ${FONT}`; c.fillText('晴空咖啡', 152, h / 2 + 5);
    c.fillStyle = 'rgba(255,207,122,.55)'; c.fillRect(556, 34, 4, h - 68);
    c.fillStyle = '#fff'; c.font = `900 58px ${FONT}`; c.fillText('小額贊助', 590, 56);
    c.font = `700 32px ${FONT}`; c.fillStyle = '#ffe2a8'; c.fillText('支持作者 · 與罰單無關', 590, 108);
  });
  let p = at(0, Y + H + 0.78, F + 0.28);
  B.signBox(p[0], p[1], p[2], W - 0.4, 1.3, 0.2, ry, board, 'front', B.edgeWood);
  hull(B.outline, p[0], p[1], p[2], W - 0.4, 1.3, 0.2, 0.06, ry);

  // Slim timber reveals and a continuous light under the canopy.
  for (const lx of [-4.65, -3.23, -1.72, -.21, 1.28, 3.97, 4.65]) put(lx, Y + H / 2, F + .086, .074, H, .13, DARK);
  put(0, Y + H - .18, F + .24, W, .1, .48, DARK);
  box(B.glow, ...at(0, Y + H - .25, F + .32), W - .16, .044, .075, [.92, .59, .31], ry);

  /* striped awning */
  for (let k = 0; k < 16; k++) {
    const u = (W + 0.3) / 16, x0 = -(W + 0.3) / 2 + k * u, col = AWN[k % 2], y0 = Y + H - 0.12, y1 = y0 - 0.42, z0 = F + 0.05, z1 = F + 1.15;
    g.quad(at(x0, y1, z1), at(x0 + u, y1, z1), at(x0 + u, y0, z0), at(x0, y0, z0), undefined, col);
    g.quad(at(x0, y0 - 0.03, z0), at(x0 + u, y0 - 0.03, z0), at(x0 + u, y1 - 0.03, z1), at(x0, y1 - 0.03, z1), undefined, DARK);
    g.quad(at(x0, y1 - 0.28, z1), at(x0 + u, y1 - 0.28, z1), at(x0 + u, y1, z1), at(x0, y1, z1), undefined, col);
  }

  /* giant coffee cup on the roof */
  const [ux, , uz] = at(-2.6, 0, 0.6), uy = Y + H + 1.55;
  cyl(g, ux, Y + H + 0.7, uz, 0.8, 1.0, 0.86, 12, WOOD);
  cyl(g, ux, uy, uz, 1.75, 1.2, 0.22, 18, CREAM); cyl(g, ux, uy + 0.22, uz, 1.25, 0.72, 1.35, 18, 0xffffff, { caps: false });
  cyl(g, ux, uy + 0.75, uz, 1.13, 1.0, 0.34, 18, BRICK, { caps: false });
  cyl(g, ux, uy + 1.38, uz, 1.14, 1.14, 0.05, 18, 0x5a3018); cyl(g, ux, uy + 1.43, uz, 0.42, 0.42, 0.02, 12, 0xf1d9b0);
  cyl(B.outline, ux, uy + 0.2, uz, 1.32, 0.8, 1.4, 18, 0, { caps: false });
  for (let k = 0; k < 7; k++) { const a = -1.2 + k * 0.4, b = a + 0.4, q = (t) => [ux - 1.05 - Math.cos(t) * 0.55, uy + 0.92 + Math.sin(t) * 0.45, uz]; beam(g, q(a), q(b), 0.2, 0xffffff); }
  B.steam(ux - 0.45, uz - 0.45, ux + 0.45, uz + 0.45, uy + 1.5, 5, 0.6, 2.2, 0.42);

  /* deck with two tables, planters and the menu board */
  put(0, Y + 0.04, F + 1.6, W + 0.4, 0.1, 3.1, 0x765644);
  for (let k = 0; k < 7; k++) put(0, Y + 0.095, F + 0.35 + k * 0.42, W + 0.4, 0.02, 0.05, 0x4b3d35);
  for (const [lx, col] of [[-3.1, 0], [-0.4, 1]]) {
    const [tx, , tz] = at(lx, 0, F + 1.75);
    B.prop('table', tx, tz, .6, () => {
      cyl(g, tx, Y + 0.1, tz, 0.05, 0.05, 2.5, 6, STEEL); cyl(g, tx, Y + 0.78, tz, 0.52, 0.52, 0.06, 12, CREAM);
      cyl(g, tx, Y + 0.84, tz, 0.09, 0.07, 0.12, 8, 0xffffff);
      for (let k = 0; k < 8; k++) { // parasol
        const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2, R = 1.25, P = (t, r, y) => [tx + Math.sin(t) * r, y, tz + Math.cos(t) * r], c = AWN[(k + col) % 2];
        g.tri(P(a, R, Y + 2.35), P(b, R, Y + 2.35), [tx, Y + 2.85, tz], c); g.tri(P(b, R, Y + 2.33), P(a, R, Y + 2.33), [tx, Y + 2.8, tz], DARK);
      }
    });
    for (const s of [-1, 1]) {
      const [cx, , cz] = at(lx + s * .85, 0, F + 1.75);
      B.prop('stool', cx, cz, .24, () => {
        cyl(g, cx, Y + .1, cz, .2, .17, .42, 9, BRICK);
        cyl(g, cx, Y + .52, cz, .24, .24, .06, 9, WOOD);
      });
    }
  }
  for (const lx of [-W / 2, W / 2]) {
    const [px, , pz] = at(lx, 0, F + 2.75);
    B.prop('planter', px, pz, .39, () => {
      put(lx, Y + 0.32, F + 2.75, 0.7, 0.5, 0.7, WOOD, 0.04);
      put(lx, Y + .55, F + 2.75, .75, .09, .75, DARK);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 4, p = (s, y) => at(lx + s * Math.cos(a), Y + y, F + 2.75 + s * Math.sin(a));
        B.detail.quad(p(-.3, .57), p(.3, .57), p(.53, 1.26), p(-.53, 1.26), B.d.hedge);
      }
    });
  }
  const menu = B.region('cafe-menu', 192, 256, (c, w, h) => {
    c.fillStyle = '#7a4a2b'; c.fillRect(0, 0, w, h); c.fillStyle = '#26352e'; c.fillRect(12, 12, w - 24, h - 24);
    cupIcon(c, w / 2, 64, 1.05, '#ffe2a8'); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.font = `900 34px ${FONT}`; c.fillText('小額贊助', w / 2, 126);
    c.fillStyle = '#ffe2a8'; c.font = `700 25px ${FONT}`; c.fillText('請作者', w / 2, 172); c.fillText('喝杯咖啡', w / 2, 206);
  });
  p = at(3.95, Y + 0.72, F + 2.6);
  B.prop('board', p[0], p[2], .45, () => {
    B.signBox(p[0], p[1], p[2], 0.9, 1.2, 0.08, ry, menu, 'both', B.edgeWood);
    for (const s of [-1, 1]) put(3.95 + s * 0.4, Y + 0.12, F + 2.6, 0.06, 0.2, 0.5, DARK);
  });

  /* fairy lights from the board to the planters */
  for (const s of [-1, 1]) {
    const a = at(s * (W / 2 - 0.1), Y + H - 0.05, F + 0.4), b = at(s * (W / 2), Y + 2.5, F + 2.9);
    put(s * (W / 2), Y + 1.3, F + 2.9, 0.07, 2.5, 0.07, DARK);
    for (let k = 0; k <= 5; k++) { const t = k / 5, q = a.map((v, n) => v + (b[n] - v) * t); q[1] -= Math.sin(t * Math.PI) * 0.35; box(B.glow, q[0], q[1], q[2], 0.13, 0.13, 0.13, [2.2, 1.5, 0.6]); }
  }

  colliders.boxes.push({ x0: x - W / 2, x1: x + W / 2, z0: z - D / 2, z1: z + D / 2, kind: 'building' });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.15, 0.5), transparent: true, opacity: 0.85 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(stop.x, 0.09, stop.z); scene.add(ring);
  world.cafe = { x: stop.x, z: stop.z, door: { x, z: z - D / 2 - 3 }, ring, setNight(k) { mat.emissiveIntensity = 0.1 + k * 0.95; } };
}
