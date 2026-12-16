// NPC traffic (cars, scooter swarms, garbage truck, 三寶) and pedestrians
import * as THREE from 'three';
import { PORTAL, EXIT, PLAZA, JUNCTION, BORE, HALF_BORE, leadPose } from './hsuehshan.js';
import { makeCar, makePed, makeScooter, makeGarbage, makeLabel, setIndicators } from './vehicles.js';
import { LINES, HALF, CITY, RING_IN, ONE_WAY_X, G, getIx, lightFor, STOP, BOX1 } from './world.js';

/* 國道車流：單向環線（南側往東、東側往北、北側往西、西側往南），兩個車道、圓角轉彎 */
const RING_LANES = [RING_IN + 2.25, RING_IN + 6.75];
const RING_R = 5; // 轉角半徑
const RING_D = [[1, 0], [0, -1], [-1, 0], [0, 1]];   // 各邊行進方向
const RING_N = [[0, 1], [1, 0], [0, -1], [-1, 0]];   // 各邊朝外法線
function ringLen(r) { return 4 * (2 * (r - RING_R) + Math.PI * RING_R / 2); }
/** 位置、朝向，以及距離下個轉角的長度 */
function ringPos(r, s) {
  const L = 2 * (r - RING_R), A = Math.PI * RING_R / 2, P = 4 * (L + A);
  s = ((s % P) + P) % P;
  const k = Math.floor(s / (L + A)), u = s - k * (L + A);
  const d = RING_D[k], n = RING_N[k];
  if (u < L) {
    const ox = n[0] * r - d[0] * (r - RING_R), oz = n[1] * r - d[1] * (r - RING_R);
    return { x: ox + d[0] * u, z: oz + d[1] * u, h: Math.atan2(d[0], d[1]), toCorner: L - u };
  }
  const th = (u - L) / RING_R;
  const cx = n[0] * (r - RING_R) + d[0] * (r - RING_R), cz = n[1] * (r - RING_R) + d[1] * (r - RING_R);
  const c = Math.cos(th), sn = Math.sin(th);
  return { x: cx + (n[0] * c + d[0] * sn) * RING_R, z: cz + (n[1] * c + d[1] * sn) * RING_R, h: Math.atan2(-n[0] * sn + d[0] * c, -n[1] * sn + d[1] * c), toCorner: 0 };
}

const NPC_COLORS = [0xffb3c1, 0x9ed8ff, 0xffe08a, 0xb8f2c2, 0xd4c1ff, 0xffffff, 0xff9f80, 0x8fb0ff, 0xc9ccd6, 0x3d4a7a];
const SANBAO = {
  weave: '三寶：蛇行亂切',
  hazard: '三寶：雙黃燈臨停',
  redrun: '三寶：闖紅燈',
  brake: '三寶：亂急煞',
};

function laneList() {
  const lanes = [];
  for (const c of LINES) {
    if (c === ONE_WAY_X) lanes.push({ axis: 'v', c, pos: c + 3, dir: -1 }, { axis: 'v', c, pos: c - 3, dir: -1 });
    else lanes.push({ axis: 'v', c, pos: c + 3, dir: -1 }, { axis: 'v', c, pos: c - 3, dir: 1 });
    lanes.push({ axis: 'h', c, pos: c + 3, dir: 1 }, { axis: 'h', c, pos: c - 3, dir: -1 });
  }
  for (const l of lanes) { l.range = l.c === 0 ? RING_IN - 4 : CITY - 2; l.curb = Math.sign(l.pos - l.c); }
  return lanes;
}

