// NPC traffic (cars, scooter swarms, garbage truck, 三寶) and pedestrians.
// Vehicles follow lanes, obey the signals, turn at junctions (yielding to oncoming traffic and people) and are
// drawn by the instanced fleets in fleet.js: `car` objects are plain data, draw() turns them into instances.
import { PORTAL, EXIT, PLAZA, JUNCTION, BORE, HALF_BORE, leadPose, paceSpeed } from './hsuehshan.js';
import { makeCar, makeGarbage, makeLabel, setIndicators } from './vehicles.js';
import { LINES, HALF, RING_IN, G, getIx, lightFor, lightLeft, STOP, BOX1 } from './layout.js';
import { laneList, laneVec, nextJunction, exitsAt, turnPath, uTurnPath, along } from './routes.js';
import { buildModels } from './models.js';
import { Fleet, bakeGroup, rgb } from './fleet.js';
import { SANBAO, sanbaoFor, patrolTarget } from './conditions.js';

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

const PAINT = [0xf4f7fc, 0xe4e5e7, 0xb3bfca, 0x454e62, 0x272836, 0x235483, 0xab2330, 0x21252c, 0x628683, 0x899ca1, 0xf3efe9, 0xc8baa8];
const ROOF = [0xb3bac8, 0x222733, 0x21232d];
const SHIRT = [0xff8a8a, 0x64b4f5, 0xffd05c, 0x8bd49a, 0xb79af2, 0xffffff, 0xff9fc6, 0x4d6bb0, 0xf28a4b];
const HAIR = [0x2a2333, 0x3a2a3e, 0x5a3a2a, 0x2a2333, 0x8c5a38, 0xb9bdc6];
const TROUSERS = [0x39456a, 0x2b3040, 0x8c7a62, 0x5f7f9e, 0xd9dde4, 0x6a4a5e];
const HELMET = [0xffffff, 0xf05a52, 0x4db0ee, 0xffcf56, 0x2b2f3c, 0x9276e6];
const UMBRELLA = [0xe8343a, 0x1b5fd6, 0xffc21a, 0x2f9e6e, 0x9b6bd6, 0xf7f7f2];
const MODELS = [['sedan', 0.3], ['hatch', 0.26], ['suv', 0.18], ['taxi', 0.14], ['van', 0.12]];
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const pickModel = () => { let r = Math.random(); for (const [k, w] of MODELS) if ((r -= w) < 0) return k; return 'sedan'; };
export const approach = (v, to, up, down) => (to > v ? Math.min(to, v + up) : Math.max(to, v - down));

const KERB = HALF + 3.35;   // walking line on the pavement, metres from the road's centre line

export class Traffic {
  constructor(scene, world, events = {}, start = null) {
    this.scene = scene;
    this.world = world;
    this.events = events;
    this.cars = [];
    this.condition = 'day'; // set by the game loop: decides which 三寶 turn up
    this.peds = [];
    this.strollers = [];
    this.sbTimer = 12;
    this.models = buildModels();
    this.fleets = {};
    for (const [k, n] of Object.entries({ sedan: 40, hatch: 40, suv: 30, taxi: 24, van: 24, bus: 4, scooter: 60, delivery: 40, person: 70, student: 50, officer: 6, umbrella: 76 })) this.fleets[k] = new Fleet(scene, this.models[k], n, this.models.tex);
    this.populate(start);
    // Patrol NPCs use normal traffic lanes. They do not issue duplicate fines
    // alongside the chase vehicle and never get picked as offenders.
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    const d = c => Math.hypot(c.x - (start?.x ?? 0), c.z - (start?.z ?? 0));
    const sedans = this.cars.filter(c => c.kind === 'car' && !c.ring && !c.tunnel && c.model !== 'bus' && !c.mesh).sort((a,b) => d(a)-d(b));
    for (const c of [sedans[2], sedans[12]]) if (c) {
      c.patrol = true;
      c.mesh = bakeGroup(makeCar(0xffffff,{police:true}));
      scene.add(c.mesh);
    }
    this.shoppers = [];
    if (!world.map) {
      for (let i=0; i<16; i++) this.shoppers.push({
        ...this.look(), x:-G+16+17*(i>>2), z:24+(i%4)*15, direction:i%2 ? -1 : 1,
        aisle:24+15*(i%4)+((i>>2)-1.5)*1.15, pause:0, dodge:0, y:0, h:0, step:i,
      });
    }
    this.chasers = [0, 1, 2].map(() => this.look());
    for (let k = 0; k < 22; k++) this.peds.push({ ...this.look(), state: 'idle', timer: Math.random() * 3, x: 0, z: 0, h: 0, cw: null, dodge: 0 });
    for (let k = 0; k < 26; k++) this.strollers.push({ ...this.look(), x: 1e5, z: 1e5, h: 0, u: 0, dodge: 0, pause: 0 });
  }

