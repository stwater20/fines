// 晴空市 streetscape: Taiwanese apartment blocks and 騎樓 shophouse rows (鐵窗, 水塔, 頂樓加蓋,
// 直立招牌), a corner convenience store, betel-nut stands and the 號誌塔 signal tower landmark.
// Everything is pushed into the shared merged batches (see batches.js).
import { box, hull, cyl, hipRoof, frame, UV1 } from './kit.js';
import { BAYS } from './facade.js';

const Y0 = 0.2, FLOOR = 3.4;
const WALLS = [0xbcb9b0, 0xb2a595, 0x9d9385, 0xb49886, 0x937369, 0xd7d2c9, 0xa7a39a, 0x929c9c, 0xbab8ac, 0xcdc8c0, 0x9c9992];
const TALL_WALLS = [0x939ea0, 0x7a8081, 0xbabcb9, 0x7e8c93];
const ROOF = 0x938e86;
const SHEET = [0x556a79, 0x55706e, 0xafb3b1, 0x85564a, 0x6a767f, 0x5e696b];
const TANK = [0x979ea3, 0xb5b8b8, 0x505f6c, 0xc6c6c1];
const GRILLE = [0xa0a6a6, 0x81878b, 0x4c5653, 0x6b5d56, 0xb3b6b9];
const SHUTTER = [0xe0ded6, 0x99a3ac, 0xc4bba3, 0xc9cecd];
const ARCADE_FLOOR = [0x805f51, 0x7f7b72, 0x967868, 0x827d76];
const SCOOTER = [0xe5e5e2, 0x912d22, 0x2c4264, 0x242426, 0x6c8483, 0xae8a52, 0xa3a9ae, 0xa45935, 0xdbdcdb, 0x44584a];
const FRONTS = ['shopGoods', 'shopFood', 'shopGlass', 'motor', 'shutter', 'shutter', 'shopGoods'];

const pick = (R, a) => a[Math.floor(R() * a.length)];
const mul = (hex, k) => { const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255; return (Math.round(r * k) << 16) | (Math.round(g * k) << 8) | Math.round(b * k); };

/**
 * One building in a local frame: centre (x, z), rotation ry, width w (local x, along the street),
 * depth d (local z), front = local +z (towards the road). Returns its world footprint.
 */