export class Traffic {
  constructor(scene, world, events = {}, start = null) {
    this.scene = scene;
    this.world = world;
    this.events = events;
    this.lanes = laneList();
    this.cars = [];
    this.peds = [];
    this.sbTimer = 12;
    let n = 0;
    const add = (lane, kind, opts = {}) => {
      const mesh = kind === 'scooter' ? makeScooter(opts) : kind === 'garbage' ? makeGarbage() : makeCar(NPC_COLORS[n++ % NPC_COLORS.length]);
      scene.add(mesh);
      let s = this.avoidIx(-lane.range + Math.random() * lane.range * 2);
      // Leave room for the player's car and the orbiting camera on both lanes.
      if (start) {
        const along = lane.axis === 'v' ? start.z : start.x;
        const across = lane.axis === 'v' ? start.x : start.z;
        if (Math.abs(lane.c - across) <= HALF && Math.abs(s - along) < 24) {
          s += s < 0 ? G : -G;
        }
      }
      const car = {
        mesh, lane, kind, s, v: 6, x: 0, z: 0, h: 0, lat: kind === 'scooter' ? lane.curb * 1.7 : 0, baseLat: kind === 'scooter' ? lane.curb * 1.7 : 0,
        vmax: kind === 'scooter' ? 11 + Math.random() * 5 : kind === 'garbage' ? 5 : 9 + Math.random() * 4,
        r: kind === 'scooter' ? 0.8 : kind === 'garbage' ? 2.7 : 2.1, npc: true,
        runRed: !!opts.delivery && Math.random() < 0.35, delivery: !!opts.delivery, sanbao: null, label: null, timer: 0,
      };
      if (kind === 'scooter') car.vmax *= opts.delivery ? 1.25 : 1;
      this.cars.push(car);
      this.place(car);
      return car;
    };
    for (const lane of this.lanes) {
      for (let k = 0; k < (lane.c === 0 ? 2 : 1); k++) add(lane, 'car');
      for (let k = 0; k < (lane.c === 0 ? 2 : 1); k++) add(lane, 'scooter', { delivery: Math.random() < 0.3 });
    }
    // 國道車流：每車道 6 台，平均分布
    RING_LANES.forEach((r, li) => {
      const P = ringLen(r);
      for (let k = 0; k < 6; k++) {
        const mesh = makeCar(NPC_COLORS[n++ % NPC_COLORS.length]);
        scene.add(mesh);
        const car = { mesh, kind: 'car', ring: { r, P }, s: (k + li * 0.5) / 6 * P + Math.random() * 20, v: 22, x: 0, z: 0, h: 0, r: 2.1, npc: true,
          vmax: li === 0 ? 27 + Math.random() * 3 : 23 + Math.random() * 3, sanbao: null, label: null };
        this.cars.push(car);
        this.placeRing(car);
      }
    });
    // A single pace car per traversal. Do not add it to the city when inactive.
    this.lead = { mesh: makeCar(0x67c8ec), kind: 'car', tunnel: true, r: 2.1, npc: true };
    this.lead.mesh.visible = false;
    scene.add(this.lead.mesh);
    // garbage truck playing 給愛麗絲
    const gl = this.lanes.find(l => l.axis === 'h' && l.c === -G && l.dir === 1);
    this.garbage = add(gl, 'garbage');
    this.garbage.stopEvery = 20;
    this.garbage.collecting = 0;
    this.chasers = [0, 1, 2].map(() => { const p = makePed(); p.visible = false; scene.add(p); const bag = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshToonMaterial({ color: 0xffffff })); bag.position.set(0.35, 0.9, 0.3); p.add(bag); return p; });

