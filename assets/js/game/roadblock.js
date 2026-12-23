// The night-time breath-test checkpoint as seen in the street: cones, boards, a painted stop box, a lamp balloon,
// a patrol car and two officers (drawn by the traffic fleet). checkpoint.js decides where it is and who gets caught.
import * as THREE from 'three';
import { Geo, box, cyl, hull } from './kit.js';
import { canvasTex, FONT, OUTLINE } from './toon.js';
import { bakedToon, rgb } from './fleet.js';
import { makeCar } from './vehicles.js';
import { BOX, WARN, LANE } from './checkpoint.js';

// local frame of the site: +z along the lane, +x towards the centre line, origin in the middle of the box
const CONES = [...Array.from({ length: 10 }, (_, k) => [LANE - 0.5, -21 + k * 3]), [-2.5, -6.5], [-2.5, 6.5], [-2.5, 9]];
const UNIFORM = { c1: rgb(0x2f62b8), c2: rgb(0x2a2f45), c3: rgb(0x27324f) };

function coneGeometry() {
  const g = new Geo();
  box(g, 0, 0.04, 0, 0.56, 0.08, 0.56, 0xe8581c);
  cyl(g, 0, 0.08, 0, 0.05, 0.22, 0.74, 12, 0xff6a24);
  cyl(g, 0, 0.32, 0, 0.128, 0.168, 0.17, 12, 0xffffff, { caps: false });
  cyl(g, 0, 0.58, 0, 0.082, 0.112, 0.12, 12, 0xffffff, { caps: false });
  return g.build();
}
/** folding board: [title, line 2], black on yellow with a red head */
function board(title, sub, w = 1.15, h = 1.45) {
  const g = new THREE.Group();
  const tex = canvasTex(256, 322, (c) => {
    c.fillStyle = '#f4f1e6'; c.fillRect(0, 0, 256, 322);
    c.fillStyle = '#d9232e'; c.fillRect(10, 10, 236, 186);
    c.fillStyle = '#ffd21f'; c.fillRect(10, 204, 236, 108);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffffff'; c.font = `900 84px ${FONT}`; [...title].length > 2 ? (c.fillText(title.slice(0, 2), 128, 62), c.fillText(title.slice(2), 128, 148)) : c.fillText(title, 128, 106);
    c.fillStyle = '#17203a'; c.font = `900 46px ${FONT}`; c.fillText(sub, 128, 260);
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  face.rotation.y = Math.PI; face.position.set(0, 0.2 + h / 2, -0.04);
  const solid = new Geo(), edge = new Geo();
  box(solid, 0, 0.2 + h / 2, 0, w + 0.08, h + 0.08, 0.05, 0xaeb7c4); hull(edge, 0, 0.2 + h / 2, 0, w + 0.08, h + 0.08, 0.05, 0.03);
  for (const s of [-1, 1]) box(solid, s * w * 0.42, 0.14, 0.12, 0.06, 0.28, 0.34, 0x6d7688);
  g.add(solid.mesh(bakedToon()), edge.mesh(OUTLINE), face);
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.1), new THREE.MeshBasicMaterial()); l.position.set(s * w * 0.36, h + 0.34, 0); g.add(l); (g.userData.lamps ||= []).push(l); }
  return g;
}
const flat = (w, l, color, opacity = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.renderOrder = 1; return m; };

