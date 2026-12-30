// 晴空老街: a red-brick Taiwanese old street (like 大溪 / 三峽 / 迪化街) on 延平路 between 和平路 and 民權路.
// Baroque shophouses with 亭仔腳 arcades, carved gables with shop-name plaques, red lanterns strung
// across the street, a banyan-shaded 廟埕-style plaza with food carts, and a 牌樓 gate at the east end.
import { box, hull, cyl, hipRoof, frame, beam } from './kit.js';

const BRICKS = [0xb8553a, 0xc0643f, 0xa9503a, 0xc77a52, 0xb04a35];
const PLASTER = [0xefe2c8, 0xe9d6b6, 0xf3ead8];
const TRIM = 0xf6eedd, TILE = 0xa8452f, POST = 0x7a2418;
const SHOPS = [
  ['協興茶行', '#8a1d12', '#ffe2a8'], ['金泉發糕餅', '#f3e6c8', '#8a1d12'], ['瑞芳布莊', '#1f3d2e', '#f3e2b0'], ['老順香餅店', '#8a1d12', '#ffd36b'],
  ['源記中藥行', '#2a3b5c', '#ffe9b8'], ['萬益豆干', '#f3e6c8', '#1f3d2e'], ['永樂打鐵店', '#3a2418', '#ffcf8a'], ['新美木器行', '#8a1d12', '#fff0c8'],
  ['春風麵線', '#c8202f', '#fff3d6'], ['和成碾米廠', '#2f5d3a', '#fff3d6'], ['阿婆粉圓冰', '#f4a6c0', '#5a1636'], ['德昌商號', '#2a3b5c', '#ffd36b'],
];
const LANTERN_RED = 0xff7766;          // × the lantern mesh's orange vertex colours → festival red
const pick = (R, a) => a[Math.floor(R() * a.length)];

