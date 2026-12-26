// 信義區的車流與行人：車子沿真實道路圖開，看號誌、選車道、轉彎，離玩家太遠就換到附近的路口再出發。
import { Traffic, pick, pickModel, approach } from './traffic.js';
import { makeGarbage } from './vehicles.js';
import { bakeGroup } from './fleet.js';
import { wrap, lightFor, lightLeft, BOX } from './xinyi-map.js';

const NEAR = 70, FAR = 330;           // metres from the player where vehicles appear / are taken away
const bez = (P, u) => { const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; return [P[0] * a + P[2] * b + P[4] * c + P[6] * d, P[1] * a + P[3] * b + P[5] * c + P[7] * d]; };

export class XinyiTraffic extends Traffic {
  populate(start) {
    this.map = this.world.map;
    this.usable = this.map.ways.filter(w => w && w.hi - w.lo > 18);
    this.near = [];
    const add = (model, n) => { for (let k = 0; k < n; k++) this.join(model, start); };
    add('bus', 3); for (let k = 0; k < 52; k++) this.join(pickModel(), start);
    add('scooter', 26); add('delivery', 9); add('garbage', 1);
    this.garbage = this.cars[this.cars.length - 1]; this.garbage.collecting = 0;
    this.lead = { mesh: { visible: false } };
  }
  resetLead() {}

  join(model, start) {
    const two = model === 'scooter' || model === 'delivery';
    const car = this.vehicle(model, {
      lane: { dir: 1 }, way: null, s: 0, k: 0, go: null, path: null, wait: 0, idle: 0,
      pace: two ? 0.95 + Math.random() * 0.2 : model === 'bus' ? 0.75 : model === 'garbage' ? 0.55 : 0.82 + Math.random() * 0.25,
      runRed: model === 'delivery' && Math.random() < 0.2,
    });
    if (model === 'garbage') { car.mesh = bakeGroup(makeGarbage()); this.scene.add(car.mesh); }
    this.cars.push(car);
    this.enter(car, start, true);
  }