export function house(B, R, p) {
  const { x, z, ry, w, d, floors } = p;
  const G = p.G ?? 4, A = p.arcade || 0;
  const T = frame(x, 0, z, ry);
  const wall = p.wall ?? pick(R, WALLS), wallDk = mul(wall, 0.9);
  const U = floors * FLOOR, top = Y0 + G + U;
  const nbW = Math.max(1, Math.round(w / 3.2)), nbD = Math.max(1, Math.round(d / 3.2));
  const u0 = Math.floor(R() * 251), v0 = Math.floor(R() * 251), office = floors >= 9;
  const fac = (n, k) => ({ geo: office ? B.office : B.facade, uv: [(u0 + k * 7) / BAYS, v0 / BAYS, (u0 + k * 7 + n) / BAYS, (v0 + floors) / BAYS], col: wall });
  const blank = { col: wallDk };
  let c = T(0, Y0 + G + U / 2, 0);
  box(B.solid, c[0], c[1], c[2], w, U, d, wallDk, ry, {
    pz: fac(nbW, 0), nz: fac(nbW, 1), px: p.blankSides && p.sideWin !== 'px' ? blank : fac(nbD, 2), nx: p.blankSides && p.sideWin !== 'nx' ? blank : fac(nbD, 3),
    py: { col: ROOF }, ny: A ? { col: 0x99938c } : false,
  });
  // Stacked projecting slabs and deep jambs on the street facade.
  const fin = mul(wall, .7), faceZ = d / 2;
  for (let j = 0; j <= nbW; j++) {
    if (j && j < nbW && (j % 2 || u0 % 3 === 0)) continue;
    const lx = (j / nbW - .5) * (w - .25);
    box(B.solid, ...T(lx, Y0 + G + U / 2, faceZ + .1), office ? .17 : .24, U, .27, wall, ry,
      { nz: false, py: false, ny: false, px: { col: fin }, nx: { col: fin } });
  }
  if (!office) {
    const depth = [.28, .5, .74][v0 % 3];
    for (let f = 1; f <= floors; f++) {
      box(B.solid, ...T(0, Y0 + G + f * FLOOR, faceZ + depth / 2), w, .14, depth, wallDk, ry,
        { nz: false, ny: { col: fin }, py: { col: 0x747879 } });
    }
    // Painted rainwater pipe follows the party wall down to the arcade.
    box(B.solid, ...T(w / 2 - .35, Y0 + G + U / 2, faceZ + .08), .095, U, .14, 0x5a5c59, ry,
      { nz: false, py: false, ny: false });
  }

  /* ground floor: shopfront bays (+ arcade) */
  const store = p.store;
  const lzF = d / 2 - A;
  c = T(0, Y0 + G / 2, -A / 2);
  const storeSide = store && p.storeSide ? { geo: B.detail, uv: B.d.store, col: 0xffffff } : undefined;
  box(B.solid, c[0], c[1], c[2], w, G, d - A, fin, ry, { py: false, ny: false, [p.storeSide || 'none']: storeSide });
  const nb = Math.max(1, Math.round(w / 3.4)), bw = w / nb;
  for (let j = 0; j < nb; j++) {
    const kind = store ? 'store' : pick(R, FRONTS);
    const lx0 = -w / 2 + j * bw + (store ? 0.06 : 0.14), lx1 = -w / 2 + (j + 1) * bw - (store ? 0.06 : 0.14), y1 = Y0 + G - (store ? 0.2 : 0.4);
    const tint = kind === 'shutter' ? pick(R, SHUTTER) : 0xffffff;
    const panel = office ? (j === Math.floor(nb / 2) ? B.d.entry : B.d.lobby) : B.d[kind];
    B.detail.quad(T(lx0, Y0, lzF + .045), T(lx1, Y0, lzF + .045), T(lx1, y1, lzF + .045), T(lx0, y1, lzF + .045), panel, office ? 0xffffff : tint);
    if (j) box(B.solid, ...T(lx0 - .13, Y0 + G / 2, lzF + .11), .24, G, .25, 0x464c4e, ry,
      { py: false, ny: false, nz: false });
  }
  // End units turn the shop windows around the corner. Keep the passage open under the arcade.
  for (const side of [-1, 1]) {
    if (store || (p.blankSides && p.sideWin !== (side > 0 ? 'px' : 'nx'))) continue;
    const bays = Math.max(1, Math.round((d - A) / 4.2));
    const end = (u, y) => T(side * (w / 2 + .04), y, -A / 2 - u * side);
    for (let i = 0; i < bays; i++) {
      const a = (d - A) * (i / bays - .5) + .2, b = (d - A) * ((i + 1) / bays - .5) - .2;
      const panel = office ? B.d.lobby : i % 3 === 1 ? B.d.shutter : B.d.shopGlass;
      B.detail.quad(end(a, Y0), end(b, Y0), end(b, G - .22), end(a, G - .22), panel);
    }
    const edge = (d - A) / 2;
    B.glow.quad(end(-edge, G), end(edge, G), end(edge, G + .045), end(-edge, G + .045), UV1, [.43, .31, .18]);
  }
  if (p.sign !== false) {
    const canopy = T(0, Y0 + G - .12, d / 2 + .21);
    box(B.solid, ...canopy, w, .22, .49, 0x3b4251, ry, { nz: false });
    const edge = T(0, Y0 + G - .16, d / 2 + .47);
    box(B.glow, ...edge, w - .16, .045, .03, store ? [.28, .72, .55] : [.54, .36, .22], ry,
      { px: false, nx: false, py: false, ny: false, nz: false });
  }
  if (A) {
    const colC = mul(wall, .82);
    const cols = [-w / 2 + 0.35];
    if (p.extraCol) cols.push(w / 2 - 0.35);
    for (const lx of cols) {
      box(B.solid, ...T(lx, Y0 + G / 2, faceZ - .35), .47, G, .57, colC, ry, { py: false, ny: false });
      box(B.solid, ...T(lx, Y0 + .37, faceZ - .35), .55, .74, .65, 0x393e3d, ry, { ny: false });
      box(B.solid, ...T(lx, Y0 + G - .28, faceZ - .35), .58, .56, .68, fin, ry, { py: false });
    }
    c = T(0, Y0 + 0.01, d / 2 - A / 2);
    box(B.solid, c[0], c[1], c[2], w, 0.03, A, pick(R, ARCADE_FLOOR), ry, { pz: false, nz: false, px: false, nx: false, ny: false });
    // parked scooters under the arcade (騎樓停車)
    if (p.scooters !== false && !store) {
      for (let lx = -w / 2 + 1.0; lx < w / 2 - 0.6; lx += 0.82) {
        if (R() < 0.28) continue;
        const q = T(lx, 0, d / 2 - A / 2 - 0.05);
        B.scooter(q[0], q[2], ry + (R() - 0.5) * 0.12, pick(R, SCOOTER));
      }
    }
  }

  /* signboards */
  if (p.sign !== false) {
    if (store) { // one long fascia; the 1024×128 region has the same 8:1 aspect as the 8.8 m × 1.1 m board
      c = T(0, Y0 + G + 0.62, d / 2 + 0.12);
      B.signBox(c[0], c[1], c[2], w - 0.4, (w - 0.4) / 8, 0.22, ry, B.storeSign);
      c = T(0, Y0 + G - 0.08, d / 2 + 0.05); box(B.glow, c[0], c[1], c[2], w - 0.2, 0.1, 0.1, [1.0, 0.62, 0.25], ry);
    } else {
      // shop boards keep the 4:1 texture aspect (at most ±20 % stretch): wide facades carry a row of
      // different shops' boards, one per ~4.7 m, instead of one board smeared across the building
      const usable = w - 0.4, n = Math.max(1, Math.floor((usable + 0.3) / 4.7));
      const slot = usable / n, sw = Math.min(n > 1 ? slot - .5 : usable, 4.4), sh = Math.min(.92, sw / 4);
      for (let i = 0; i < n; i++) {
        const reg = B.hSign(...pick(R, B.shops));
        if (office) continue;
        c = T(-usable / 2 + slot * (i + .5), Y0 + G + .48, d / 2 + .15);
        B.signBox(...c, sw, sh, .23, ry, reg);
      }
    }
  }
  if (floors >= 2 && R() < (p.vsign ?? 0.7)) {
    const side = R() < .5 ? 1 : -1, lx = side * (w / 2 - .55), lz = d / 2 + .79;
    const yb = Y0 + G + 1.45, n = Math.max(1, Math.min(3, Math.floor((top - .6 - yb) / 2.55)));
    const count = office ? 0 : Math.min(n, u0 % 3 === 0 ? 2 : 1), seg = 2.05 + .13 * (v0 % 5);
    for (let i = 0; i < n; i++) {
      const [name, bg, fg] = pick(R, B.shops);
      if (i >= count) continue;
      c = T(lx, yb + seg * (i + 0.5), lz);
      B.signBox(...c, .18, seg - .1, seg * .36, ry, B.vSign(name, bg, fg), 'sides');
    }
    if (count) for (const yy of [yb + .3, yb + seg * count - .3]) {
      box(B.solid, ...T(lx, yy, faceZ + .25), .077, .077, .52, 0x51555a, ry);
    }
  }

  /* 鐵窗 iron window cages */
  const grille = p.grille ?? 0;
  if (grille > 0) {
    const gcol = pick(R, GRILLE), bww = w / nbW, gf = { uv: B.d.grille, col: gcol };
    for (let f = p.sign === false ? 0 : 1; f < floors; f++) for (let j = 0; j < nbW; j++) {
      if (R() > grille) continue;
      const gw = bww * 0.62 + 0.3, gh = FLOOR * 0.56 + 0.25, gd = 0.42;
      c = T(-w / 2 + (j + 0.5) * bww, Y0 + G + (f + 0.53) * FLOOR, d / 2 + gd / 2);
      box(B.detail, c[0], c[1], c[2], gw, gh, gd, gcol, ry, { pz: gf, px: gf, nx: gf, ny: gf, nz: false, py: { geo: B.solid, col: 0x9aa3ad } });
    }
  }
  /* wall AC units */
  if (!p.blankSides) {
    for (let k = 0; k < 3; k++) {
      if (R() < 0.4) continue;
      const s = R() < 0.5 ? 1 : -1, f = Math.floor(R() * floors);
      c = T(s * (w / 2 + 0.3), Y0 + G + f * FLOOR + 1.0, (R() - 0.5) * (d - 3));
      if (!office) box(B.solid, ...c, .59, .62, .95, 0xb6b7b4, ry,
        { [s > 0 ? 'px' : 'nx']: { geo: B.detail, uv: B.d.ac, col: 0xffffff } });
    }
  }

  /* roof: parapet, water tower, rooftop addition, AC */
  const par = (lx, lz, ww, dd) => { const q = T(lx, top + 0.35, lz); box(B.solid, q[0], q[1], q[2], ww, 0.7, dd, wall, ry, { ny: false }); };
  par(0, d / 2 - 0.12, w, 0.24); par(0, -d / 2 + 0.12, w, 0.24); par(-w / 2 + 0.12, 0, 0.24, d - 0.48); par(w / 2 - 0.12, 0, 0.24, d - 0.48);
  if (R() < (p.tank ?? 0.7)) {
    const tanks = R() < 0.3 ? 2 : 1;
    for (let k = 0; k < tanks; k++) {
      const q = T(w / 2 - 1.5 - k * 2.2, 0, d / 2 - 1.6 - R() * Math.max(0, d / 2 - 2.5));
      const col = pick(R, TANK);
      box(B.solid, q[0], top + 0.45, q[2], 1.7, 0.9, 1.7, 0x7a7f87, ry);
      cyl(B.solid, q[0], top + 0.9, q[2], 0.95, 0.95, 1.7, 10, col, { caps: false });
      cyl(B.solid, q[0], top + 2.6, q[2], 0.25, 0.95, 0.3, 10, mul(col, 0.92), { caps: 'top' });
    }
  }
  if (p.addition ?? (floors <= 7 && R() < 0.4)) {
    const aw = w * 0.55, ad = d * 0.5, q = T(-w * 0.18, top + 1.3, -d * 0.15), sc = pick(R, SHEET), f = { uv: B.d.corrugated, col: sc };
    box(B.detail, q[0], q[1], q[2], aw, 2.6, ad, sc, ry, { pz: f, nz: f, px: f, nx: f, py: false, ny: false });
    hipRoof(B.solid, q[0], top + 2.6, q[2], aw, ad, 0.5, mul(sc, 0.8), 0.35, ry);
    hull(B.outline, q[0], q[1], q[2], aw, 2.6, ad, 0.06, ry);
  } else if (R() < 0.5) {
    const q = T((R() - 0.5) * (w - 3), 0, (R() - 0.5) * (d - 3));
    box(B.solid, q[0], top + 0.4, q[2], 1.2, 0.8, 0.9, 0xe2e5e8, ry);
  }
  if (p.crown) { // lit crown on tall towers
    for (const [lx, lz, ww, dd] of [[0, d / 2 + 0.02, w, 0.04], [0, -d / 2 - 0.02, w, 0.04], [w / 2 + 0.02, 0, 0.04, d], [-w / 2 - 0.02, 0, 0.04, d]]) {
      const q = T(lx, top - .5, lz); box(B.glow, ...q, ww, .14, dd, [.58, .47, .32], ry);
    }
  }

  if (A) { // the open arcade must stay outside the hull, or the hull's inner faces show as dark slabs between the shops
    c = T(0, Y0 + G + U / 2, 0); hull(B.outline, c[0], c[1], c[2], w, U, d, 0.14, ry);
    c = T(0, Y0 + G / 2, -A / 2); hull(B.outline, c[0], c[1], c[2], w, G, d - A, 0.1, ry);
    c = T(0, Y0 + G - 0.06, d / 2 - A / 2); box(B.glow, c[0], c[1], c[2], Math.min(2.4, w * 0.4), 0.07, 0.24, [1.5, 1.36, 1.05], ry, { py: false }); // arcade lamp
  } else { c = T(0, (Y0 + top) / 2, 0); hull(B.outline, c[0], c[1], c[2], w, top - Y0, d, 0.14, ry); }
  const pts = [T(-w / 2, 0, -d / 2), T(w / 2, 0, -d / 2), T(w / 2, 0, d / 2), T(-w / 2, 0, d / 2)];
  return { x0: Math.min(...pts.map(q => q[0])), x1: Math.max(...pts.map(q => q[0])), z0: Math.min(...pts.map(q => q[2])), z1: Math.max(...pts.map(q => q[2])), top };
}

