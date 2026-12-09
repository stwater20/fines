// 湯花溫泉街: a lantern-lit hot-spring street (like 北投 / 礁溪) on 溫泉路 between 和平路 and 民權路.
// Wooden inns with noren, lantern strings across the street, a foot bath, a steaming jade creek and a 牌樓 gate.
import { box, hull, cyl, hipRoof, frame, beam } from './kit.js';

const WOOD = 0x5e3b22, WOOD_LT = 0x8a5a35, ROOFS = [0x4a4e5a, 0x5a4636, 0x4f5560, 0x3f4450];
const INNS = ['湯花旅館', '月見湯屋', '白鷺湯宿', '暖暖溫泉', '鶴鳴旅館', '燈籠亭', '青磺湯屋', '山嵐別館'];

function inn(B, R, colliders, { x, z, ry, w, d, floors, base, name, red }) {
  const T = frame(x, 0, z, ry), F = 3.3, top = base + floors * F;
  const roof = ROOFS[Math.floor(R() * ROOFS.length)];
  let c;
  // plinth + body
  c = T(0, base / 2, 0); box(B.solid, c[0], c[1], c[2], w + 0.4, Math.max(0.05, base), d + 0.4, 0x9c9184, ry, { ny: false });
  c = T(0, (base + top) / 2, 0);
  box(B.solid, c[0], c[1], c[2], w, top - base, d, 0xf0e4cc, ry, { py: false, ny: false });
  hull(B.outline, c[0], c[1], c[2], w, top - base, d, 0.12, ry);
  // front: ground floor doors / walls, upper floors lattice windows (glow at night)
  const nb = Math.max(2, Math.round(w / 3.2)), bw = w / nb, mid = Math.floor(nb / 2);
  const doors = nb > 3 && nb % 2 === 0 ? [mid - 1, mid] : [mid];
  for (let f = 0; f < floors; f++) for (let j = 0; j < nb; j++) {
    const kind = f === 0 && doors.includes(j) ? 'innDoor' : 'innWall';
    const x0 = -w / 2 + j * bw, x1 = x0 + bw, y0 = base + f * F, y1 = y0 + F - 0.05;
    B.detail.quad(T(x0, y0, d / 2 + 0.02), T(x1, y0, d / 2 + 0.02), T(x1, y1, d / 2 + 0.02), T(x0, y1, d / 2 + 0.02), B.d[kind], 0xffffff);
  }
  // corner posts, floor beams, balcony rail
  for (const s of [-1, 1]) { c = T(s * (w / 2 + 0.05), (base + top) / 2, d / 2 + 0.05); box(B.solid, c[0], c[1], c[2], 0.32, top - base, 0.32, WOOD, ry); }
  for (let f = 1; f < floors; f++) { c = T(0, base + f * F, d / 2 + 0.08); box(B.solid, c[0], c[1], c[2], w + 0.3, 0.22, 0.22, WOOD, ry); }
  if (floors > 1) { c = T(0, base + F + 1.0, d / 2 + 0.35); box(B.solid, c[0], c[1], c[2], w - 0.4, 0.12, 0.12, WOOD_LT, ry); }
  // pent roof (庇) over the ground floor
  const e0 = -w / 2 - 0.35, e1 = w / 2 + 0.35, ya = base + F + 0.05, yb2 = ya - 0.5;
  B.solid.quad(T(e0, yb2, d / 2 + 1.3), T(e1, yb2, d / 2 + 1.3), T(e1, ya, d / 2), T(e0, ya, d / 2), undefined, roof);
  B.solid.quad(T(e1, yb2 - 0.04, d / 2 + 1.3), T(e0, yb2 - 0.04, d / 2 + 1.3), T(e0, ya - 0.04, d / 2), T(e1, ya - 0.04, d / 2), undefined, WOOD_LT);
  // main hipped roof
  c = T(0, 0, 0);
  hipRoof(B.solid, c[0], top, c[2], w, d, 2.3, roof, 0.95, ry, WOOD_LT);
  // noren + door lanterns + hanging wooden name board
  const ncx = -w / 2 + (doors.reduce((a, j) => a + j + 0.5, 0) / doors.length) * bw, ny0 = base + 1.95, ny1 = base + 3.15;
  B.detail.quad(T(ncx - 1.3, ny0, d / 2 + 0.14), T(ncx + 1.3, ny0, d / 2 + 0.14), T(ncx + 1.3, ny1, d / 2 + 0.14), T(ncx - 1.3, ny1, d / 2 + 0.14), B.d[red ? 'norenRed' : 'noren'], 0xffffff);
  for (const s of [-1, 1]) { const q = T(ncx + s * 1.95, base + 3.25, d / 2 + 0.75); B.lantern(q[0], q[1], q[2], 0.85, s > 0 ? 0xffffff : 0xffc4b0, 0.6); }
  const side = R() < 0.5 ? -1 : 1;
  c = T(side * (w / 2 - 0.45), base + F + 2.4, d / 2 + 0.75);
  B.signBox(c[0], c[1], c[2], 0.24, 3.5, 1.0, ry, B.woodSign(name), 'sides', B.edgeWood);
  // bath-house chimney with steam
  if (R() < 0.6) {
    const q = T((R() - 0.5) * (w - 3), 0, -d / 2 + 1.4);
    cyl(B.solid, q[0], top, q[2], 0.45, 0.55, 3.2, 8, 0x9a6a52);
    B.steam(q[0] - 0.2, q[2] - 0.2, q[0] + 0.2, q[2] + 0.2, top + 3.2, 6, 1.6, 6, 0.8);
  }
  const pts = [T(-w / 2, 0, -d / 2), T(w / 2, 0, d / 2)];
  colliders.boxes.push({ x0: Math.min(pts[0][0], pts[1][0]) - 0.2, x1: Math.max(pts[0][0], pts[1][0]) + 0.2, z0: Math.min(pts[0][2], pts[1][2]) - 0.2, z1: Math.max(pts[0][2], pts[1][2]) + 0.2, kind: 'building' });
}