  /** put a vehicle on a street around the player, out of sight */
  enter(car, p, first = false) {
    const wide = car.model === 'bus' || car.kind === 'garbage';
    for (let tries = 0; tries < 24; tries++) {
      const way = pick(this.usable);
      if (wide && !way.e.major || Math.random() > (way.e.c === 0 ? 1 : way.e.c < 3 ? 0.8 : 0.22) || way.e.L < Math.random() * 160) continue;
      const s = way.lo + 4 + Math.random() * (way.hi - way.lo - 8), k = car.kind === 'scooter' || wide ? way.n - 1 : Math.floor(Math.random() * way.n);
      const lat = this.laneLat(car, way, k), [x, z, h] = this.map.at(way, s, lat), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d > FAR - 20 || d < (first ? 16 : NEAR)) continue;
      if (!first && d < 210 && (dx * Math.sin(p.h) + dz * Math.cos(p.h)) / d > 0.55) continue; // in front of the windscreen
      if (this.cars.some(o => o !== car && o.way && Math.abs(o.x - x) < 9 && Math.abs(o.z - z) < 9)) continue;
      Object.assign(car, { way, s, k, lat, x, z, h, v: way.e.limit / 3.6 * 0.6, go: null, path: null, wait: 0, idle: 0, ind: 0, out: false });
      return true;
    }
    Object.assign(car, { x: 1e5, z: 1e5, way: null, out: true });
    return false;
  }
  laneLat(car, way, k) { return this.map.lane(way, k) + (car.kind === 'scooter' ? 0.75 : 0); }

  /** decide once per street where to go next, and which lane that needs */
  plan(car) {
    const { way } = car;
    if (car.go?.from === way) return car.go;
    const all = this.map.exits(way), two = car.kind === 'scooter';
    let list = two && way.light?.box ? all.filter(o => o.turn !== 'left') : all;     // two-stage left turns: riders simply go straight on
    if (car.model === 'bus' || car.kind === 'garbage') list = all.filter(o => o.way.e.major);
    if (!list.length) list = all;
    const straight = list.find(o => o.turn === 'straight');
    const o = !list.length ? null : straight && (car.sanbao || Math.random() < 0.62) ? straight : pick(list);
    let k = car.k;
    if (o?.turn === 'left' && !two) k = 0; else if (o?.turn === 'right') k = way.n - 1;
    return (car.go = { from: way, exit: o, turn: o ? o.turn : 'end', k });
  }

  /** the curve from the end of this street into the next one */
  curve(car, go) {
    const to = go.exit.way, k = car.kind === 'scooter' || go.turn === 'right' ? to.n - 1 : go.turn === 'left' ? 0 : Math.min(car.k, to.n - 1);
    const lat = this.laneLat(car, to, k), [bx, bz, bh] = this.map.at(to, to.lo, lat), ax = car.x, az = car.z, d = Math.hypot(bx - ax, bz - az);
    car.k = k;
    if (d < 2.5) return null;
    const m = d * (go.turn === 'straight' ? 0.36 : 0.42), P = [ax, az, ax + Math.sin(car.h) * m, az + Math.cos(car.h) * m, bx - Math.sin(bh) * m, bz - Math.cos(bh) * m, bx, bz];
    let L = 0, [x, z] = P; for (let i = 1; i <= 10; i++) { const [X, Z] = bez(P, i / 10); L += Math.hypot(X - x, Z - z); x = X; z = Z; }
    return { P, L, to, lat };
  }

  drive(car, dt, t, all, player) {
    const { map } = this, sb = car.sanbao, two = car.kind === 'scooter', fx = Math.sin(car.h), fz = Math.cos(car.h);
    let target = Math.min(car.way.e.limit, 50) / 3.6 * car.pace, blink = 0, queue = false;
    const go = this.plan(car), left = car.path ? 0 : car.way.hi - car.s;
    if (car.path) {
      if (car.pathTurn !== 'straight') { target = Math.min(target, car.pathTurn === 'left' ? 6.8 : 5); blink = car.pathTurn === 'left' ? 1 : 2; }
    } else {
      const L = map.lightAhead(car.way, car.s, 55), lawless = car.runRed || sb?.type === 'redrun';
      if (L && !lawless) {
        const d = L.dist - (L.box && !two ? BOX + 0.3 : 0.4) - car.half, st = lightFor(L.ix, L.phase, t);
        if (d > -1.2 && (st === 'r' || (st === 'y' && d > car.v * car.v / 13) || (d < 12 && this.jammed(car, go)))) { target = Math.min(target, Math.max(0, d) * 0.7); queue = d < 40; }
      }
      if (go.turn !== 'straight' && left < 55) {
        blink = go.turn === 'left' || go.turn === 'back' ? 1 : go.turn === 'right' ? 2 : 0;
        target = Math.min(target, (go.turn === 'right' ? 5 : 6.5) + Math.max(0, left - 2) * 0.35);
      }
      if (go.exit && left < 9 && car.wait < 8) {
        const minor = !car.way.light && go.exit.way.e.c < car.way.e.c; // a lane joining a street gives way
        if (go.turn === 'left' && this.oncoming(car, all, fx, fz) || minor && this.busy(car, all, fx, fz)) { car.wait += dt; target = Math.min(target, Math.max(0, left - 0.6)); }
      }
      if (go.turn === 'end') target = Math.min(target, 9);
    }
    const free = this.clearSpeed(car, this.near, fx, fz, two ? 0.9 : 1.7, two ? 0.1 : 0.22);
    target = Math.min(target, free, this.yieldSpeed(car, fx, fz, sb?.type === 'noyield'));
    let lat = car.way && !car.path ? this.laneLat(car, car.way, car.k) : 0;
    if (!car.path && go.k !== car.k && left > 12 && this.gap(car, Math.sign(go.k - car.k))) car.k += Math.sign(go.k - car.k);
    if (sb) {
      sb.t -= dt;
      if (sb.type === 'weave' || sb.type === 'drunk') { lat += Math.sin(t * 1.5 + car.s * 0.05) * 1.5; car.yawOff = -Math.cos(t * 1.5) * 0.2; }
      if (sb.type === 'hazard') { if (sb.t > 4 && !car.path) target = 0; blink = 3; }
      if (sb.type === 'hasty' && target > 9) target *= 1.5;
      if (sb.type === 'brake') { sb.bt = (sb.bt ?? 3) - dt; if (sb.bt < 0) { sb.hold = 1.3; sb.bt = 2.5 + Math.random() * 3; } if (sb.hold > 0) { sb.hold -= dt; target = 0; car.v = Math.max(0, car.v - 25 * dt); } }
      if (sb.t <= 0) this.clearSanbao(car);
    }
    car.brake = target < car.v - 0.6 || (car.v < 0.4 && target < 0.5);
    car.v = approach(car.v, target, (two ? 4.5 : car.model === 'bus' ? 1.8 : 3) * dt, 11 * dt);
    car.ind = blink;
    car.idle = car.v < 0.3 && !queue ? car.idle + dt : 0;
    // a knot in the junction: after a while slip through the others for a few seconds instead of blocking it for good
    const mine = (player.x - car.x) * fx + (player.z - car.z) * fz, held = mine > -4 && Math.hypot(player.x - car.x, player.z - car.z) < 16; // the player is in the way: just wait
    if (car.idle > 6 && !held && (car.path || left < 6)) { car.ghost = 5; car.idle = 0; }
    car.ghost = Math.max(0, (car.ghost || 0) - dt); car.stuck = car.ghost > 0 ? 99 : 0;
    const px = car.x, pz = car.z;
    if (car.path) {
      const c = car.path; car.u = Math.min(1, car.u + car.v * dt / c.L);
      [car.x, car.z] = bez(c.P, car.u);
      const [nx, nz] = bez(c.P, Math.min(1, car.u + 0.02)); if (car.u < 0.98) car.h = Math.atan2(nx - car.x, nz - car.z);
      if (car.u >= 1) { car.way = c.to; car.s = c.to.lo; car.lat = c.lat; car.path = null; }
      return;
    }
    car.s += car.v * dt; car.lat += Math.max(-1.3 * dt, Math.min(1.3 * dt, lat - car.lat)) * Math.min(1, 0.2 + car.v / 6);
    if (car.s >= car.way.hi) {
      if (!go.exit) { this.leave(car, player); return; }
      [car.x, car.z, car.h] = map.at(car.way, car.way.hi, car.lat);
      const c = this.curve(car, go);
      car.pathTurn = go.turn === 'back' ? 'left' : go.turn; car.wait = 0;
      if (c) { car.path = c; car.u = 0; return; }
      car.way = go.exit.way; car.s = car.way.lo; car.lat = this.laneLat(car, car.way, car.k);
    }
    const [x, z, h] = map.at(car.way, car.s, car.lat);
    car.x = x; car.z = z; car.h += wrap(h - car.h) * Math.min(1, dt * 6);
    if (Math.hypot(x - px, z - pz) > 6) car.h = h;
  }
  /** 路口淨空: is the way out of the junction, or the junction itself, blocked by standing traffic? */
  jammed(car, go) {
    if (!go.exit) return false;
    const to = go.exit.way, k = Math.min(go.k, to.n - 1), room = car.half * 2 + 3;
    const [x, z] = this.map.at(to, to.lo, this.map.lane(to, k)), mx = (x + car.x) / 2, mz = (z + car.z) / 2;
    return this.near.some(o => {
      if (o === car || (o.v ?? o.speed ?? 0) > 1.2) return false;
      if (o.way === to && !o.path) return o.s - o.half - to.lo < room && Math.abs(o.lat - this.map.lane(to, k)) < 2;
      return !!o.path && Math.hypot(o.x - mx, o.z - mz) < 9;
    });
  }
  /** a lane change is possible when nobody drives beside */
  gap(car, side) {
    const fx = Math.sin(car.h), fz = Math.cos(car.h);
    return !this.near.some(o => { if (o === car) return false; const dx = o.x - car.x, dz = o.z - car.z, a = dx * fx + dz * fz, r = -dx * fz + dz * fx; return Math.abs(a) < 8 && r * side > 0.4 && r * side < 4.4; });
  }
  busy(car, all, fx, fz) {
    const x = car.x + fx * 9, z = car.z + fz * 9;
    return all.some(o => { const v = o.v ?? o.speed ?? 0; if (o === car || v < 2) return false; const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); return d < 24 && Math.abs(Math.cos((o.h ?? 0) - car.h)) < 0.75 && (dx * Math.sin(o.h) + dz * Math.cos(o.h)) / (d || 1) > 0.6; });
  }
  leave(car, player) { this.clearSanbao(car); this.enter(car, player); }

  update(dt, t, others, player) {
    const all = this.cars.concat(others), seen = (o) => Math.abs(o.x - player.x) < FAR + 40 && Math.abs(o.z - player.z) < FAR + 40;
    this.near = all.filter(seen);
    for (const car of this.cars) {
      const d = Math.hypot(car.x - player.x, car.z - player.z);
      if (car.out || d > FAR || (car.idle > 22 && d > 60)) { this.leave(car, player); continue; }
      this.drive(car, dt, t, all, player);
    }
    if (player.role !== 'walk') this.updateSanbao(dt, player);
    this.updatePeds(dt, t, player);
    this.updateStrollers(dt, player);
  }

  /* ---------------------------------------------------------------- people */
  updatePeds(dt, t, player) {
    for (const p of this.peds) {
      if (p.state === 'idle') {
        if ((p.timer -= dt) > 0) continue;
        const near = this.map.crossings.filter(c => { const d = Math.hypot((c.a[0] + c.b[0]) / 2 - player.x, (c.a[1] + c.b[1]) / 2 - player.z); return d < 120 && !c.diag && this.peds.filter(q => q.cw === c && q.state !== 'idle').length < 3; });
        if (!near.length) { p.timer = 1; continue; }
        p.cw = pick(near); p.dirSign = Math.random() < 0.5 ? 1 : -1; p.u = p.dirSign > 0 ? -1.2 : p.cw.L + 1.2; p.side = (Math.random() - 0.5) * 2.6;
        p.fast = Math.max(p.speed, Math.min(2.5, p.cw.L / 15)); p.state = 'wait'; this.stand(p);
        if (Math.hypot(p.x - player.x, p.z - player.z) < 22) { p.state = 'idle'; p.cw = null; p.timer = 0.5; } // never pop up beside the car
        continue;
      }
      const c = p.cw;
      if (p.state === 'wait') {
        const ok = !c.ix ? Math.random() < dt * 0.35 && !this.near.some(o => (o.v ?? o.speed ?? 0) > 3 && Math.hypot(o.x - p.x, o.z - p.z) < 26) : lightFor(c.ix, 1 - c.phase, t) === 'g' && lightLeft(c.ix, 1 - c.phase, t) > c.L / p.fast - 1;
        if (ok) p.state = 'cross';
      } else {
        p.u += p.fast * dt * p.dirSign;
        if (p.state === 'cross' && (p.u > c.L + 0.4 || p.u < -0.4) && (p.dirSign > 0) === (p.u > 0)) { p.state = 'leave'; p.leave = 1.6; }
        if (p.state === 'leave' && (p.leave -= dt) < 0) { p.state = 'idle'; p.cw = null; p.timer = 1 + Math.random() * 4; Object.assign(p, this.look()); continue; }
      }
      this.stand(p); this.dodge(p, dt, player);
      p.walking = p.state !== 'wait'; if (p.walking) p.step += dt * p.fast * 5;
    }
  }
  stand(p) { const c = p.cw; p.x = c.a[0] + c.ux * p.u - c.uz * p.side; p.z = c.a[1] + c.uz * p.u + c.ux * p.side; p.h = Math.atan2(c.ux * p.dirSign, c.uz * p.dirSign); }

  updateStrollers(dt, player) {
    for (const p of this.strollers) {
      if (!p.block || Math.hypot(p.x - player.x, p.z - player.z) > 150) {
        if ((p.wait = (p.wait ?? Math.random()) - dt) > 0) continue;
        p.wait = 0.15 + Math.random() * 0.4; p.block = null;
        const a = Math.random() * 6.283, r = 40 + Math.random() * 85, at = this.map.near(player.x + Math.sin(a) * r, player.z + Math.cos(a) * r, 12)[0], way = at && this.map.ways[at.e.id * 2 + (!at.e.one && Math.random() < 0.5 ? 1 : 0)];
        if (!way || way.hi - way.lo < 12) continue;
        const s = way.back ? way.L - at.s : at.s, side = at.e.one && Math.random() < 0.5 ? -1 : 1, lat = side * ( way.e.w / 2 + (way.e.major ? 2.4 + Math.random() * 1.2 : 0.7)), [x, z] = this.map.at(way, s, lat), d = Math.hypot(x - player.x, z - player.z);
        if (s < way.lo || s > way.hi || d > 130 || d < 38 || this.map.on('road', x, z)) continue;
        Object.assign(p, { block: way, along: s, lat, way: Math.random() < 0.5 ? 1 : -1, pause: 0, x, z });
      }
      const w = p.block;
      if (p.pause > 0) p.pause -= dt;
      else { p.along += p.way * p.speed * 0.85 * dt; p.step += dt * p.speed * 4.8; if (Math.random() < dt * 0.03) p.pause = 1.5 + Math.random() * 3; }
      if (p.along < w.lo + 2) p.way = 1; else if (p.along > w.hi - 2) p.way = -1;
      const [x, z, h] = this.map.at(w, p.along, p.lat); p.x = x; p.z = z; p.h = p.way > 0 ? h : h + Math.PI; p.walking = p.pause <= 0;
      this.dodge(p, dt, player);
    }
  }

  /** is somebody on crossing c in the way of a vehicle at p? (see Traffic.crossingOn) */
  crossingOn(c, p = null) {
    return this.peds.some(q => {
      if (q.cw !== c || q.state !== 'cross') return false;
      if (!p) return true;
      const gap = ((p.x - q.x) * c.ux + (p.z - q.z) * c.uz) * q.dirSign;
      return gap > -1.6 && gap < 6;
    });
  }
}