/** regular lot building (apartment / 大樓) facing a road */
export function lotBuilding(B, R, colliders, cx, cz, w, d, h, face) {
  const ry = Math.atan2(face[0], face[1]);
  const across = face[0] !== 0 ? d : w, deep = face[0] !== 0 ? w : d;
  const W = Math.max(2, Math.round(across / 3.2)) * 3.2;
  const floors = Math.max(2, Math.round((h - 4) / FLOOR));
  const tall = floors >= 9;
  const f = house(B, R, {
    x: cx, z: cz, ry, w: W, d: deep, floors, wall: tall ? pick(R, TALL_WALLS) : undefined,
    grille: tall ? 0 : 0.3 + R() * 0.25, tank: tall ? 0.35 : 0.8, vsign: tall ? 0.45 : 0.8, crown: tall && R() < 0.7,
    addition: !tall && R() < 0.42,
  });
  colliders.boxes.push({ x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1, kind: 'building' });
  return f;
}

/**
 * 騎樓 shophouse row along a horizontal street. Houses span x0..x1, fronts on z = zFront.
 * dir = +1 when the fronts face +z (row lies on the north side of the street).
 */
export function arcadeRow(B, R, colliders, { x0, x1, zFront, dir, store = null }) {
  const ry = dir > 0 ? 0 : Math.PI;
  const list = [];
  let u = x0;
  while (x1 - u > 4) {
    let w = 4.8 + R() * 2.6;
    if (store && list.length === 0 && store === 'west') w = 9.2;
    if (x1 - u - w < 4.4) w = x1 - u;
    list.push([u, w]); u += w;
  }
  if (store === 'east') { const l = list[list.length - 1]; if (l[1] < 8) { const p = list[list.length - 2]; p[1] -= 9 - l[1]; l[0] = p[0] + p[1]; l[1] = 9; } }
  let maxD = 0;
  list.forEach(([u0, w], k) => {
    const d = 13 + R() * 3; maxD = Math.max(maxD, d);
    const isStore = (store === 'west' && k === 0) || (store === 'east' && k === list.length - 1);
    const floors = isStore ? 3 : 2 + Math.floor(R() * 3) + (R() < 0.18 ? 2 : 0);
    // with ry = π the local −x edge is the east edge, so the extra end column goes on the first (west) house
    const extraCol = dir > 0 ? k === list.length - 1 : k === 0;
    // the exposed end walls of the row get windows (local −x is west when dir > 0, east when dir < 0)
    const sideWin = k === 0 ? (dir > 0 ? 'nx' : 'px') : k === list.length - 1 ? (dir > 0 ? 'px' : 'nx') : null;
    const sideOut = (store === 'west' && k === 0) ? (dir > 0 ? 'nx' : 'px') : (store === 'east' && k === list.length - 1) ? (dir > 0 ? 'px' : 'nx') : null;
    house(B, R, {
      x: u0 + w / 2, z: zFront - dir * d / 2, ry, w, d, floors, arcade: 3, blankSides: true, sideWin, extraCol,
      grille: isStore ? 0 : 0.45, tank: 0.85, vsign: isStore ? 0 : 0.85, store: isStore, storeSide: sideOut, addition: !isStore && R() < 0.45,
    });
    if (isStore) {
      // scooters parked in front of the store, in the arcade
      const T = frame(u0 + w / 2, 0, zFront - dir * d / 2, ry);
      for (let lx = -w / 2 + 1.2; lx < w / 2 - 0.8; lx += 0.85) if (R() < 0.6) { const q = T(lx, 0, d / 2 - 1.55); B.scooter(q[0], q[2], ry, pick(R, SCOOTER)); }
    }
  });
  const za = zFront, zb = zFront - dir * maxD;
  colliders.boxes.push({ x0, x1, z0: Math.min(za, zb), z1: Math.max(za, zb), kind: 'building' });
}