export class Roadblock {
  constructor(scene) {
    const g = this.group = new THREE.Group(); g.visible = false; scene.add(g);
    this.cones = new THREE.InstancedMesh(coneGeometry(), bakedToon(), CONES.length); this.cones.castShadow = true; this.cones.frustumCulled = false; scene.add(this.cones); this.cones.visible = false;
    this.warn = board('前方酒測', '減速慢行'); this.warn.position.set(-(3.2 + 0.6), 0.2, -WARN);
    this.stop = board('停車受檢', '請停框內'); this.stop.position.set(-(3.2 + 0.4), 0.2, BOX + 0.6);
    g.add(this.warn, this.stop);
    // painted box
    this.lines = [];
    for (const [x, z, w, l] of [[-1.95, 0, 0.16, BOX * 2], [1.95, 0, 0.16, BOX * 2], [0, -BOX, 4.06, 0.16], [0, BOX, 4.06, 0.3]]) { const m = flat(w, l, 0xffe03a); m.position.set(x, 0.085, z); g.add(m); this.lines.push(m); }
    this.fill = flat(3.7, BOX * 2 - 0.3, 0xffd21f, 0.16); this.fill.position.y = 0.083; g.add(this.fill);
    // lamp balloon on a mast
    const mast = new Geo(); cyl(mast, 0, 0, 0, 0.04, 0.05, 3.1, 8, 0x8e97a6); for (let k = 0; k < 3; k++) { const a = k * 2.1; box(mast, Math.sin(a) * 0.28, 0.12, Math.cos(a) * 0.28, 0.05, 0.24, 0.6, 0x59627a, a); }
    this.mast = new THREE.Group(); this.mast.add(mast.mesh(bakedToon()));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.75, 1.45) })); bulb.scale.y = 0.82; bulb.position.y = 3.3; this.mast.add(bulb);
    this.mast.position.set(-(3.2 + 1.7), 0.2, 1); g.add(this.mast);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: canvasTex(128, 128, (c) => { const r = c.createRadialGradient(64, 64, 2, 64, 64, 63); r.addColorStop(0, '#8a7c5e'); r.addColorStop(0.45, '#3a3426'); r.addColorStop(1, '#000000'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    })); glow.position.set(-2, 0.26, 1); glow.renderOrder = 2; g.add(glow);
    this.car = makeCar(0xffffff, { police: true }); this.car.position.set(-2.55, 0, 13); g.add(this.car);
    // batons and the tester
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.03, 0.03) });
    this.batons = [0, 1].map(() => { const b = new THREE.Group(), s = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.44, 3, 8), red); s.position.y = 0.26; b.add(s); scene.add(b); b.visible = false; return b; });
    this.tester = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.08), new THREE.MeshBasicMaterial({ color: 0xffd84a })); this.tester.visible = false; scene.add(this.tester);
    this.people = [0, 1].map(() => ({ model: 'officer', x: 0, z: 0, h: 0, y: 0, ...UNIFORM, away: 0 }));
    this.site = null;
  }

  /** local (x, z) → world */
  at(x, z) { const s = this.site, c = Math.cos(s.h), n = Math.sin(s.h); return [s.x + x * c + z * n, s.z - x * n + z * c]; }

  open(site) {
    this.site = site;
    this.group.position.set(site.x, 0, site.z); this.group.rotation.y = site.h; this.group.visible = true;
    this.pieces = CONES.map(([x, z]) => { const [wx, wz] = this.at(x, z); return { x: wx, y: 0.03, z: wz, vx: 0, vy: 0, vz: 0, a: 0, w: 0, ax: 1, az: 0, hit: false }; });
    this.people.forEach((o, k) => { [o.x, o.z] = this.at(k ? -3.7 : 2.05, k ? -15 : 0.6); o.h = site.h + Math.PI; o.y = k ? 0.2 : 0.06; o.away = 0; });
    this.cones.visible = true; this.place();
    const [px, pz] = this.at(this.car.position.x, this.car.position.z); this.parked = { x: px, z: pz, h: site.h, half: 2.16, width: 1.0, r: 1.12, vx: 0, vz: 0 };
  }
  close() { this.site = null; this.group.visible = this.cones.visible = this.tester.visible = false; for (const b of this.batons) b.visible = false; }

  place() {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    this.pieces.forEach((c, k) => this.cones.setMatrixAt(k, M.compose(P.set(c.x, c.y, c.z), Q.setFromAxisAngle(A.set(c.ax, 0, c.az), c.a), S)));
    this.cones.instanceMatrix.needsUpdate = true;
  }

  /** returns the number of cones knocked over this frame */
  update(dt, t, p) {
    const s = this.site; if (!s) return 0;
    const flash = (t * 5 | 0) % 2, b = this.car.userData.beacon; b.red.visible = !!flash; b.blue.visible = !flash;
    for (const q of [this.warn, this.stop]) q.userData.lamps.forEach((l, k) => l.material.color.setRGB(...(k === flash ? [3.2, 0.3, 0.2] : [0.3, 0.06, 0.05])));
    const wait = s.state === 'open', test = s.state === 'test';
    this.fill.material.opacity = wait ? 0.12 + 0.1 * (Math.sin(t * 5) + 1) / 2 : test ? 0.3 : 0.08; this.fill.material.color.setHex(test ? 0x5fe08a : 0xffd21f);
    // cones
    let hits = 0, moved = false;
    const fx = Math.sin(p.h), fz = Math.cos(p.h);
    for (const c of this.pieces) {
      const dx = c.x - p.x, dz = c.z - p.z, along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (!c.hit && p.speed > 0.6 && Math.abs(along) < p.half + 0.2 && Math.abs(side) < p.width + 0.18) {
        const v = p.speed; hits++;
        Object.assign(c, { hit: true, vx: p.vx * 0.9 + (dx - fx * along) * 2.4, vz: p.vz * 0.9 + (dz - fz * along) * 2.4, vy: 1.4 + v * 0.22, w: 3 + v * 0.6, ax: fz, az: -fx });
      }
      if (!c.hit || c.rest) continue;
      moved = true;
      c.vy -= 14 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.w * dt;
      if (c.y < 0.2) { c.y = 0.2; c.vy = Math.abs(c.vy) * 0.3; c.vx *= 0.7; c.vz *= 0.7; c.w *= 0.6; if (Math.hypot(c.vx, c.vz) < 0.4) { c.rest = true; c.a = Math.PI / 2; } }
    }
    if (moved) this.place();
    // officers: the first one tests the driver, the second waves cars down before the box; both step back from a moving car
    this.people.forEach((o, k) => {
      const d = Math.hypot(p.x - o.x, p.z - o.z), flee = d < 2.6 && p.kmh > 8 ? 1 : 0;
      o.away += (flee - o.away) * Math.min(1, dt * 7);
      const [x, z] = this.at(k ? -3.7 - o.away * 1.2 : 2.05 + o.away * 1.3 - (test ? 0.35 : 0), k ? -15 : 0.6 + (test ? 0.2 : 0));
      o.x += (x - o.x) * Math.min(1, dt * 6); o.z += (z - o.z) * Math.min(1, dt * 6);
      const face = !k && test ? s.h - Math.PI / 2 : s.h + Math.PI, turn = Math.atan2(Math.sin(face - o.h), Math.cos(face - o.h));
      o.h += turn * Math.min(1, dt * 6);
      o.swing = k ? Math.sin(t * 3.4) * 0.35 : test ? 0.5 : Math.sin(t * 2.2) * 0.2;
      const baton = this.batons[k], c = Math.cos(o.h), n = Math.sin(o.h), hx = -0.32, hz = 0.16; // right hand
      baton.visible = k === 1 || !test;
      baton.position.set(o.x + hx * c + hz * n, o.y + 0.86, o.z - hx * n + hz * c);
      baton.rotation.set(0.5, o.h, Math.sin(t * (k ? 5 : 3.6)) * 0.85, 'YXZ');
    });
    const o = this.people[0]; this.tester.visible = test;
    if (test) { this.tester.position.set(o.x + Math.sin(o.h) * 0.5, 1.12, o.z + Math.cos(o.h) * 0.5); this.tester.rotation.y = o.h; this.tester.material.color.setRGB(...((t * 6 | 0) % 2 ? [2.2, 1.7, 0.3] : [0.7, 0.55, 0.15])); }
    return hits;
  }
}
