// Taiwan street chaos: 檢舉魔人 (citizen reporters) and ambulance events
import * as THREE from 'three';
import { makePed } from './people.js';
import { makeAmbulance, makeLabel } from './vehicles.js';
import { intersections, HALF, CITY, laneDir } from './layout.js';

export class Chaos {
  constructor(scene, hooks) {
    this.hooks = hooks; // { report(slug), info(text), sound, onAmbulanceYield() }
    this.reporters = [];
    for (let k = 0; k < 5; k++) {
      const mesh = makePed({ variant:k, cloth: [0x465474, 0x6b4bd8, 0x478664, 0xc39539, 0x376489][k] });
      const label = makeLabel('檢舉魔人', '#ffcf3a', '#3a2608', 0.85);
      label.position.set(0, 2.6, 0);
      mesh.add(label);
      scene.add(mesh);
      this.reporters.push({ mesh, label, x: 0, z: 0, timer: 0, shout: 0, placed: false });
    }
    this.shoutLabel = null;
    this.amb = { mesh: makeAmbulance(), active: false, timer: 45 };
    this.amb.mesh.visible = false;
    scene.add(this.amb.mesh);
  }

  placeReporter(r, player) {
    if (this.hooks.corner) { // real map: it knows its own street corners
      const c = this.hooks.corner(player);
      if (!c || this.reporters.some(o => o !== r && Math.hypot(o.x - c.x, o.z - c.z) < 30)) return;
      Object.assign(r, c, { timer: 30 + Math.random() * 20, placed: true });
      r.mesh.position.set(r.x, 0.2, r.z);
      return;
    }
    const near = intersections.filter(ix => {
      const d = Math.hypot(ix.cx - player.x, ix.cz - player.z);
      return d > 40 && d < 170;
    });
    if (!near.length) return;
    const ix = near[Math.floor(Math.random() * near.length)];
    const sx = Math.random() < 0.5 ? -1 : 1, sz = Math.random() < 0.5 ? -1 : 1;
    r.x = ix.cx + sx * (HALF + 2.2); r.z = ix.cz + sz * (HALF + 2.2);
    if (this.reporters.some(o => o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 30)) { r.x += sx * 20; }
    r.mesh.position.set(r.x, 0.2, r.z);
    r.timer = 30 + Math.random() * 20;
    r.placed = true;
  }

  /** returns true when a reporter witnessed a violation at the player's position */
  witness(player) {
    let hit = null, best = 45;
    for (const r of this.reporters) {
      const d = Math.hypot(r.x-player.x,r.z-player.z);
      if (r.placed && d < best && this.hooks.sight(r.x,r.z,player.x,player.z,1.5) === 1) {
        hit = r; best = d;
      }
    }
    if (!hit) return false;
    hit.shout = 2.2;
    if (!hit.shoutLabel) {
      hit.shoutLabel = makeLabel('拍到了！檢舉！', '#ff4f6d', '#fff', 1);
      hit.shoutLabel.position.set(0, 3.5, 0);
      hit.mesh.add(hit.shoutLabel);
    }
    hit.shoutLabel.visible = true;
    this.hooks.sound?.shutter();
    return true;
  }

  update(dt, t, player, info) {
    for (const r of this.reporters) {
      r.timer -= dt;
      const far = Math.hypot(r.x - player.x, r.z - player.z) > 190;
      if (!r.placed || (r.timer < 0 && Math.hypot(r.x - player.x, r.z - player.z) > 50) || far) this.placeReporter(r, player);
      r.mesh.rotation.y = Math.atan2(player.x - r.x, player.z - r.z);
      r.mesh.visible = r.placed && !far;
      const arm = r.mesh.userData.phoneArm;
      arm.rotation.x += ((r.shout > 0 ? -.08 : .81) - arm.rotation.x) * Math.min(1,dt*12);
      if (r.shout > 0) {
        r.shout -= dt;
        if (r.shout <= 0 && r.shoutLabel) r.shoutLabel.visible = false;
      }
      if (r.mesh.userData.screen) r.mesh.userData.screen.material.color.setScalar(r.shout > 0 && (t * 10 | 0) % 2 ? 4 : 1.2);
    }
    return this.hooks.corner ? null : this.updateAmbulance(dt, t, player, info); // the ambulance needs 晴空市's straight streets
  }

  updateAmbulance(dt, t, player, info) {
    const A = this.amb;
    const sound = this.hooks.sound;
    if (!A.active) {
      A.timer -= dt;
      sound?.ambulance(false);
      if (A.timer > 0 || info.type !== 'road' || info.spur || player.kmh < 15) return null;
      const along = info.axis === 'v' ? player.vz : player.vx;
      if (Math.abs(along) < 3) return null;
      A.axis = info.axis; A.c = info.c; A.dir = Math.sign(along);
      const pa = info.axis === 'v' ? player.z : player.x;
      A.s = pa - A.dir * 80;
      if (Math.abs(A.s) > CITY + 30) { A.timer = 5; return null; }
      Object.assign(A, { active: true, nonYield: 0, yieldOk: 0, reported: false, done: false });
      A.mesh.visible = true;
      this.hooks.info('🚑 後方有救護車接近！請減速靠右讓道');
      return null;
    }
    const pa = A.axis === 'v' ? player.z : player.x;
    const plat = A.axis === 'v' ? player.x : player.z;
    A.v = Math.max(player.speed + 7, 22);
    A.s += A.dir * A.v * dt;
    const x = A.axis === 'v' ? A.c : A.s, z = A.axis === 'v' ? A.s : A.c;
    A.mesh.position.set(x, 0, z);
    A.mesh.rotation.y = A.axis === 'v' ? (A.dir > 0 ? 0 : Math.PI) : (A.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    const b = A.mesh.userData.beacon, f = (t * 5 | 0) % 2;
    b.red.visible = !!f; b.blue.visible = !f;
    const rel = (pa - A.s) * A.dir;
    const dist = Math.hypot(player.x - x, player.z - z);
    sound?.ambulance(true, dist);
    let prompt = null;
    if (rel > 0 && rel < 45 && Math.abs(plat - A.c) < HALF + 3) {
      const off = plat - A.c;
      const rightLane = laneDir(A.axis, off) === A.dir && Math.abs(off) > 3.4;
      const ok = player.kmh < 25 || rightLane;
      if (ok) A.yieldOk += dt; else A.nonYield += dt;
      if (A.nonYield > 3 && !A.reported) { A.reported = true; this.hooks.report('ambulance-yield'); }
      prompt = { title: '🚑 救護車接近中！', sub: ok ? '很好，保持讓道 ✔' : '減速到 25 km/h 以下，或靠右讓出生命通道' };
    }
    if (rel < -8 && !A.done) {
      A.done = true;
      if (!A.reported && A.yieldOk > 0.5) { this.hooks.onAmbulanceYield?.(); this.hooks.info('🚑 感謝讓道！生命通道暢通。'); }
    }
    if (rel < -160 || Math.abs(A.s) > CITY + 60) { A.active = false; A.mesh.visible = false; A.timer = 70 + Math.random() * 50; }
    return prompt;
  }
}