/** 檳榔攤: glass kiosk with neon trim and a tall vertical neon sign, facing ry */
export function betel(B, R, colliders, x, z, ry) {
  const T = frame(x, 0, z, ry);
  let c = T(0, Y0 + 1.5, 0);
  box(B.solid, c[0], c[1], c[2], 5, 3, 4, 0xfff5e6, ry, { pz: { geo: B.detail, uv: B.d.shopGlass, col: 0xffffff } });
  hull(B.outline, c[0], c[1], c[2], 5, 3, 4, 0.1, ry);
  c = T(0, Y0 + 3.12, 0.2); box(B.solid, c[0], c[1], c[2], 5.8, 0.24, 4.8, 0x713f36, ry);
  const neon = [[.85, .18, .24], [.16, .75, .45], [.2, .47, .95]];
  neon.forEach((col, k) => { c = T(0, Y0 + 2.55 + k * 0.17, 2.06); box(B.glow, c[0], c[1], c[2], 4.9, 0.08, 0.08, col, ry); });
  for (const s of [-1, 1]) { c = T(s * 2.48, Y0 + 1.5, 2.06); box(B.glow, c[0], c[1], c[2], 0.08, 2.9, 0.08, neon[0], ry); }
  c = T(0, Y0 + 3.75, 2.25);
  B.signBox(c[0], c[1], c[2], 5.2, 1.0, 0.16, ry, B.betelSign);
  // tall vertical neon tower sign
  const px = T(2.9, 0, 2.3);
  box(B.solid, px[0], 3.2, px[2], 0.16, 6.4, 0.16, 0x6b7078, ry);
  c = T(2.9, 5.2, 2.3);
  B.signBox(c[0], c[1], c[2], 0.3, 3.4, 1.15, ry, B.betelV, 'sides');
  for (const s of [-1, 1]) { c = T(2.9, 5.2, 2.3 + s * 0.6); box(B.glow, c[0], c[1], c[2], 0.34, 3.5, 0.06, neon[1], ry); }
  colliders.boxes.push({ x0: x - 2.6, x1: x + 2.6, z0: z - 2.6, z1: z + 2.6, kind: 'building' });
  colliders.circles.push({ x: px[0], z: px[2], r: 0.25, kind: 'pole' });
}