/** two- or three-storey shophouse; local +z faces the street, the ground floor sits back behind a 2.4 m arcade */
function shophouse(B, R, colliders, { x, z, ry, w, d, floors, shop, base }) {
  const T = frame(x, 0, z, ry), F = 3.4, A = 2.4, top = base + floors * F;
  const plaster = R() < 0.22, wall = plaster ? pick(R, PLASTER) : pick(R, BRICKS);
  let c;
  // upper storeys over the full depth (their underside is the arcade ceiling)
  c = T(0, base + F + (floors - 1) * F / 2, 0);
  box(B.solid, c[0], c[1], c[2], w, (floors - 1) * F, d, wall, ry, { ny: { col: 0xeadfca } });
  hull(B.outline, c[0], c[1], c[2], w, (floors - 1) * F, d, 0.1, ry);
  // ground floor, set back behind the arcade
  c = T(0, base + F / 2, -A / 2);
  box(B.solid, c[0], c[1], c[2], w, F, d - A, wall, ry, { py: false, ny: false });
  c = T(0, base + 0.02, d / 2 - A / 2);
  box(B.solid, c[0], c[1], c[2], w, 0.04, A, 0xb5654a, ry, { ny: false });            // red arcade tiles
  // shop front on the set-back wall
  const zf = d / 2 - A + 0.02, front = pick(R, ['oldDoor', 'oldDoor', 'shopGoods', 'shopFood', 'oldDoor']);
  B.detail.quad(T(-w / 2 + 0.25, base, zf), T(w / 2 - 0.25, base, zf), T(w / 2 - 0.25, base + F - 0.25, zf), T(-w / 2 + 0.25, base + F - 0.25, zf), B.d[front], 0xffffff);
  // arcade columns with white capitals and bases, and the arched band between them
  for (const s of [-1, 1]) {
    c = T(s * (w / 2 - 0.32), base + F / 2, d / 2 - 0.32);
    box(B.solid, c[0], c[1], c[2], 0.62, F, 0.62, wall, ry);
    c = T(s * (w / 2 - 0.32), base + F - 0.14, d / 2 - 0.32); box(B.solid, c[0], c[1], c[2], 0.78, 0.26, 0.78, TRIM, ry);
    c = T(s * (w / 2 - 0.32), base + 0.18, d / 2 - 0.32); box(B.solid, c[0], c[1], c[2], 0.74, 0.36, 0.74, TRIM, ry);
  }
  const za = d / 2 + 0.015;
  B.detail.quad(T(-w / 2 + 0.6, base + F - 1.25, za), T(w / 2 - 0.6, base + F - 1.25, za), T(w / 2 - 0.6, base + F, za), T(-w / 2 + 0.6, base + F, za), B.d.arch, plaster ? 0xfff4e4 : 0xffffff);
  // red lantern in the middle of the arch
  c = T(0, base + F - 1.05, d / 2 - 0.25); B.lantern(c[0], c[1], c[2], 0.72, LANTERN_RED, 0.5);
  // upper storeys: arched windows per bay, a white cornice line per floor
  const nb = Math.max(1, Math.round(w / 3.1)), bw = w / nb;
  for (let f = 1; f < floors; f++) {
    for (let j = 0; j < nb; j++) {
      const x0 = -w / 2 + j * bw, x1 = x0 + bw, y0 = base + f * F, y1 = y0 + F - 0.05;
      B.detail.quad(T(x0, y0, d / 2 + 0.02), T(x1, y0, d / 2 + 0.02), T(x1, y1, d / 2 + 0.02), T(x0, y1, d / 2 + 0.02), B.d[plaster ? 'plasterWin' : 'brickWin'], 0xffffff);
    }
    c = T(0, base + f * F, d / 2 + 0.08); box(B.solid, c[0], c[1], c[2], w + 0.1, 0.2, 0.2, TRIM, ry);
  }
  // parapet + carved gable (山牆) with a shop-name plaque and corner finials
  c = T(0, top + 0.45, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], w, 0.9, 0.4, wall, ry);
  c = T(0, top + 0.92, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], w + 0.16, 0.12, 0.5, TRIM, ry);
  const gw = Math.min(w * 0.56, 4.6);
  c = T(0, top + 1.75, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], gw, 1.6, 0.36, wall, ry);
  hull(B.outline, c[0], c[1], c[2], gw, 1.6, 0.36, 0.06, ry);
  c = T(0, top + 2.62, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], gw + 0.2, 0.14, 0.46, TRIM, ry);
  c = T(0, top + 2.95, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], gw * 0.42, 0.56, 0.3, TRIM, ry);
  for (const s of [-1, 1]) {
    c = T(s * (w / 2 - 0.2), top + 1.15, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], 0.34, 0.5, 0.34, TRIM, ry);
    c = T(s * (gw / 2 + 0.1), top + 2.0, d / 2 - 0.2); box(B.solid, c[0], c[1], c[2], 0.22, 1.2, 0.42, TRIM, ry);
  }
  c = T(0, top + 1.72, d / 2 + 0.0);
  B.signBox(c[0], c[1], c[2], gw * 0.8, 0.72, 0.06, ry, B.plaque(shop[0]));
  // tiled pitched roof behind the parapet
  c = T(0, 0, -0.3); hipRoof(B.solid, c[0], top, c[2], w - 0.2, d - 0.8, 1.5, TILE, 0.05, ry);
  // hanging vertical signboard on the first floor, to one side
  const side = R() < 0.5 ? -1 : 1;
  c = T(side * (w / 2 - 0.5), base + F + 1.9, d / 2 + 0.6);
  B.signBox(c[0], c[1], c[2], 0.2, 2.6, 0.82, ry, B.vSign(shop[0], shop[1], shop[2]), 'sides', B.edgeWood);
  const pts = [T(-w / 2, 0, -d / 2), T(w / 2, 0, d / 2)];
  colliders.boxes.push({ x0: Math.min(pts[0][0], pts[1][0]) - 0.1, x1: Math.max(pts[0][0], pts[1][0]) + 0.1, z0: Math.min(pts[0][2], pts[1][2]) - 0.1, z1: Math.max(pts[0][2], pts[1][2]) + 0.1, kind: 'building' });
}

function row(B, R, colliders, x0, x1, zFront, dir, base, shops) {
  const ry = dir > 0 ? 0 : Math.PI;
  let u = x0, k = 0;
  while (x1 - u > 5) {
    let w = 6.2 + R() * 2.4; if (x1 - u - w < 5) w = x1 - u;
    const d = 11 + R() * 1.5;
    shophouse(B, R, colliders, { x: u + w / 2, z: zFront - dir * d / 2, ry, w: w - 0.08, d, floors: R() < 0.55 ? 3 : 2, base, shop: shops[k++ % shops.length] });
    u += w;
  }
}