  /** put the vehicles of 晴空市 on its streets */
  populate(start) {
    this.lanes = laneList();
    for (const lane of this.lanes) {
      const main = lane.c === 0;
      for (let k = 0; k < (main ? 3 : Math.random() < 0.5 ? 1 : 2); k++) this.add(lane, pickModel(), start);
      for (let k = 0; k < (main ? 3 : Math.random() < 0.5 ? 1 : 2); k++) this.add(lane, Math.random() < 0.3 ? 'delivery' : 'scooter', start);
    }
    this.add(this.lanes.find(l => l.axis === 'h' && l.c === 0 && l.dir === 1), 'bus', start);
    this.add(this.lanes.find(l => l.axis === 'v' && l.c === 0 && l.dir === -1), 'bus', start);
    // 國道車流：每車道 6 台，平均分布
    RING_LANES.forEach((r, li) => {
      const P = ringLen(r);
      for (let k = 0; k < 6; k++) {
        const car = this.vehicle(pickModel(), { ring: { r, P }, s: (k + li * 0.5) / 6 * P + Math.random() * 20, v: 22, vmax: li === 0 ? 27 + Math.random() * 3 : 23 + Math.random() * 3 });
        this.cars.push(car);
        this.placeRing(car);
      }
    });
    // A single pace car per traversal. Do not add it to the city when inactive.
    this.lead = this.vehicle('sedan', { tunnel: true, c1: rgb(0x67c8ec), mesh: { visible: false } });
    // garbage truck playing 給愛麗絲
    this.garbage = this.add(this.lanes.find(l => l.axis === 'h' && l.c === -G && l.dir === 1), 'garbage', start);
    this.garbage.stopEvery = 20;
    this.garbage.collecting = 0;
  }

  /** random appearance of a person */
  look() {
    const child = Math.random() < 0.2;
    return { model: child || Math.random() < 0.3 ? 'student' : 'person', c1: rgb(pick(SHIRT)), c2: rgb(pick(HAIR)), c3: rgb(pick(TROUSERS)), cu: rgb(pick(UMBRELLA)), s: child ? 0.8 : 0.94 + Math.random() * 0.12, speed: 1.3 + Math.random() * 0.5, step: Math.random() * 6 };
  }

  vehicle(model, props) {
    const m = this.models[model], two = model === 'scooter' || model === 'delivery', big = model === 'garbage';
    const paint = model === 'taxi' ? 0xffc91f : model === 'bus' ? 0xf4f7fb : pick(PAINT);
    return {
      model, kind: two ? 'scooter' : big ? 'garbage' : 'car', npc: true, x: 0, z: 0, h: 0, v: 6, lat: 0, baseLat: 0, r: two ? 0.6 : big ? 1.25 : m.width + 0.08,
      half: big ? 3.3 : m.half, width: big ? 1.15 : m.width, ind: 0, brake: false, sanbao: null, label: null, stuck: 0,
      c1: rgb(paint), c2: rgb(two ? pick(SHIRT) : model === 'bus' ? 0x1b5fd6 : pick(ROOF)), c3: rgb(pick(HELMET)), ...props,
    };
  }

  add(lane, model, start) {
    const two = model === 'scooter' || model === 'delivery';
    const lat = two ? lane.curb * 1.75 : 0;
    const car = this.vehicle(model, {
      lane, s: 0, lat, baseLat: lat, plan: null, path: null,
      vmax: two ? (11 + Math.random() * 5) * (model === 'delivery' ? 1.2 : 1) : model === 'garbage' ? 5 : model === 'bus' ? 9 : 9 + Math.random() * 4,
      runRed: model === 'delivery' && Math.random() < 0.3,
    });
    const end = lane.c === 0 ? lane.range - 10 : 2 * G - 14;
    for (let tries = 0; tries < 12; tries++) {
      const s = this.avoidIx(-end + Math.random() * end * 2);
      car.s = s;
      // leave room for the player's car and the camera, and between cars of the same lane
      if (start) {
        const go = lane.axis === 'v' ? start.z : start.x, across = lane.axis === 'v' ? start.x : start.z;
        if (Math.abs(lane.c - across) <= HALF && Math.abs(s - go) < 24) continue;
      }
      if (!this.cars.some(o => o.lane === lane && Math.abs(o.s - s) < o.half + car.half + 4 && Math.abs(o.lat - lat) < 1.4)) break;
    }
    if (model === 'garbage') { car.mesh = bakeGroup(makeGarbage()); this.scene.add(car.mesh); }
    this.cars.push(car);
    this.place(car);
    return car;
  }