/** 號誌塔 (Signal Tower): a slim white tower whose observation deck is ringed like a giant traffic light */
export function signalTower(B, colliders, trees, cx, cz, size = 52) {
  // plaza
  box(B.solid, cx, 0.215, cz, size, 0.03, size, 0xdfe4ea, 0, { pz: false, nz: false, px: false, nx: false, ny: false });
  for (const [s, col] of [[40, 0xc9d2dc], [30, 0xe9edf2], [22, 0xb7c3cf]]) box(B.solid, cx, 0.225 + (40 - s) * 0.0004, cz, s, 0.03, s, col, Math.PI / 4 * (s === 30 ? 1 : 0), { pz: false, nz: false, px: false, nx: false, ny: false });
  const t1 = size / 2 - 7, t2 = size / 2 - 5;
  for (const [dx, dz] of [[-t1, -t1], [t1, -t1], [-t1, t1], [t1, t1], [0, -t2], [0, t2], [-t2, 0], [t2, 0]]) trees.push([cx + dx, cz + dz, 0.95]);
  if (size > 60) for (const s of [-1, 1]) for (const q of [-1, 1]) trees.push([cx + s * t1, cz + q * t1 / 2, 0.85], [cx + s * t1 / 2, cz + q * t1, 0.85]); // a bigger plaza gets a fuller ring
  // podium
  box(B.solid, cx, Y0 + 3, cz, 18, 6, 18, 0xf2f4f7, 0, { py: { col: 0xb7c3cf } });
  hull(B.outline, cx, Y0 + 3, cz, 18, 6, 18, 0.14);
  for (const s of [-1, 1]) {
    box(B.detail, cx, Y0 + 2.3, cz + s * 9.03, 14, 3.6, 0.05, 0xffffff, 0, { pz: { uv: B.d.shopGlass }, nz: { uv: B.d.shopGlass }, px: false, nx: false, py: false, ny: false });
    box(B.detail, cx + s * 9.03, Y0 + 2.3, cz, 0.05, 3.6, 14, 0xffffff, 0, { px: { uv: B.d.shopGlass }, nx: { uv: B.d.shopGlass }, pz: false, nz: false, py: false, ny: false });
  }
  colliders.boxes.push({ x0: cx - 9, x1: cx + 9, z0: cz - 9, z1: cz + 9, kind: 'building' });
  B.signBox(cx, 7.0, cz + 9.2, 9, 1.9, 0.3, 0, B.towerSign);
  B.signBox(cx, 7.0, cz - 9.2, 9, 1.9, 0.3, Math.PI, B.towerSign);
  // base + shaft, with thin blue rings every 10 m
  const W = 0xf6f8fb;
  cyl(B.solidNS, cx, 6.2, cz, 4.4, 7.4, 12, 8, 0xe6ebf1);
  cyl(B.solidNS, cx, 18.2, cz, 2.6, 3.7, 54, 12, W);
  for (let y = 26; y <= 66; y += 10) {
    const r = 3.7 - (y - 18.2) / 54 * 1.1 + 0.18;
    cyl(B.solidNS, cx, y, cz, r, r, 0.45, 12, 0x1e5bd8, { caps: false });
  }
  // the deck: a dark housing ringed by green / amber / red lamp bands, each under a visor (罩簷)
  const yb = 73, H = 18, Rd = 9.5, HOUSING = 0x26303f;
  cyl(B.solidNS, cx, yb - 2.2, cz, Rd, 3.2, 2.2, 16, HOUSING, { caps: 'both' });
  cyl(B.solidNS, cx, yb, cz, Rd, Rd, H, 16, HOUSING, { caps: false });
  cyl(B.solidNS, cx, yb + H, cz, 2.4, Rd, 2.0, 16, HOUSING);
  // under the bloom threshold by day (glow material ×0.9), blooming at night (×2.6)
  const bands = [[yb + 1.6, [0.08, 1.15, 0.55]], [yb + 7.4, [1.4, 0.92, 0.1]], [yb + 13.2, [1.3, 0.1, 0.07]]];
  for (const [y, col] of bands) {
    cyl(B.glow, cx, y, cz, Rd + 0.08, Rd + 0.08, 3.3, 16, col, { caps: false });
    cyl(B.solidNS, cx, y + 3.4, cz, Rd + 1.1, Rd + 0.1, 0.5, 16, HOUSING, { caps: 'both' });  // visor
  }
  // upper shaft + spire + aviation light
  cyl(B.solidNS, cx, yb + H + 1.4, cz, 1.1, 1.8, 20, 10, W);
  cyl(B.solidNS, cx, yb + H + 21.4, cz, 0, 0.7, 15, 8, 0xd9d2c4);
  box(B.glow, cx, yb + H + 37, cz, 0.8, 0.8, 0.8, [3, 0.35, 0.25]);
  return { x: cx, z: cz, top: yb + H + 37 };
}