    for (let k = 0; k < 22; k++) {
      const mesh = makePed();
      mesh.visible = false;
      scene.add(mesh);
      this.peds.push({ mesh, state: 'idle', timer: Math.random() * 3, x: 0, z: 0, cw: null, t: 0, dodge: 0 });
    }
  }

  avoidIx(s) {
    const near = Math.round(s / G) * G;
    return Math.abs(s - near) < 16 ? near + 22 : s;
  }

  place(car) {
    const { lane } = car;
    if (lane.axis === 'v') { car.x = lane.pos + car.lat; car.z = car.s; car.h = lane.dir > 0 ? 0 : Math.PI; }
    else { car.x = car.s; car.z = lane.pos + car.lat; car.h = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    car.mesh.position.set(car.x, 0, car.z);
    car.mesh.rotation.y = car.h + (car.yawOff || 0);
  }

  resetLead(departed = false) {
    this.lead.departed = departed;
    if (!this.lead.mesh.visible) return;
    this.lead.mesh.visible = false;
    this.cars.splice(this.cars.indexOf(this.lead), 1);
  }

  updateLead(dt, p) {
    const lead = this.lead;
    const dir = p.z > 0 ? 1 : -1;
    const near = p.role === 'car' && p.x > JUNCTION + 3 && p.x < PLAZA && Math.abs(Math.abs(p.z) - BORE) <= HALF_BORE;
    if (!near || lead.dir !== dir) this.resetLead();
    if (!near) return;
    const start = dir > 0 ? PORTAL : EXIT;
    if (!lead.mesh.visible && !lead.departed && (p.x - start) * dir < 0 && p.vf > 0) {
      lead.along = p.x + 74 * dir;
      lead.lane = dir * (BORE + (Math.abs(p.z) > BORE ? 2.45 : -2.45));
      lead.dir = dir;
      lead.mesh.visible = true;
      this.cars.push(lead);
    }
    if (!lead.mesh.visible) return;
    const step = dt * 21;
    lead.along += step * dir;
    Object.assign(lead, leadPose(lead.along, lead.lane, dir));
    if (lead.z < -120 || lead.x > PLAZA + 105) return this.resetLead(true);
    lead.mesh.rotation.y = lead.h;
    lead.mesh.position.set(lead.x, 0, lead.z);
    for (const w of lead.mesh.userData.wheels) w.rotation.x += step / .44;
  }

  update(dt, t, others, player) {
    this.updateLead(dt, player);
    const all = this.cars.concat(others);
    const blink = (t % 0.8) < 0.4;
    for (const car of this.cars) {
      if (car.tunnel) continue;
      if (car.ring) { this.updateRing(car, dt, all); continue; }
      const { lane } = car;
      const scooter = car.kind === 'scooter';
      let target = car.vmax;
      const sb = car.sanbao;
      // next intersection ahead
      const sNext = lane.dir > 0 ? Math.ceil((car.s + 0.01) / G) * G : Math.floor((car.s - 0.01) / G) * G;
      if (Math.abs(sNext) <= 2 * G && !(car.runRed || (sb && sb.type === 'redrun'))) {
        const ix = lane.axis === 'v' ? getIx(lane.c, sNext) : getIx(sNext, lane.c);
        const stopAt = sNext - lane.dir * (scooter ? STOP + 1.3 : BOX1 + (car.kind === 'garbage' ? 3.0 : 2.6)); // scooters in the 停等區, cars behind it
        const dist = (stopAt - car.s) * lane.dir;
        if (ix && ix.type === 'signal' && dist > -0.5 && dist < 30) {
          const L = lightFor(ix, lane.axis, t);
          if (L === 'r' || (L === 'y' && dist > 6)) target = Math.min(target, Math.max(0, dist - 0.3) * 0.9);
        } else if (ix && ix.type === 'stop' && ix.minor === lane.axis && dist > -0.5 && dist < 20) {
          target = Math.min(target, 2 + Math.max(0, dist) * 0.5);
        }
      }
      // obstacles ahead
      const fx = lane.axis === 'v' ? 0 : lane.dir, fz = lane.axis === 'v' ? lane.dir : 0;
      const look = 7 + car.v * 0.9;
      const band = scooter ? 0.9 : 1.4;
      const gap = scooter ? 2.2 : 5.5;
      for (const o of all) {
        if (o === car || o.hidden) continue;
        const dx = o.x - car.x, dz = o.z - car.z;
        const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0 && ahead < look && side < band + (o.r > 1.5 ? 0.9 : 0.2)) target = Math.min(target, Math.max(0, ahead - gap) * 0.8);
      }
      for (const p of this.peds) {
        if (p.state !== 'cross') continue;
        const dx = p.x - car.x, dz = p.z - car.z;
        const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (ahead > 0 && ahead < 16 && side < HALF + 1) target = Math.min(target, Math.max(0, ahead - 3.5) * 0.7);
      }
      // garbage truck collection stops
      if (car.kind === 'garbage') {
        car.stopEvery -= dt;
        if (car.stopEvery < 0 && car.collecting <= 0) { car.collecting = 7; car.stopEvery = 22; }
        if (car.collecting > 0) { car.collecting -= dt; target = 0; }
      }
      // 三寶 behaviours
      if (sb) {
        sb.t -= dt;
        if (sb.type === 'weave') { car.lat = Math.sin(t * 1.5 + car.s * 0.05) * 3.4; car.yawOff = Math.cos(t * 1.5) * 0.25 * lane.dir; }
        if (sb.type === 'hazard') { target = sb.t > 4 ? 0 : target; car.lat += (lane.curb * 1.4 - car.lat) * Math.min(1, dt * 2); setIndicators(car.mesh, true, true, blink); }
        if (sb.type === 'redrun') target = Math.max(target, 14);
        if (sb.type === 'brake') { sb.bt = (sb.bt ?? 3) - dt; if (sb.bt < 0) { sb.hold = 1.3; sb.bt = 2.5 + Math.random() * 3; } if (sb.hold > 0) { sb.hold -= dt; target = 0; car.v = Math.max(0, car.v - 25 * dt); } }
        if (sb.t <= 0) this.clearSanbao(car);
      }
      const acc = target > car.v ? (scooter ? 6 : 4) : 10;
      car.v += Math.sign(target - car.v) * Math.min(Math.abs(target - car.v), acc * dt);
      car.s += car.v * lane.dir * dt;
      if (car.s * lane.dir > lane.range) { car.s = -lane.dir * lane.range; if (car.sanbao) this.clearSanbao(car); }
      this.place(car);
      for (const w of car.mesh.userData.wheels) w.rotation.x += car.v * dt / (scooter ? 0.26 : 0.44);
    }
    this.updateGarbage(t);
    if (player.role !== 'walk') this.updateSanbao(dt, player);
    this.updatePeds(dt, t, player);
  }

  placeRing(car) {
    const q = ringPos(car.ring.r, car.s);
    car.x = q.x; car.z = q.z; car.h = q.h; car.toCorner = q.toCorner;
    car.mesh.position.set(q.x, 0, q.z);
    car.mesh.rotation.y = q.h;
  }

  updateRing(car, dt, all) {
    let target = car.vmax;
    target = Math.min(target, 9 + car.toCorner * 0.55); // 轉角前減速
    const fx = Math.sin(car.h), fz = Math.cos(car.h), look = 10 + car.v * 1.1;
    for (const o of all) {
      if (o === car || o.hidden) continue;
      const dx = o.x - car.x, dz = o.z - car.z;
      if (Math.abs(dx) > look || Math.abs(dz) > look) continue;
      const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (ahead > 0 && ahead < look && side < 1.9) target = Math.min(target, Math.max(0, ahead - 7) * 0.9);
    }
    const acc = target > car.v ? 5 : 14;
    car.v += Math.sign(target - car.v) * Math.min(Math.abs(target - car.v), acc * dt);
    car.s += car.v * dt;
    this.placeRing(car);
    for (const w of car.mesh.userData.wheels) w.rotation.x += car.v * dt / 0.44;
  }

  updateGarbage(t) {
    const g = this.garbage, on = g.collecting > 0;
    const fx = g.lane.axis === 'v' ? 0 : g.lane.dir, fz = g.lane.axis === 'v' ? g.lane.dir : 0;
    this.chasers.forEach((p, k) => {
      p.visible = on;
      if (!on) return;
      const back = 3.8 + k * 1.1, side = (k - 1) * 1.1 + g.lane.curb * 2.6;
      const hop = Math.abs(Math.sin(t * 8 + k)) * 0.25;
      if (g.lane.axis === 'h') p.position.set(g.x - fx * back, hop, g.z + side);
      else p.position.set(g.x + side, hop, g.z - fz * back);
      p.rotation.y = g.h + Math.PI;
    });
  }

  updateSanbao(dt, player) {
    this.sbTimer -= dt;
    const active = this.cars.filter(c => c.sanbao);
    for (const c of active) {
      if (!c.sanbao.seen && Math.hypot(c.x - player.x, c.z - player.z) < 60) { c.sanbao.seen = true; this.events.sanbaoSeen?.(c); }
    }
    if (this.sbTimer > 0 || active.length >= 2) return;
    this.sbTimer = 14 + Math.random() * 12;
    const cands = this.cars.filter(c => c.kind === 'car' && !c.tunnel && !c.ring && !c.sanbao && (() => { const d = Math.hypot(c.x - player.x, c.z - player.z); return d > 25 && d < 110; })());
    if (!cands.length) return;
    const car = cands[Math.floor(Math.random() * cands.length)];
    const types = Object.keys(SANBAO);
    const type = types[Math.floor(Math.random() * types.length)];
    car.sanbao = { type, t: 28 + Math.random() * 12, reported: false };
    car.label = makeLabel(SANBAO[type], '#ff4f6d', '#fff', 1.15);
    car.label.position.set(0, 3.4, 0);
    car.mesh.add(car.label);
  }

  clearSanbao(car) {
    if (car.label) { car.mesh.remove(car.label); car.label.material.map.dispose(); car.label = null; }
    car.sanbao = null; car.lat = car.baseLat; car.yawOff = 0;
    setIndicators(car.mesh, false, false, false);
  }

  /** dash-cam report: returns the reported 三寶 or a reason string */
  report(player) {
    let best = null, bd = 40;
    for (const c of this.cars) {
      if (!c.sanbao) continue;
      const d = Math.hypot(c.x - player.x, c.z - player.z);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return 'none';
    if (best.sanbao.reported) return 'dup';
    best.sanbao.reported = true;
    if (best.label) { best.mesh.remove(best.label); }
    best.label = makeLabel('已檢舉 ✔', '#2f9e6e', '#fff', 1.1);
    best.label.position.set(0, 3.4, 0);
    best.mesh.add(best.label);
    best.sanbao.t = Math.min(best.sanbao.t, 6);
    return best;
  }

  updatePeds(dt, t, player) {
    const cws = this.world.crosswalks;
    for (const p of this.peds) {
      if (p.state === 'idle') {
        p.timer -= dt;
        if (p.timer > 0) continue;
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
        const [x0, x1, z0, z1] = p.cw.rect;
        const v = p.cw.walkAxis === 'x' ? p.x : p.z;
        const lo = p.cw.walkAxis === 'x' ? x0 : z0, hi = p.cw.walkAxis === 'x' ? x1 : z1;
        if (p.state === 'cross' && (p.dirSign > 0 ? v > hi + 0.3 : v < lo - 0.3)) { p.state = 'leave'; p.leave = 2.2; }
        if (p.state === 'leave') { p.leave -= dt; if (p.leave < 0) { p.state = 'idle'; p.cw = null; p.timer = 2 + Math.random() * 6; p.mesh.visible = false; } }
      }
      if (p.state === 'idle') continue;
      const d = Math.hypot(player.x - p.x, player.z - p.z);
      if (d < 3.2 && player.speed > 2 && p.dodge <= 0) p.dodge = 0.6;
      p.dodge -= dt;
      const hop = p.dodge > 0 ? Math.sin((0.6 - p.dodge) / 0.6 * Math.PI) * 1.4 : 0;
      p.mesh.position.set(p.x, hop, p.z);
      const walking = p.state !== 'wait';
      p.mesh.rotation.y = p.cw.walkAxis === 'x' ? (p.dirSign > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.dirSign > 0 ? 0 : Math.PI);
      const sw = walking ? Math.sin(t * 9 + p.speed * 10) * 0.5 : 0;
      p.mesh.userData.legs[0].rotation.x = sw; p.mesh.userData.legs[1].rotation.x = -sw;
    }
  }

  crossingOn(cw) {
    const [x0, x1, z0, z1] = cw.rect;
    return this.peds.some(p => p.cw === cw && p.state === 'cross' && p.x >= x0 - 0.3 && p.x <= x1 + 0.3 && p.z >= z0 - 0.3 && p.z <= z1 + 0.3);
  }
}