/** a street-food cart with a striped parasol */
function cart(B, x, z, ry, col) {
  const T = frame(x, 0, z, ry);
  let c = T(0, 0.75, 0); box(B.solid, c[0], c[1], c[2], 2.2, 0.9, 1.1, col, ry); hull(B.outline, c[0], c[1], c[2], 2.2, 0.9, 1.1, 0.05, ry);
  c = T(0, 1.24, 0); box(B.solid, c[0], c[1], c[2], 2.4, 0.08, 1.3, 0xf3ead8, ry);
  for (const s of [-1, 1]) { c = T(s * 0.8, 0.22, 0.55); cyl(B.solid, c[0], 0, c[2], 0.22, 0.22, 0.44, 8, 0x2a2a2a, { caps: 'both' }); }
  cyl(B.solid, x, 1.2, z, 0.05, 0.05, 1.9, 6, 0xdcdcdc);
  for (let k = 0; k < 8; k++) {
    const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2, r = 1.7, y = 2.75;
    B.solid.tri([x + Math.sin(a0) * r, y, z + Math.cos(a0) * r], [x + Math.sin(a1) * r, y, z + Math.cos(a1) * r], [x, y + 0.6, z], k % 2 ? 0xffffff : 0xe8343a);
  }
}

/** z: street centre line, x0..x1: extent, HALF / SW: road half width / sidewalk; lots: [sx0, sx1] south-side lot extent */
export function buildOldStreet(B, R, colliders, { z, x0, x1, lots, HALF, SW }) {
  const south = z + HALF + SW + 0.4, north = z - HALF - SW - 0.4; // facade lines
  row(B, R, colliders, lots[0] + 0.4, lots[1] - 0.4, south, -1, 0.2, SHOPS);
  const mid = (x0 + x1) / 2; // the plaza pavilion sits mid-street between the two north rows
  row(B, R, colliders, x0 + 3, mid - 8, north, 1, 0.3, SHOPS.slice(5).concat(SHOPS.slice(0, 3)));
  row(B, R, colliders, mid + 8, x1 - 2, north, 1, 0.3, SHOPS.slice(2).concat(SHOPS.slice(8)));

  // north precinct: stone-paved plaza with banyans, a well and food carts
  const pz0 = z - HALF - SW, pz1 = z - 48;
  box(B.solid, (x0 + x1) / 2, 0.05, (pz0 + pz1) / 2, x1 - x0 + 4, 0.1, pz0 - pz1, 0xd2c2a6, 0, { ny: false });
  for (let k = 0; k < 7; k++) { const x = x0 + 10 + k * (x1 - x0 - 20) / 6; box(B.solid, x, 0.11, z - 30, 3.2, 0.03, 3.2, 0xc4b08e, Math.PI / 4, { ny: false }); }
  const banyans = [[x0 + 14, z - 36], [x1 - 18, z - 38], [mid - 2, z - 42]];
  // big banyan trees (old-street 老榕樹): a fat trunk with aerial roots and three canopy lobes
  for (const [bx, bz] of banyans) {
    cyl(B.solid, bx, 0.1, bz, 0.9, 1.3, 4.2, 9, 0x7a5a42);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; cyl(B.solid, bx + Math.sin(a) * 2.2, 0.1, bz + Math.cos(a) * 2.2, 0.08, 0.1, 4.6, 5, 0x8a6a52, { caps: false }); }
    box(B.solid, bx, 0.3, bz, 4.6, 0.4, 4.6, 0xa9a196, 0);                              // stone bench ring
    colliders.circles.push({ x: bx, z: bz, r: 2.6, kind: 'building' });
    B.canopy?.(bx, bz);
  }
  // old well
  cyl(B.solid, mid + 12, 0.1, z - 33, 1.1, 1.2, 0.9, 12, 0x9a9184, { caps: false });
  cyl(B.solid, mid + 12, 0.95, z - 33, 1.0, 1.0, 0.05, 12, 0x3a4a52);
  for (const s of [-1, 1]) box(B.solid, mid + 12 + s * 1.05, 1.6, z - 33, 0.14, 1.4, 0.14, POST, 0);
  box(B.solid, mid + 12, 2.35, z - 33, 2.4, 0.14, 0.14, POST, 0);
  colliders.circles.push({ x: mid + 12, z: z - 33, r: 1.3, kind: 'building' });
  const cartCols = [0x2f6f9e, 0xf2c23a, 0x6e9a45, 0xd9432b];
  [[x0 + 26, z - 24], [x0 + 32, z - 24], [x1 - 30, z - 25], [x1 - 36, z - 23]].forEach(([cx, cz], k) => {
    B.prop('cart', cx, cz, 1.1, () => cart(B, cx, cz, 0, cartCols[k % cartCols.length]),
      { x0: cx - 1.3, x1: cx + 1.3, z0: cz - .8, z1: cz + .8, top: 3.4 });
  });

  // 涼亭 pavilion between the north rows (red columns, green-glazed hipped roof)
  const fx = mid, fz = north - 5;
  box(B.solid, fx, 0.3, fz, 13, 0.4, 8, 0xa9a196, 0);
  for (const [dx, dz] of [[-6, -3.6], [6, -3.6], [-6, 3.6], [6, 3.6], [-2, 3.6], [2, 3.6]]) box(B.solid, fx + dx, 2.4, fz + dz, 0.45, 4.0, 0.45, 0xc8283c, 0);
  box(B.solid, fx, 4.35, fz, 13.2, 0.3, 8.2, 0x2f6b55, 0);
  hipRoof(B.solid, fx, 4.5, fz, 13, 8, 2.4, 0x3f8a6a, 0.9, 0, 0x7a2418);
  cyl(B.solid, fx, 6.9, fz, 0, 0.35, 0.9, 6, 0xf2c23a);
  B.signBox(fx, 3.75, fz + 4.2, 3.6, 0.86, 0.12, 0, B.plaque('老街廣場'));
  colliders.boxes.push({ x0: fx - 6.5, x1: fx + 6.5, z0: fz - 4, z1: fz + 4, kind: 'building' });

  // red lantern strings across the street, between slim red posts at the back of the sidewalks
  // (post line = the street-lamp line elsewhere). Wire ends at 8.5 m, sag 1 m: the lowest lantern
  // bottoms out at ≈ 6.3 m, well above the 4.6 m chase camera.
  const zs = z + HALF + 2.6, zn = z - HALF - 2.6, yW = 8.5, sag = 1.0, n = 8;
  for (let x = x0 + 16; x <= x1 - 25; x += 9) {
    for (const pz of [zs, zn]) {
      B.prop('post', x, pz, 0.3, () => {
        cyl(B.solid, x, 0.2, pz, 0.11, 0.13, yW + 0.45, 8, POST);
        cyl(B.solid, x, yW + 0.6, pz, 0, 0.2, 0.35, 8, 0xf2c23a);
      });
    }
    const za0 = zs - 0.15, zb0 = zn + 0.15;
    const pt = (t) => [za0 + (zb0 - za0) * t, yW - sag * 4 * t * (1 - t)];
    for (let k = 0; k < 10; k++) {
      const [za, ya] = pt(k / 10), [zb, yb] = pt((k + 1) / 10);
      beam(B.solid, [x, ya, za], [x, yb, zb], 0.045, 0x2a1d14); // thin cord following the sag
    }
    for (let k = 0; k < n; k++) { const [zz, yy] = pt((k + 0.5) / n); B.lantern(x, yy - 0.02, zz, 0.95, k % 2 ? 0xffa08a : LANTERN_RED, 1); }
  }

  // 牌樓 gate over the street at the east entrance
  const gx = x1 - 20, gz0 = z - HALF - SW + 1.1, gz1 = z + HALF + SW - 1.1;
  for (const gz of [gz0, gz1]) {
    box(B.solid, gx, 4.3, gz, 0.9, 8.2, 0.9, 0xc8283c, 0); hull(B.outline, gx, 4.3, gz, 0.9, 8.2, 0.9, 0.06);
    box(B.solid, gx, 0.45, gz, 1.5, 0.7, 1.5, 0x8d8579, 0);
    colliders.circles.push({ x: gx, z: gz, r: 0.75, kind: 'building' });
    B.lantern(gx + 1.0, 7.66, gz, 1.5, LANTERN_RED, 0.5); B.lantern(gx - 1.0, 7.66, gz, 1.5, LANTERN_RED, 0.5);
  }
  const gm = (gz0 + gz1) / 2, gl = gz1 - gz0 + 2.4;
  box(B.solid, gx, 8.0, gm, 1.0, 0.7, gl, 0xc8283c, 0);
  box(B.solid, gx, 9.0, gm, 0.8, 0.5, gl - 1, 0x2f6b55, 0);
  hipRoof(B.solid, gx, 9.25, gm, 1.6, gl + 0.6, 1.3, 0x3f8a6a, 0.6, 0, 0x7a2418);
  B.signBox(gx + 0.55, 8.0, gm, 6.4, 1.6, 0.14, Math.PI / 2, B.woodSign('晴空老街', false), 'front', B.edgeWood);
  B.signBox(gx - 0.55, 8.0, gm, 6.4, 1.6, 0.14, -Math.PI / 2, B.woodSign('慢行・歡迎再來', false), 'front', B.edgeWood);
  return { gate: { x: gx, z }, banyans };
}