  avoidIx(s) {
    const near = Math.round(s / G) * G;
    return Math.abs(s - near) < 18 ? near - (Math.sign(near) || 1) * 24 : s;
  }

  place(car) {
    const { lane } = car;
    if (lane.axis === 'v') { car.x = lane.pos + car.lat; car.z = car.s; car.h = lane.dir > 0 ? 0 : Math.PI; }
    else { car.x = car.s; car.z = lane.pos + car.lat; car.h = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  }

  /* ------------------------------------------------------------ 雪山隧道 pace car */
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
      // Leave room for an already moving car approaching from the city.
      lead.along = p.x + (p.vf > 5 ? 80 : 53) * dir;
      lead.lane = dir * (BORE + (Math.abs(p.z) > BORE ? 2.45 : -2.45));
      lead.dir = dir;
      lead.v = paceSpeed(0);
      lead.mesh.visible = true;
      this.cars.push(lead);
    }
    if (!lead.mesh.visible) return;
    const speed = paceSpeed((lead.along - start) * dir);
    lead.brake = speed < lead.v;
    lead.v = speed;
    lead.along += dt * lead.v * dir;
    Object.assign(lead, leadPose(lead.along, lead.lane, dir));
    if (lead.z < -120 || lead.x > PLAZA + 105) this.resetLead(true);
  }

  /* ------------------------------------------------------------ driving */
  /** speed that keeps clear of whatever is ahead */
  clearSpeed(car, all, fx, fz, gap, margin) {
    let target = Infinity;
    const look = 9 + car.v * 1.15 + car.half, passive = car.stuck > 7;
    for (const o of all) {
      if (o === car || (passive && o.npc)) continue;
      const dx = o.x - car.x, dz = o.z - car.z;
      if (Math.abs(dx) > look + 6 || Math.abs(dz) > look + 6) continue;
      const ahead = dx * fx + dz * fz;
      if (ahead <= 0) continue;
      const c = Math.abs(Math.cos((o.h ?? car.h) - car.h)), half = o.half ?? o.r, wide = o.width ?? Math.min(1, o.r);
      if (Math.abs(dx * fz - dz * fx) > car.width + wide * c + half * (1 - c) + margin) continue;
      const free = ahead - car.half - half * c - wide * (1 - c);
      if (free < look) target = Math.min(target, Math.max(0, free - gap) * 0.9);
    }
    return target;
  }

  /** people on a crosswalk ahead. rude: pushes through and stops only for somebody right in front of the bumper */
  yieldSpeed(car, fx, fz, rude = false) {
    let target = Infinity;
    for (const p of this.peds) {
      if (p.state !== 'cross') continue;
      const dx = p.x - car.x, dz = p.z - car.z, ahead = dx * fx + dz * fz - car.half;
      if (ahead > -0.5 && ahead < (rude ? 7 : 15) && Math.abs(dx * fz - dz * fx) < (rude ? car.width + 0.7 : 4.6)) target = Math.min(target, Math.max(0, ahead - 2.2) * 0.8);
    }
    return target;
  }

  /** choose the way out of the next junction once per junction */
  route(car) {
    const { lane } = car, j = nextJunction(lane, car.s);
    if (car.plan && car.plan.j === j) return car.plan;
    if (j === null) return (car.plan = { j, turn: 'end' });
    let ways = exitsAt(this.lanes, lane, j);
    const straight = ways.find(w => w.turn === 'straight'), signal = getIx(...(lane.axis === 'v' ? [lane.c, j] : [j, lane.c])).type === 'signal';
    if (car.kind === 'scooter' && signal) { const legal = ways.filter(w => w.turn !== 'left'); if (legal.length) ways = legal; } // direct left turns are what the two-stage rule forbids
    const keep = car.model === 'bus' || car.sanbao || car.runRed ? 1 : lane.c === 0 && Math.abs(j) === 2 * G ? 0.25 : 0.62;
    let way = straight && Math.random() < keep ? straight : pick(ways.filter(w => w !== straight));
    way ||= straight;
    const lat = car.kind === 'scooter' ? way.lane.curb * 1.75 : 0;
    return (car.plan = { j, turn: way.turn, lane: way.lane, lat, path: way.turn === 'straight' ? null : turnPath(lane, j, way.lane, car.baseLat, lat), wait: 0 });
  }

  oncoming(car, all, fx, fz) { // anything moving towards us that would cross a left turn
    return all.some(o => {
      if (o === car || o.path || !((o.v ?? o.speed ?? 0) > 1.5)) return false;
      const dx = o.x - car.x, dz = o.z - car.z, ahead = dx * fx + dz * fz, left = dx * fz - dz * fx;
      return ahead > 1 && ahead < 36 && left > 0.5 && left < 10 && Math.cos((o.h ?? 0) - car.h) < -0.7;
    });
  }

  drive(car, dt, t, all) {
    const { lane } = car, two = car.kind === 'scooter', sb = car.sanbao;
    let target = car.vmax, blink = 0;
    const fx = Math.sin(car.h), fz = Math.cos(car.h);
    if (car.path) {
      target = Math.min(target, car.path.c2 ? 3.5 : car.pathTurn === 'left' ? 6.5 : 5);
      blink = car.pathTurn === 'right' ? 2 : 1;
    } else {
      const plan = this.route(car), ix = plan.j === null ? null : lane.axis === 'v' ? getIx(lane.c, plan.j) : getIx(plan.j, lane.c);
      const toCentre = plan.j === null ? Infinity : (plan.j - car.s) * lane.dir;
      const lawless = car.runRed || sb?.type === 'redrun';
      if (ix && !lawless) {
        const dist = toCentre - (two ? STOP + 0.35 : BOX1 + 0.45) - car.half; // scooters stop in the 停等區, cars behind it
        if (ix.type === 'signal' && dist > -0.6 && dist < 34) {
          const L = lightFor(ix, lane.axis, t);
          if (L === 'r' || (L === 'y' && dist > car.v * car.v / 13)) target = Math.min(target, Math.max(0, dist - 0.1) * 0.9);
        } else if (ix.type === 'stop' && ix.minor === lane.axis && dist > -0.5 && dist < 20) {
          if (car.stopped !== plan) { target = Math.min(target, Math.max(0, dist) * 0.7); if (dist < 0.6 && car.v < 0.5) car.stopped = plan; } // a full stop, then go
        }
      }
      if (plan.turn === 'left' || plan.turn === 'right') {
        const dist = toCentre - 8; // the turn starts here
        if (toCentre < 48) blink = plan.turn === 'left' ? 1 : 2;
        target = Math.min(target, (plan.turn === 'left' ? 6.5 : 5) + Math.max(0, dist) * 0.5);
        if (plan.turn === 'left' && dist < 9 && dist > -0.5 && plan.wait < 9 && this.oncoming(car, all, fx, fz)) { plan.wait += dt; target = Math.min(target, Math.max(0, dist - 0.3)); }
        if (dist <= 0) { car.path = plan.path; car.pathTurn = plan.turn; car.next = plan; car.u = 0; }
      } else if (plan.turn === 'end' && (car.s - lane.dir * lane.range) * lane.dir >= 0) {
        const back = this.lanes.find(l => l.axis === lane.axis && l.c === lane.c && l.dir === -lane.dir) || lane;
        const lat = two ? back.curb * 1.75 : 0;
        car.path = uTurnPath(lane, back, car.lat, lat); car.pathTurn = 'left'; car.next = { lane: back, lat }; car.u = 0;
      }
    }
    // the garbage truck may be overtaken by nobody: everyone queues politely
    target = Math.min(target, this.clearSpeed(car, all, fx, fz, two ? 0.9 : 1.6, two ? 0.15 : 0.3), this.yieldSpeed(car, fx, fz, sb?.type === 'noyield'));
    if (car.kind === 'garbage') { // collection stops
      car.stopEvery -= dt;
      if (car.stopEvery < 0 && car.collecting <= 0 && !car.path && Math.abs(car.s % G) > 22 && Math.abs(car.s % G) < 78) { car.collecting = 7; car.stopEvery = 22; }
      if (car.collecting > 0) { car.collecting -= dt; target = 0; }
    }
    let lat = car.baseLat;
    const amb = this.amb; // pull over for an ambulance coming up from behind
    if (amb?.active && !car.path && amb.axis === lane.axis && amb.c === lane.c && amb.dir === lane.dir) {
      const rel = (car.s - amb.s) * lane.dir;
      if (rel > -8 && rel < 62) { lat = lane.curb * (two ? 2.1 : 1.55); target = Math.min(target, 2.5); blink = lane.curb * (lane.axis === 'v' ? -lane.dir : lane.dir) > 0 ? 2 : 1; }
    }
    if (sb) {
      sb.t -= dt;
      if ((sb.type === 'weave' || sb.type === 'drunk') && !car.path) { lat = Math.sin(t * 1.5 + car.s * 0.05) * 2.9; car.yawOff = Math.cos(t * 1.5) * 0.25 * lane.dir * (lane.axis === 'v' ? 1 : -1); }
      if (sb.type === 'hazard') { if (sb.t > 4 && !car.path) target = 0; lat = lane.curb * 1.4; blink = 3; }
      if (sb.type === 'redrun') target = Math.max(target, 14);
      if (sb.type === 'hasty' && target >= car.vmax) target = car.vmax * 1.55; // only on a clear road: junctions, people and other cars still count
      if (sb.type === 'brake') { sb.bt = (sb.bt ?? 3) - dt; if (sb.bt < 0) { sb.hold = 1.3; sb.bt = 2.5 + Math.random() * 3; } if (sb.hold > 0) { sb.hold -= dt; target = 0; car.v = Math.max(0, car.v - 25 * dt); } }
      if (sb.t <= 0) this.clearSanbao(car);
    }
    car.brake = target < car.v - 0.6 || (car.v < 0.4 && target < 0.5);
    car.v = approach(car.v, target, (two ? 6 : car.model === 'bus' ? 2.4 : 4) * dt, 11 * dt);
    car.ind = blink;
    car.stuck = car.v < 0.3 && car.path ? car.stuck + dt : Math.max(0, car.stuck - dt * 3); // two turning cars facing each other: one gives up waiting
    if (car.path) {
      const q = along(car.path, car.u);
      car.u += car.v * dt / Math.max(1, q.rate);
      if (car.u >= 1) {
        car.lane = car.next.lane; car.s = car.path.s1; car.lat = car.baseLat = car.next.lat;
        car.path = car.plan = null; car.yawOff = 0;
        this.place(car);
      } else { const n = along(car.path, car.u); car.x = n.x; car.z = n.z; car.h = n.h; }
      return;
    }
    car.lat += (lat - car.lat) * Math.min(1, dt * 2.2);
    car.s += car.v * lane.dir * dt;
    this.place(car);
  }

  update(dt, t, others, player) {
    this.updateLead(dt, player);
    const all = this.cars.concat(others);
    for (const car of this.cars) {
      if (car.tunnel) continue;
      if (car.ring) this.updateRing(car, dt, all); else this.drive(car, dt, t, all);
    }
    if (player.role !== 'walk') this.updateSanbao(dt, player);
    this.updatePeds(dt, t, player);
    this.updateStrollers(dt, player);
    for (const p of this.shoppers) {
      this.dodge(p,dt,player);
      p.pause -= dt;
      p.walking = p.pause < 0;
      p.z = p.aisle;
      if (p.walking) {
        p.h = p.direction * Math.PI/2;
        p.x += p.direction * p.speed * dt;
        p.step += dt * 6;
        if (p.x > -14 || p.x < -G+14) p.direction *= -1;
        if (Math.random() < dt * .12) p.pause = 1.2 + Math.random()*3;
      } else p.h = p.direction > 0 ? 0 : Math.PI;
    }
  }

  placeRing(car) {
    const q = ringPos(car.ring.r, car.s);
    car.x = q.x; car.z = q.z; car.h = q.h; car.toCorner = q.toCorner;
  }

  updateRing(car, dt, all) {
    const target = Math.min(car.vmax, 9 + car.toCorner * 0.55, // 轉角前減速
      this.clearSpeed(car, all, Math.sin(car.h), Math.cos(car.h), 7, 0.1));
    car.brake = target < car.v - 1.5;
    car.v = approach(car.v, target, 5 * dt, 14 * dt);
    car.s += car.v * dt;
    this.placeRing(car);
  }

  /** circles covering a vehicle's footprint, for collisions */
  static bodies(car) {
    if (!car.half || car.half <= car.r) return [{ x: car.x, z: car.z, r: car.r, car }];
    const n = car.half > 3 ? 5 : 2, reach = car.half - car.r, fx = Math.sin(car.h), fz = Math.cos(car.h), out = [];
    for (let k = 0; k < n; k++) { const o = -reach + 2 * reach * k / (n - 1); out.push({ x: car.x + fx * o, z: car.z + fz * o, r: car.r, car }); }
    return out;
  }

  /* ------------------------------------------------------------ 三寶 */
  setLabel(car, text, bg, scale) {
    if (car.label) { this.scene.remove(car.label); car.label.material.map.dispose(); car.label.material.dispose(); car.label = null; }
    if (text) { car.label = makeLabel(text, bg, '#fff', scale); this.scene.add(car.label); }
  }

  updateSanbao(dt, player) {
    this.sbTimer -= dt;
    for (const c of this.cars) if (c.sanbao && !SANBAO[c.sanbao.type][this.condition]) this.clearSanbao(c); // nobody is 沒開頭燈 once it is day again
    const active = this.cars.filter(c => c.sanbao);
    for (const c of active) {
      if (!c.sanbao.seen && Math.hypot(c.x - player.x, c.z - player.z) < 60) { c.sanbao.seen = true; this.events.sanbaoSeen?.(c); }
    }
    if (this.sbTimer > 0 || active.length >= 2) return;
    this.sbTimer = player.officer ? 6 : 14 + Math.random() * 12;
    const cands = this.cars.filter(c => !c.patrol && c.kind === 'car' && c.model !== 'bus' && !c.tunnel && !c.ring && !c.path && !c.sanbao && (() => { const d = Math.hypot(c.x - player.x, c.z - player.z); return d > 25 && d < 110; })());
    if (!cands.length) return;
    const distance = c => Math.hypot(c.x - player.x, c.z - player.z);
    const car = player.officer ? cands.sort((a,b) => distance(a)-distance(b))[0] : pick(cands);
    const type = sanbaoFor(this.condition);
    car.sanbao = { type, t: 28 + Math.random() * 12, reported: false };
    this.setLabel(car, (player.officer ? '巡邏目標・' : '三寶：') + SANBAO[type].name, '#ff4f6d', 1.15);
  }

  clearSanbao(car) {
    this.setLabel(car, null);
    car.sanbao = null; car.yawOff = 0;
  }

  /** dash-cam report: returns the reported 三寶 or a reason string */
  report(player) {
    const { target: best, inRange, duplicate } = patrolTarget(this.cars, player);
    if (!inRange) return duplicate ? 'dup' : 'none';
    best.sanbao.reported = true;
    this.setLabel(best, player.officer ? '已開單 ✔' : '已檢舉 ✔', '#2f9e6e', 1.1);
    best.sanbao.t = Math.min(best.sanbao.t, 6);
    return best;
  }

  /* ------------------------------------------------------------ people */
  dodge(p, dt, player) { // jump aside when a vehicle gets too close
    if (Math.abs(player.x - p.x) < 3.2 && Math.abs(player.z - p.z) < 3.2 && player.speed > 2 && p.dodge <= 0) p.dodge = 0.6;
    if (p.dodge > 0) p.dodge -= dt;
    p.y = p.dodge > 0 ? Math.sin((0.6 - p.dodge) / 0.6 * Math.PI) * 1.3 : 0;
  }

  updatePeds(dt, t, player) {
    const cws = this.world.crosswalks;
    for (const p of this.peds) {
      if (p.state === 'idle') {
        p.timer -= dt;
        if (p.timer > 0) continue;
        const near = cws.filter(c => Math.hypot((c.rect[0] + c.rect[1]) / 2 - player.x, (c.rect[2] + c.rect[3]) / 2 - player.z) < 130
          && this.peds.filter(q => q.cw === c && q.state !== 'idle').length < 2);
        if (!near.length) { p.timer = 1; continue; }
        const cw = pick(near);
        p.cw = cw;
        p.dirSign = Math.random() < 0.5 ? 1 : -1;
        const [x0, x1, z0, z1] = cw.rect;
        const lateral = 0.2 + Math.random() * 0.6;
        if (cw.walkAxis === 'x') { p.z = z0 + (z1 - z0) * lateral; p.x = p.dirSign > 0 ? x0 - 1.4 : x1 + 1.4; }
        else { p.x = x0 + (x1 - x0) * lateral; p.z = p.dirSign > 0 ? z0 - 1.4 : z1 + 1.4; }
        p.state = 'wait';
      } else if (p.state === 'wait') {
        // set off only with enough green left to reach the other side
        const ok = !p.cw.signal ? Math.random() < dt * 0.4 : lightFor(p.cw.ix, p.cw.pedAxis, t) === 'g' && lightLeft(p.cw.ix, p.cw.pedAxis, t) > 13 / p.speed - 1.5;
        if (ok) p.state = 'cross';
      } else {
        const step = p.speed * dt * p.dirSign;
        if (p.cw.walkAxis === 'x') p.x += step; else p.z += step;
        const [x0, x1, z0, z1] = p.cw.rect;
        const v = p.cw.walkAxis === 'x' ? p.x : p.z;
        const lo = p.cw.walkAxis === 'x' ? x0 : z0, hi = p.cw.walkAxis === 'x' ? x1 : z1;
        if (p.state === 'cross' && (p.dirSign > 0 ? v > hi + 0.3 : v < lo - 0.3)) { p.state = 'leave'; p.leave = 2.2; }
        if (p.state === 'leave') { p.leave -= dt; if (p.leave < 0) { p.state = 'idle'; p.cw = null; p.timer = 1 + Math.random() * 5; Object.assign(p, this.look()); } }
      }
      if (p.state === 'idle') continue;
      this.dodge(p, dt, player);
      p.walking = p.state !== 'wait';
      if (p.walking) p.step += dt * p.speed * 5.4;
      p.h = p.cw.walkAxis === 'x' ? (p.dirSign > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.dirSign > 0 ? 0 : Math.PI);
    }
  }

  /** people walking round the blocks near the player */
  updateStrollers(dt, player) {
    const side = G - 2 * KERB, per = 4 * side;
    for (const p of this.strollers) {
      const far = Math.max(Math.abs(p.x - player.x), Math.abs(p.z - player.z)) > 150;
      if (far) {
        if ((p.wait = (p.wait ?? Math.random()) - dt) > 0) continue;
        p.wait = 0.5 + Math.random();
        const near = [];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (Math.max(Math.abs(LINES[i] + G / 2 - player.x), Math.abs(LINES[j] + G / 2 - player.z)) < 130) near.push([LINES[i] + KERB, LINES[j] + KERB]);
        if (!near.length) continue;
        p.block = pick(near); p.u = Math.random() * per; p.way = Math.random() < 0.5 ? 1 : -1; p.fresh = true;
      }
      if (!p.block) continue;
      if (p.pause > 0) p.pause -= dt;
      else { p.u += p.way * p.speed * 0.85 * dt; p.step += dt * p.speed * 4.8; if (Math.random() < dt * 0.03) p.pause = 1.5 + Math.random() * 3; }
      const u = ((p.u % per) + per) % per, k = Math.floor(u / side), v = u - k * side, [bx, bz] = p.block;
      p.x = bx + (k === 0 ? v : k === 1 ? side : k === 2 ? side - v : 0);
      p.z = bz + (k === 0 ? 0 : k === 1 ? v : k === 2 ? side : side - v);
      p.h = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][k] + (p.way < 0 ? Math.PI : 0);
      p.walking = p.pause <= 0;
      if (p.fresh) { p.fresh = false; if (Math.hypot(p.x - player.x, p.z - player.z) < 35) { p.x = 1e5; p.block = null; continue; } } // never pop up in view
      this.dodge(p, dt, player);
    }
  }

  /**
   * Is somebody on crosswalk cw in the way of a vehicle at p? People who have already walked past its path, or
   * who are still more than about two lanes away, do not count. Without p: anybody on the crosswalk.
   */
  crossingOn(cw, p = null) {
    const [x0, x1, z0, z1] = cw.rect;
    return this.peds.some(q => {
      if (q.cw !== cw || q.state !== 'cross' || q.x < x0 - 0.3 || q.x > x1 + 0.3 || q.z < z0 - 0.3 || q.z > z1 + 0.3) return false;
      if (!p) return true;
      const gap = (cw.walkAxis === 'x' ? p.x - q.x : p.z - q.z) * q.dirSign; // > 0: walking towards the vehicle's path
      return gap > -1.6 && gap < 6;
    });
  }

  /* ------------------------------------------------------------ drawing */
  /** view: { x, z, fx, fz } of the camera; night 0–1; rain 0–1; blink: indicators lit; fx: ground decals */
  draw(view, { night, rain, blink, t, fx }) {
    const F = this.fleets;
    for (const k in F) F[k].begin();
    const seen = (o, m) => {
      const dx = o.x - view.x, dz = o.z - view.z, a = dx * view.fx + dz * view.fz;
      if (view.light) {
        const width = a < 0 && view.back ? Math.max(16, -a * 1.2) : Math.max(16, a * view.spread + 9);
        if (a < -(view.back || 12) || Math.abs(dx * view.fz - dz * view.fx) > width) return false;
        m = Math.min(m,view.far);
      }
      return a > -(view.back || 45) && dx * dx + dz * dz < m * m;
    };
    const on = Math.max(night, rain * 0.8), head = 0.8 + on * 1.7, tail = 0.5 + on * 0.75;
    for (const c of this.cars) {
      if (c.label) { c.label.position.set(c.x, (c.model === 'bus' ? 4.6 : 3.3), c.z); c.label.visible = seen(c, 200); }
      const vis = seen(c, 330);
      if (c.mesh?.position) {
        c.mesh.visible = vis;
        if (c.patrol) {
          const lights = c.mesh.userData.beacon;
          lights.red.visible = lights.blue.visible = this.calm.matches || (t % 3) < .28;
        }
        c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = c.h;
        setIndicators(c.mesh, c.collecting > 0 || c.ind === 1, c.collecting > 0 || c.ind === 2, blink);
        if (vis) for (const w of c.mesh.userData.wheels) w.rotation.x = c.s * c.lane.dir / 0.44;
      }
      if (!vis) continue;
      const h = c.h + (c.yawOff || 0), two = c.kind === 'scooter', unlit = c.sanbao?.type === 'dark';
      if (!c.mesh?.position) {
        const tube = c.tunnel && c.x >= PORTAL && c.x <= EXIT;
        const L = blink && (c.ind & 1) ? 2.6 : 0.42, R = blink && (c.ind & 2) ? 2.6 : 0.42;
        const lean = c.path && two ? (c.pathTurn === 'left' ? -0.18 : 0.18) : 0;
        F[c.model].put(c.x, 0, c.z, h, { c1: c.c1, c2: c.c2, c3: c.c3, lamp: [unlit ? 0.3 : tube ? 2.5 : head, c.brake ? 3.2 : unlit ? 0.25 : tube ? 1.4 : tail, L, R], pitch: c.brake && c.v > 2 ? 0.02 : 0, roll: lean });
      }
      if (fx) {
        fx.blob(c.x, c.z, h, c.width + 0.25, c.half + 0.25, two ? 0.3 : 0.42);
        if (on > 0.25 && !unlit) {
          fx.beam(c.x, c.z, h, c.half, two ? 0.55 : 1, on);
          const lights = this.models[c.model]?.lightCenters;
          if (lights && seen(c, 145)) fx.runningLights(c, h, lights, on);
        }
      }
    }
    const person = (p, y, walking) => {
      F[p.model].put(p.x, y, p.z, p.h, { c1: p.c1, c2: p.c2, c3: p.c3, swing: walking ? Math.sin(p.step) * 0.62 : 0, s: p.s });
      if (rain > 0.35) F.umbrella.put(p.x, y, p.z, p.h, { c1: p.cu, s: p.s });
      fx?.blob(p.x, p.z, 0, 0.36, 0.36, 0.3, y > 0.1 ? 0.225 : 0.09);
    };
    for (const p of this.peds) if (p.state !== 'idle' && seen(p, 190)) person(p, p.y + (p.state === 'wait' || p.state === 'leave' ? 0.2 : 0), p.walking);
    for (const p of this.shoppers) if (seen(p,140)) person(p, p.y + .21, p.walking);
    for (const p of this.strollers) if (p.block && seen(p, 190)) person(p, p.y + 0.2, p.walking);
    const g = this.garbage;
    if (g.collecting > 0 && seen(g, 150)) this.chasers.forEach((p, k) => { // neighbours running after the garbage truck
      const [gx, gz] = laneVec(g.lane), back = 3.8 + k * 1.1, side = (k - 1) * 1.1 + g.lane.curb * 2.6, v = g.lane.axis === 'v';
      p.x = g.x - gx * back + (v ? side : 0); p.z = g.z - gz * back + (v ? 0 : side); p.h = g.h; p.step = t * 11 + k;
      person(p, Math.abs(Math.sin(t * 8 + k)) * 0.2, true);
    });
    for (const o of this.extras || []) if (seen(o, 190)) F[o.model].put(o.x, o.y ?? 0.2, o.z, o.h, o);
    for (const k in F) F[k].end();
  }
}
