// NPC traffic and pedestrians
import * as THREE from 'three';
import { makeCar, makePed } from './vehicles.js';
import { LINES, HALF, CITY, RING_IN, ONE_WAY_X, G, getIx, lightFor } from './world.js';

const NPC_COLORS = [0xffb3c1, 0x9ed8ff, 0xffe08a, 0xb8f2c2, 0xd4c1ff, 0xffffff, 0xff9f80, 0x8fb0ff];

function laneList() {
  const lanes = [];
  for (const c of LINES) {
    // vertical
    if (c === ONE_WAY_X) {
      lanes.push({ axis: 'v', c, pos: c + 3, dir: -1 }, { axis: 'v', c, pos: c - 3, dir: -1 });
    } else {
      lanes.push({ axis: 'v', c, pos: c + 3, dir: -1 }, { axis: 'v', c, pos: c - 3, dir: 1 });
    }
    lanes.push({ axis: 'h', c, pos: c + 3, dir: 1 }, { axis: 'h', c, pos: c - 3, dir: -1 });
  }
  for (const l of lanes) l.range = l.c === 0 ? RING_IN - 4 : CITY - 2;
  return lanes;
}

export class Traffic {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.lanes = laneList();
    this.cars = [];
    this.peds = [];
    let n = 0;
    for (const lane of this.lanes) {
      const count = lane.c === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const mesh = makeCar(NPC_COLORS[n++ % NPC_COLORS.length]);
        scene.add(mesh);
        const s = -lane.range + Math.random() * lane.range * 2;
        this.cars.push({ mesh, lane, s: this.avoidIx(s), v: 9, vmax: 9 + Math.random() * 4, x: 0, z: 0, h: 0, r: 2.1, npc: true });
      }
    }
    for (let k = 0; k < 22; k++) {
      const mesh = makePed();
      mesh.visible = false;
      scene.add(mesh);
      this.peds.push({ mesh, state: 'idle', timer: Math.random() * 3, x: 0, z: 0, cw: null, t: 0, dodge: 0 });
    }
  }

  avoidIx(s) { // don't spawn in the middle of an intersection
    const near = Math.round(s / G) * G;
    return Math.abs(s - near) < 14 ? near + 20 : s;
  }

  place(car) {
    const { lane } = car;
    if (lane.axis === 'v') { car.x = lane.pos; car.z = car.s; car.h = lane.dir > 0 ? 0 : Math.PI; }
    else { car.x = car.s; car.z = lane.pos; car.h = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    car.mesh.position.set(car.x, 0, car.z);
    car.mesh.rotation.y = car.h;
  }

  /** others: array of {x,z} obstacles (player, police) */
  update(dt, t, others) {
    const all = this.cars.concat(others);
    for (const car of this.cars) {
      const { lane } = car;
      let target = car.vmax;
      // next intersection ahead
      const sNext = lane.dir > 0 ? Math.ceil((car.s + 0.01) / G) * G : Math.floor((car.s - 0.01) / G) * G;
      if (Math.abs(sNext) <= 140) {
        const ix = lane.axis === 'v' ? getIx(lane.c, sNext) : getIx(sNext, lane.c);
        const stopAt = sNext - lane.dir * (HALF + 5.8);
        const dist = (stopAt - car.s) * lane.dir;
        if (ix && ix.type === 'signal' && dist > -0.5 && dist < 30) {
          const L = lightFor(ix, lane.axis, t);
          if (L === 'r' || (L === 'y' && dist > 6)) target = Math.min(target, Math.max(0, dist - 0.5) * 0.9);
        } else if (ix && ix.type === 'stop' && ix.minor === lane.axis && dist > -0.5 && dist < 20) {
          target = Math.min(target, 2 + Math.max(0, dist) * 0.5);
        }
      }
      // obstacles ahead (cars, player, pedestrians)
      const fx = lane.axis === 'v' ? 0 : lane.dir, fz = lane.axis === 'v' ? lane.dir : 0;
      const look = 8 + car.v * 0.9;
      for (const o of all) {
        if (o === car) continue;
        const dx = o.x - car.x, dz = o.z - car.z;
        const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0 && ahead < look && side < 2.6) target = Math.min(target, Math.max(0, ahead - 6) * 0.8);
      }
      for (const p of this.peds) {
        if (p.state !== 'cross') continue;
        const dx = p.x - car.x, dz = p.z - car.z;
        const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0 && ahead < 16 && side < HALF + 1) target = Math.min(target, Math.max(0, ahead - 4) * 0.7);
      }
      const acc = target > car.v ? 4 : 9;
      car.v += Math.sign(target - car.v) * Math.min(Math.abs(target - car.v), acc * dt);
      car.s += car.v * lane.dir * dt;
      if (car.s * lane.dir > lane.range) car.s = -lane.dir * lane.range;
      this.place(car);
      for (const w of car.mesh.userData.wheels) w.rotation.x += car.v * dt / 0.44;
    }
    this.updatePeds(dt, t, others[0]);
  }

  updatePeds(dt, t, player) {
    const cws = this.world.crosswalks;
    for (const p of this.peds) {
      if (p.state === 'idle') {
        p.timer -= dt;
        if (p.timer > 0) continue;
        // choose a crosswalk near the player
        const near = cws.filter(c => Math.hypot((c.rect[0] + c.rect[1]) / 2 - player.x, (c.rect[2] + c.rect[3]) / 2 - player.z) < 130
          && !this.peds.some(q => q.cw === c && q.state !== 'idle'));
        if (!near.length) { p.timer = 1; continue; }
        const cw = near[Math.floor(Math.random() * near.length)];
        p.cw = cw;
        p.dirSign = Math.random() < 0.5 ? 1 : -1;
        const [x0, x1, z0, z1] = cw.rect;
        const lateral = 0.3 + Math.random() * 0.4;
        if (cw.walkAxis === 'x') { p.z = z0 + (z1 - z0) * lateral; p.x = p.dirSign > 0 ? x0 - 2 : x1 + 2; }
        else { p.x = x0 + (x1 - x0) * lateral; p.z = p.dirSign > 0 ? z0 - 2 : z1 + 2; }
        p.state = 'wait';
        p.mesh.visible = true;
        p.speed = 1.3 + Math.random() * 0.5;
      } else if (p.state === 'wait') {
        const ok = !p.cw.signal ? Math.random() < dt * 0.4 : lightFor(p.cw.ix, p.cw.pedAxis, t) === 'g';
        if (ok) p.state = 'cross';
      } else if (p.state === 'cross' || p.state === 'leave') {
        const step = p.speed * dt * p.dirSign;
        if (p.cw.walkAxis === 'x') p.x += step; else p.z += step;
        p.t += dt;
        const [x0, x1, z0, z1] = p.cw.rect;
        const v = p.cw.walkAxis === 'x' ? p.x : p.z;
        const lo = p.cw.walkAxis === 'x' ? x0 : z0, hi = p.cw.walkAxis === 'x' ? x1 : z1;
        if (p.state === 'cross' && (p.dirSign > 0 ? v > hi + 0.3 : v < lo - 0.3)) { p.state = 'leave'; p.leave = 2.2; }
        if (p.state === 'leave') { p.leave -= dt; if (p.leave < 0) { p.state = 'idle'; p.cw = null; p.timer = 2 + Math.random() * 6; p.mesh.visible = false; } }
      }
      if (p.state === 'idle') continue;
      // dodge the player comically
      const d = Math.hypot(player.x - p.x, player.z - p.z);
      if (d < 3.2 && player.speed > 2 && p.dodge <= 0) p.dodge = 0.6;
      p.dodge -= dt;
      const hop = p.dodge > 0 ? Math.sin((0.6 - p.dodge) / 0.6 * Math.PI) * 1.4 : 0;
      p.mesh.position.set(p.x, hop, p.z);
      const walking = p.state !== 'wait';
      const ang = p.cw.walkAxis === 'x' ? (p.dirSign > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.dirSign > 0 ? 0 : Math.PI);
      p.mesh.rotation.y = ang;
      const sw = walking ? Math.sin(t * 9 + p.speed * 10) * 0.5 : 0;
      p.mesh.userData.legs[0].rotation.x = sw; p.mesh.userData.legs[1].rotation.x = -sw;
    }
  }

  /** pedestrians currently on a crosswalk */
  crossingOn(cw) {
    const [x0, x1, z0, z1] = cw.rect;
    return this.peds.some(p => p.cw === cw && p.state === 'cross' && p.x >= x0 - 0.3 && p.x <= x1 + 0.3 && p.z >= z0 - 0.3 && p.z <= z1 + 0.3);
  }
}