function row(B, R, colliders, x0, x1, zFront, dir, base, names) {
  const ry = dir > 0 ? 0 : Math.PI;
  let u = x0, k = 0;
  while (x1 - u > 7) {
    let w = 9 + R() * 4; if (x1 - u - w < 7) w = x1 - u;
    const d = 10 + R() * 1.5;
    inn(B, R, colliders, { x: u + w / 2, z: zFront - dir * d / 2, ry, w: w - 0.6, d, floors: R() < 0.65 ? 3 : 2, base, name: names[k++ % names.length], red: R() < 0.35 });
    u += w;
  }
}

/** z: street centre line, x0..x1: extent, HALF / SW: road half width / sidewalk */
/** lots: [sx0, sx1] south-side lot extent (inside the city block), x0..x1 the whole street */
export function buildOnsen(B, R, colliders, { z, x0, x1, lots, HALF, SW }) {
  const south = z + HALF + SW + 0.4, north = z - HALF - SW - 0.4; // facade lines
  row(B, R, colliders, lots[0] + 0.4, lots[1] - 0.4, south, -1, 0.2, INNS);
  const mid = (x0 + x1) / 2; // the foot bath sits mid-street between the two north rows
  row(B, R, colliders, x0 + 3, mid - 7, north, 1, 0.3, INNS.slice(4).concat(INNS.slice(0, 2)));
  row(B, R, colliders, mid + 7, x1 - 2, north, 1, 0.3, INNS.slice(2).concat(INNS.slice(0, 2)));

  // north precinct: stone paving, jade hot-spring creek, foot bath
  const pz0 = z - HALF - SW, pz1 = z - 48;
  box(B.solid, (x0 + x1) / 2, 0.05, (pz0 + pz1) / 2, x1 - x0 + 4, 0.1, pz0 - pz1, 0xcdb99c, 0, { ny: false });
  const cz = z - 30, cw = 5;
  box(B.solid, (x0 + x1) / 2, 0.11, cz, x1 - x0, 0.04, cw, 0x8fcab5, 0, { ny: false, px: false, nx: false, pz: false, nz: false });
  for (const s of [-1, 1]) box(B.solid, (x0 + x1) / 2, 0.3, cz + s * (cw / 2 + 0.4), x1 - x0, 0.5, 0.8, 0x8d8579, 0);
  for (let k = 0; k < 9; k++) { const x = x0 + 4 + k * (x1 - x0 - 8) / 8; box(B.solid, x, 0.25, cz + (R() - 0.5) * 2, 1.0 + R(), 0.35, 0.8 + R() * 0.6, 0x9a9184, R() * 3); }
  for (const bx of [x0 + 18, x1 - 22]) { // wooden footbridges
    box(B.solid, bx, 0.62, cz, 2.6, 0.16, cw + 2.6, WOOD_LT, 0);
    for (const s of [-1, 1]) box(B.solid, bx + s * 1.25, 1.1, cz, 0.12, 0.12, cw + 2.6, WOOD, 0);
  }
  B.steam(x0 + 2, cz - 2, x1 - 2, cz + 2, 0.2, 46, 0.8, 6.5, 1.25);
  // 足湯 foot-bath pavilion between the north inns
  const fx = mid, fz = north - 5;
  box(B.solid, fx, 0.35, fz, 13, 0.5, 8, 0x8d8579, 0);
  box(B.solid, fx, 0.63, fz, 10, 0.08, 5, 0x9fd8c8, 0, { ny: false });
  for (const [dx, dz] of [[-6, -3.6], [6, -3.6], [-6, 3.6], [6, 3.6]]) { box(B.solid, fx + dx, 2.4, fz + dz, 0.4, 4.0, 0.4, WOOD, 0); }
  hipRoof(B.solid, fx, 4.4, fz, 13, 8, 2.2, ROOFS[1], 0.8, 0, WOOD_LT);
  B.signBox(fx, 3.8, fz + 4.15, 3.4, 0.86, 0.14, 0, B.woodSign('足湯 · 免費', false), 'front', B.edgeWood);
  B.steam(fx - 4.5, fz - 2, fx + 4.5, fz + 2, 0.7, 14, 1.0, 4.5, 0.9);
  colliders.boxes.push({ x0: fx - 6.5, x1: fx + 6.5, z0: fz - 4, z1: fz + 4, kind: 'building' });

  // lantern strings across the street, hung between wooden lantern posts at the back of the sidewalks
  // (post line = the street-lamp line elsewhere). Wire ends at 8.5 m, sag 1 m: the lowest lantern
  // bottoms out at ≈ 6.3 m, well above the 4.6 m chase camera.
  const zs = z + HALF + 2.6, zn = z - HALF - 2.6, yW = 8.5, sag = 1.0, n = 8;
  for (let x = x0 + 16; x <= x1 - 25; x += 9) {
    for (const pz of [zs, zn]) {
      box(B.solid, x, 0.2 + (yW + 0.45) / 2, pz, 0.24, yW + 0.45, 0.24, WOOD, 0, { ny: false });
      box(B.solid, x, yW + 0.72, pz, 0.42, 0.1, 0.42, WOOD_LT, 0);                 // cap
      box(B.solid, x, yW - 0.05, pz + (pz > z ? -0.25 : 0.25), 0.1, 0.1, 0.5, WOOD_LT, 0); // bracket towards the street
      colliders.circles.push({ x, z: pz, r: 0.3, kind: 'pole' });
    }
    const za0 = zs - 0.45, zb0 = zn + 0.45;
    const pt = (t) => [za0 + (zb0 - za0) * t, yW - sag * 4 * t * (1 - t)];
    for (let k = 0; k < 10; k++) {
      const [za, ya] = pt(k / 10), [zb, yb] = pt((k + 1) / 10);
      beam(B.solid, [x, ya, za], [x, yb, zb], 0.045, 0x2a1d14); // thin cord following the sag
    }
    for (let k = 0; k < n; k++) { const [zz, yy] = pt((k + 0.5) / n); B.lantern(x, yy - 0.02, zz, 0.95, k % 2 ? 0xffb6a0 : 0xffffff, 1); }
  }
  // drain steam rising from the gutter grates at the sidewalk edge (kept small and off the carriageway)
  for (let x = x0 + 14; x < x1 - 8; x += 13) for (const s of [-1, 1]) { const zz = z + s * (HALF + 1.1); B.steam(x - 0.3, zz - 0.15, x + 0.3, zz + 0.15, 0.25, 3, 1.0, 2.6, 0.5); }

  // 牌樓 gate over the street at the east entrance
  const gx = x1 - 20, gz0 = z - HALF - SW + 1.1, gz1 = z + HALF + SW - 1.1;
  for (const gz of [gz0, gz1]) {
    box(B.solid, gx, 4.3, gz, 0.9, 8.2, 0.9, 0xb5361f, 0); hull(B.outline, gx, 4.3, gz, 0.9, 8.2, 0.9, 0.06);
    box(B.solid, gx, 0.45, gz, 1.5, 0.7, 1.5, 0x8d8579, 0);
    colliders.circles.push({ x: gx, z: gz, r: 0.75, kind: 'pole' });
    B.lantern(gx + 1.0, 7.66, gz, 1.5, 0xffffff, 0.5); B.lantern(gx - 1.0, 7.66, gz, 1.5, 0xffffff, 0.5);
  }
  const gm = (gz0 + gz1) / 2, gl = gz1 - gz0 + 2.4;
  box(B.solid, gx, 8.0, gm, 1.0, 0.7, gl, 0xb5361f, 0);
  box(B.solid, gx, 9.0, gm, 0.8, 0.5, gl - 1, WOOD, 0);
  hipRoof(B.solid, gx, 9.25, gm, 1.6, gl + 0.6, 1.3, 0x3f4450, 0.6, 0, WOOD_LT);
  B.signBox(gx + 0.55, 8.0, gm, 6.4, 1.6, 0.14, Math.PI / 2, B.woodSign('湯花溫泉街', false), 'front', B.edgeWood);
  B.signBox(gx - 0.55, 8.0, gm, 6.4, 1.6, 0.14, -Math.PI / 2, B.woodSign('一路平安・歡迎再來', false), 'front', B.edgeWood);
  return { gate: { x: gx, z } };
}
