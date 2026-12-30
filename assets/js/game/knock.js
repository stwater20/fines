// Knockable street furniture: cones, sign posts, street lamps, small street trees, parked scooters and
// lantern posts tip over (or fly) when a car hits them fast enough, instead of stopping the car dead.
// Merged-batch props are moved by rewriting their captured vertex ranges; instanced props by rewriting
// their instance matrices. After a while, once the player is far away, every prop is put back.
import * as THREE from 'three';

// mass: how much the car slows (fraction of speed kept = slow); min: impact speed (m/s) below which the
// prop is solid; light: flies and tumbles instead of hinging over at its base; lift: radius that keeps a
// lying prop on the ground; debris: chip colour.
const KIND = {
  stool:   { min: .6, slow: .98, light: true, h: .6, lift: .23, debris: 0xc7986a, n: 4 },
  board:   { min: 1, slow: .94, light: true, h: 1.5, lift: .22, debris: 0xbc8054, n: 7 },
  planter: { min: 2, slow: .90, h: 1.2, lift: .34, debris: 0x73a555, n: 14, slide:.58 },
  table:   { min: 2.5, slow: .85, h: 2.8, lift: .65, debris: 0xffdf9e, n: 11, slide:.5 },
  cart:    { min: 4, slow: .71, h: 3.35, lift: .91, debris: 0xf8c571, n: 14, slide:.54 },
  rail:    { min: 6, slow: .66, h: 1, lift: .15, debris: 0xb5c7d7, n: 12, slide:.32 },
  stall:   { min: 7, slow: .51, h: 3.7, lift: 0, debris: 0xc68a60, n: 26, fold:true, slide:.08 },
  mature:  { min: 9, slow: .44, h: 7.6, lift: .17, debris: 0x518752, n: 16, lim:.94 },
  cone:    { min: 0,   slow: 0.985, light: true,  h: 0.8, lift: 0.28, debris: 0xff7a2f, n: 4 },
  scooter: { min: 2.2, slow: 0.86,  light: false, h: 1.1, lift: 0.32, debris: 0xd8d8d8, n: 7, slide: 0.7 },
  pole:    { min: 3,   slow: 0.84,  light: false, h: 2.6, lift: 0.08, debris: 0x9aa3b8, n: 6 },
  post:    { min: 3,   slow: 0.8,   light: false, h: 8.6, lift: 0.12, debris: 0x7a2418, n: 6 },
  lamp:    { min: 3.5, slow: 0.74,  light: false, h: 6.2, lift: 0.14, debris: 0xb9c2d0, n: 8, glass: true },
  tree:    { min: 4.5, slow: 0.62,  light: false, h: 4.5, lift: 0.1,  debris: 0x5fbf6a, n: 12, lim: 0.95 }, // leans on its canopy
};
export const HEAVY = new Set(['pole', 'post', 'lamp', 'tree', 'mature', 'cart', 'rail', 'stall']);

const M = new THREE.Matrix4(), Rm = new THREE.Matrix4(), Ta = new THREE.Matrix4(), Tb = new THREE.Matrix4();
const V = new THREE.Vector3(), AX = new THREE.Vector3(), Nm = new THREE.Matrix3();

export class Knock {
  constructor(scene, colliders, props, { onKnock = () => {} } = {}) {
    this.colliders = colliders;
    this.props = props;
    this.active = [];
    this.onKnock = onKnock;
    this.count = 0;
    // flying chips
    const geo = new THREE.BoxGeometry(0.2, 0.12, 0.2);
    this.chips = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), 96);
    this.chips.frustumCulled = false;
    this.chips.count = 0;
    scene.add(this.chips);
    this.chipList = [];
    this.chipCol = new THREE.Color();
  }

  /** a moving body o (x, z and vx/vz or h/v) overlaps prop. true = knocked (the caller should not push o out) */
  hit(prop, o, nx, nz) {
    if (prop.down) return true;
    const K = KIND[prop.kind] || KIND.pole;
    const vx = o.vx ?? Math.sin(o.h) * (o.v || 0), vz = o.vz ?? Math.cos(o.h) * (o.v || 0);
    const speed = Math.hypot(vx, vz);
    if (speed < K.min) return false;
    // push direction: mostly along the car's motion, partly away from the car's centre (glancing blows)
    let dx = vx / (speed || 1) * 0.65 - nx * 0.35, dz = vz / (speed || 1) * 0.65 - nz * 0.35;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    // never fall into a building: pick the nearest free direction, or lean against the wall
    const fall = this.fallDir(prop, dx, dz, K);
    dx = fall.dx; dz = fall.dz;
    const s = {
      prop, K, dx, dz, th: 0, t: 0, ox: 0, oy: 0, oz: 0, lim: fall.lim,
      w: K.light ? speed * (1.2 + Math.random() * 0.6) : Math.min(3.2, 0.5 + speed * 0.12),
      vx: dx * speed * (K.light ? 0.95 : (K.slide || 0.32)), vz: dz * speed * (K.light ? 0.95 : (K.slide || 0.32)),
      vy: K.light ? 2.5 + speed * 0.28 : 0,
    };
    AX.set(dz, 0, -dx); // tips the top towards (dx, dz)
    s.axis = AX.clone();
    prop.down = true;
    prop.state = s;
    // remember the untouched geometry / matrices for the reset
    if (!prop.orig) {
      prop.orig = prop.parts.map(({ geo, v0, v1 }) => {
        const m = geo.built, pa = m.geometry.attributes.position, na = m.geometry.attributes.normal;
        return { attrP: pa, attrN: na, v0, v1, p: pa.array.slice(v0 * 3, v1 * 3), n: na.array.slice(v0 * 3, v1 * 3) };
      });
      prop.base = prop.inst.map(({ im, n }) => { const b = new THREE.Matrix4(); im.getMatrixAt(n, b); return b; });
    }
    const list = prop.box ? this.colliders.boxes : this.colliders.circles;
    const i = list.indexOf(prop.collider);
    if (i >= 0) list.splice(i, 1);
    this.active.push(s);
    this.count++;
    this.spray(prop.x + dx * 0.3, 0.5 + Math.min(1.2, K.h * 0.2), prop.z + dz * 0.3, dx * speed * 0.5, dz * speed * 0.5, K.debris, K.n);
    if (K.glass) this.spray(prop.x + dx * K.h * 0.2, K.h * 0.7, prop.z + dz * K.h * 0.2, dx * 3, dz * 3, 0xfff2c4, 5);
    this.onKnock(prop, speed, K, o);
    return true;
  }

  // Pressure only affects nearby props, never people or the score. An
  // outward impulse uses the same physics and restoration as a direct hit.
  blast(x, z) {
    for (const prop of this.props) {
      if (prop.down) continue;
      const dx = prop.x - x, dz = prop.z - z;
      if (Math.abs(dx)>9 || Math.abs(dz)>9) continue;
      const d = Math.hypot(dx, dz), gap = d - prop.r;
      if (gap >= 6 || this.colliders.boxes.some(b => b.kind === 'building' &&
        (x+prop.x)/2 > b.x0 && (x+prop.x)/2 < b.x1 && (z+prop.z)/2 > b.z0 && (z+prop.z)/2 < b.z1)) continue;
      const impulse = Math.min(15, (6-gap)*2.65) / (d || 1);
      this.hit(prop, {vx: dx*impulse, vz: dz*impulse}, -dx/(d || 1), -dz/(d || 1));
    }
  }

  slowFactor(prop) { return (KIND[prop.kind] || KIND.pole).slow; }

  spray(x, y, z, bvx, bvz, col, n) {
    for (let k = 0; k < n; k++) {
      if (this.chipList.length >= 96) this.chipList.shift();
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
      this.chipList.push({
        x, y, z, vx: bvx * (0.3 + Math.random() * 0.6) + Math.cos(a) * sp, vy: 2.5 + Math.random() * 4, vz: bvz * (0.3 + Math.random() * 0.6) + Math.sin(a) * sp,
        rx: Math.random() * 6, ry: Math.random() * 6, life: 1.4 + Math.random() * 0.8, col, s: 0.6 + Math.random() * 0.8,
      });
    }
  }

  apply(s) {
    const { prop, K } = s;
    const lift = K.lift * Math.min(1, Math.abs(Math.sin(s.th)));
    Ta.makeTranslation(prop.x + s.ox, s.oy + lift, prop.z + s.oz);
    if (K.fold) {
      // Buckle the stall frame in the direction of impact; keep the feet
      // planted while the roof falls, bringing the signs down with it.
      const f = 1 - Math.max(0, Math.cos(s.th));
      Rm.set(1, s.dx*.43*f, 0, 0, 0, 1-.967*f, 0, 0, 0, s.dz*.43*f, 1, 0, 0, 0, 0, 1);
    } else Rm.makeRotationAxis(s.axis, s.th);
    Tb.makeTranslation(-prop.x, 0, -prop.z);
    M.multiplyMatrices(Ta, Rm).multiply(Tb);
    Nm.getNormalMatrix(Rm);
    for (const o of prop.orig) {
      const P = o.attrP.array, N = o.attrN.array, cnt = o.v1 - o.v0;
      for (let k = 0; k < cnt; k++) {
        V.set(o.p[k * 3], o.p[k * 3 + 1], o.p[k * 3 + 2]).applyMatrix4(M);
        P[(o.v0 + k) * 3] = V.x; P[(o.v0 + k) * 3 + 1] = V.y; P[(o.v0 + k) * 3 + 2] = V.z;
        V.set(o.n[k * 3], o.n[k * 3 + 1], o.n[k * 3 + 2]).applyMatrix3(Nm);
        N[(o.v0 + k) * 3] = V.x; N[(o.v0 + k) * 3 + 1] = V.y; N[(o.v0 + k) * 3 + 2] = V.z;
      }
      o.attrP.addUpdateRange(o.v0 * 3, cnt * 3); o.attrP.needsUpdate = true;
      o.attrN.addUpdateRange(o.v0 * 3, cnt * 3); o.attrN.needsUpdate = true;
    }
    prop.inst.forEach(({ im, n }, k) => { im.setMatrixAt(n, Ta.multiplyMatrices(M, prop.base[k])); im.instanceMatrix.needsUpdate = true; });
  }

  restore(prop) {
    for (const o of prop.orig) {
      o.attrP.array.set(o.p, o.v0 * 3); o.attrN.array.set(o.n, o.v0 * 3);
      o.attrP.addUpdateRange(o.v0 * 3, o.p.length); o.attrP.needsUpdate = true;
      o.attrN.addUpdateRange(o.v0 * 3, o.n.length); o.attrN.needsUpdate = true;
    }
    prop.inst.forEach(({ im, n }, k) => { im.setMatrixAt(n, prop.base[k]); im.instanceMatrix.needsUpdate = true; });
    prop.down = false; prop.state = null;
    (prop.box ? this.colliders.boxes : this.colliders.circles).push(prop.collider);
  }

  /** is (x, z) inside a building footprint (grown by m)? */
  blocked(x, z, m = 0.3, near = this.colliders.boxes) {
    for (const b of near) {
      if (b.kind !== 'building') continue;
      if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return true;
    }
    for (const c of this.colliders.circles) {
      if (c.kind !== 'building') continue;
      const r = c.r + m;
      if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < r * r) return true;
    }
    return false;
  }

  /** the fall direction closest to (dx, dz) whose whole length is clear of buildings, else the clearest
   *  one with a lean limit so the top rests against the wall instead of passing through it */
  fallDir(prop, dx, dz, K) {
    const reach = K.light || K.fold ? 0 : K.h + (prop.kind === 'tree' ? 0.6 : 0.2);
    if (!reach) return { dx, dz, lim: undefined };
    const R = reach + 1;
    const near = this.colliders.boxes.filter((b) => b.kind === 'building' &&
      prop.x > b.x0 - R && prop.x < b.x1 + R && prop.z > b.z0 - R && prop.z < b.z1 + R);
    const free = (ux, uz) => {
      for (let d = 0.5; d <= reach + 1e-6; d += 0.5) if (this.blocked(prop.x + ux * d, prop.z + uz * d, 0.3, near)) return d - 0.5;
      return reach;
    };
    let best = { dx, dz, f: -1 };
    for (const deg of [0, 25, -25, 50, -50, 80, -80, 115, -115, 150, -150, 180]) {
      const a = deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
      const ux = dx * c - dz * sn, uz = dx * sn + dz * c;
      const f = free(ux, uz);
      if (f >= reach) return { dx: ux, dz: uz, lim: undefined };
      if (f > best.f) best = { dx: ux, dz: uz, f };
    }
    return { dx: best.dx, dz: best.dz, lim: Math.max(0.15, Math.asin(Math.min(1, best.f / reach))) };
  }

  update(dt, player) {
    if (!dt) return;
    const LIM = Math.PI / 2 - 0.05;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i], K = s.K;
      s.t += dt;
      if (!s.rest) {
        if (K.light) {
          s.vy -= 22 * dt; s.oy += s.vy * dt;
          if (s.oy <= 0) {
            s.oy = 0;
            if (s.vy < -2) { s.vy *= -0.32; s.w *= 0.6; } else s.vy = 0;
            const f = Math.exp(-5 * dt); s.vx *= f; s.vz *= f;
          }
          s.th += s.w * dt;
          if (s.oy === 0 && s.vy === 0) { // grounded: roll onto a side and stop
            const tgt = Math.round((s.th - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
            s.th += (tgt - s.th) * Math.min(1, dt * 8); s.w *= Math.exp(-8 * dt);
          }
        } else {
          s.w += (3 * 9.8 / (2 * K.h)) * Math.sin(Math.max(0.08, s.th)) * dt;
          s.th += s.w * dt;
          const lim = Math.min(s.lim ?? LIM, K.lim ?? LIM);
          if (s.th >= lim) { s.th = lim; s.w = s.w > 1.4 ? -s.w * 0.18 : 0; }
          const f = Math.exp(-(s.th >= lim - 0.01 ? 6 : 1.5) * dt); s.vx *= f; s.vz *= f;
        }
        const nx = s.ox + s.vx * dt, nz = s.oz + s.vz * dt;
        if (this.blocked(s.prop.x + nx, s.prop.z + nz, 0.35)) { s.vx = 0; s.vz = 0; } // slid into a wall: stop there
        else { s.ox = nx; s.oz = nz; }
        this.apply(s);
        if (s.t > 1 && Math.abs(s.w) < 0.02 && Math.hypot(s.vx, s.vz) < 0.05 && s.oy === 0) s.rest = true;
      }
      // put it back once it has lain a while and the player is far away
      if (s.t > 40 && Math.hypot(player.x - s.prop.x, player.z - s.prop.z) > 90) {
        this.restore(s.prop);
        this.active.splice(i, 1);
      }
    }
    // chips
    const L = this.chipList, im = this.chips;
    for (let i = L.length - 1; i >= 0; i--) {
      const c = L[i];
      c.life -= dt;
      if (c.life <= 0) { L.splice(i, 1); continue; }
      c.vy -= 20 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += dt * 9; c.ry += dt * 7;
      if (c.y < 0.06) { c.y = 0.06; c.vy *= -0.3; c.vx *= 0.6; c.vz *= 0.6; }
    }
    im.count = L.length;
    const E = new THREE.Euler();
    L.forEach((c, k) => {
      const sc = c.s * Math.min(1, c.life * 2);
      M.compose(V.set(c.x, c.y, c.z), new THREE.Quaternion().setFromEuler(E.set(c.rx, c.ry, 0)), new THREE.Vector3(sc, sc, sc));
      im.setMatrixAt(k, M);
      im.setColorAt(k, this.chipCol.set(c.col));
    });
    if (L.length) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }
}
