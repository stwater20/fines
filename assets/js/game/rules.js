// Violation detection — every rule maps to a slug in violations-data.js
import { roadInfo, zoneAt, laneDir, lightFor, ONE_WAY_X, HALF } from './world.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// This buffer is for the simulation. It does not define a legal tolerance.
const TOL = 10;

export class Rules {
  constructor(world, traffic, report, onEvent = () => {}) {
    this.onEvent = onEvent;
    this.yieldCool = new Map();
    this.world = world;
    this.traffic = traffic;
    this.report = (slug, data = {}) => {
      const now = this.t;
      if ((this.cool[slug] || -1e9) > now) return;
      this.cool[slug] = now + (data.cool ?? 10);
      report(slug, data);
    };
    this.cool = {};
    this.t = 0;
    this.prev = null;
    this.entry = null;
    this.timers = {};
    this.lastSlow = { x: 0, z: 0, t: -99 };
    this.yaw = [];
    this.flips = [];
    this.lastSteerSign = 0;
    this.accident = null;
    this.dyFlag = false;
    this.cwCool = new Map();
  }

  timer(key, cond, dt) {
    this.timers[key] = cond ? (this.timers[key] || 0) + dt : 0;
    return this.timers[key];
  }

  /** p: player state. suppress: true while being pulled over (no new parking etc.) */
  update(dt, p, suppress) {
    this.t += dt;
    const rider = p.role === 'scooter';
    const kmh = p.kmh;
    const info = roadInfo(p.x, p.z);
    const zone = zoneAt(p.x, p.z);
    const vx = p.vx, vz = p.vz;
    if (kmh < 3) this.lastSlow = { x: p.x, z: p.z, t: this.t };

    /* --- intersections: red light, stop sign, turn signal --- */
    if (info.type === 'intersection' && (!this.prev || this.prev.type !== 'intersection')) {
      const axis = Math.abs(vx) > Math.abs(vz) ? 'h' : 'v';
      const ix = info.ix;
      const e = { ix, h0: p.h, axis, sigL: p.sigL, sigR: p.sigR, red: false };
      if (ix && ix.type === 'signal' && kmh > 2) e.red = lightFor(ix, axis, this.world.time) === 'r';
      if (ix && ix.type === 'stop' && ix.minor === axis && kmh > 2) {
        const d = Math.hypot(this.lastSlow.x - p.x, this.lastSlow.z - p.z);
        if (d > 18 || this.t - this.lastSlow.t > 10) this.report('stop-sign');
      }
      this.entry = e;
    }
    if (this.entry) {
      if (p.sigL) this.entry.sigL = true;
      if (p.sigR) this.entry.sigR = true;
    }
    if (info.type !== 'intersection' && this.prev && this.prev.type === 'intersection' && this.entry) {
      const d = wrap(p.h - this.entry.h0);
      const turn = d > 0.8 ? 'left' : d < -0.8 ? 'right' : 'straight';
      if (this.entry.red) this.report(turn === 'right' ? 'red-light-right-turn' : 'red-light');
      if (turn !== 'straight' && kmh > 3) {
        const ok = turn === 'left' ? this.entry.sigL : this.entry.sigR;
        if (!ok) this.report('no-turn-signal'); else this.onEvent('signalTurn');
        p.cancelSignals = true;
      }
      this.entry = null;
    }

    /* --- lanes: wrong-way, double yellow, u-turn --- */
    let wrongWay = false;
    if (info.type === 'road') {
      const along = info.axis === 'v' ? vz : vx;
      if (Math.abs(along) > 2) {
        const travel = Math.sign(along);
        const oneWay = info.axis === 'v' && info.c === ONE_WAY_X && !info.spur;
        if (oneWay) wrongWay = travel > 0;
        else {
          const wrongLane = travel !== laneDir(info.axis, info.off) && Math.abs(info.off) > 0.8;
          wrongWay = wrongLane;
          if (info.c === 0) {
            if (wrongLane && Math.abs(info.off) > 1.2 && !this.dyFlag) { this.dyFlag = true; this.report('double-yellow', { cool: 4 }); }
            if (!wrongLane) this.dyFlag = false;
          }
        }
      }
      if (info.c === 0) {
        this.yaw.push([this.t, wrap(p.h - (this.prevH ?? p.h))]);
        while (this.yaw.length && this.yaw[0][0] < this.t - 6) this.yaw.shift();
        const sum = this.yaw.reduce((a, b) => a + b[1], 0);
        if (Math.abs(sum) > 2.6) { this.report('illegal-u-turn'); this.yaw = []; }
      } else this.yaw = [];
    } else if (info.type === 'ring') {
      wrongWay = (vx * info.dir[0] + vz * info.dir[1]) < -2;
    }
    if (info.type !== 'road' || info.c !== 0) this.yaw = info.type === 'intersection' ? this.yaw : [];
    if (info.type !== 'intersection' && this.timer('wrong', wrongWay, dt) > 2.5) { this.report('wrong-way'); this.timers.wrong = 0; }

    /* --- sidewalk --- */
    if (this.timer('side', (info.type === 'sidewalk' || info.type === 'block') && kmh > 3, dt) > 1.5) this.report('sidewalk-driving');

    /* --- speed --- */
    if (rider && zone.highway) {
      if (this.prev?.type !== 'ring') this.report('scooter-highway', { cool: 0 });
      this.timers.sp = 0;
    } else if (zone.highway) {
      if (this.timer('hs', kmh > zone.limit + TOL, dt) > 1.5) this.report(kmh - zone.limit > 40 ? 'severe-speeding' : 'highway-speed', { excess: kmh - zone.limit });
      if (this.timer('hl', kmh < zone.min && kmh > 5, dt) > 5) { this.report('highway-speed', { low: true }); this.timers.hl = 0; }
      if (this.timer('sh', info.type === 'ring' && info.shoulder && kmh > 5, dt) > 1.5) this.report('highway-shoulder');
    } else {
      this.timers.hs = this.timers.hl = this.timers.sh = 0;
      if (this.timer('sp', kmh > zone.limit + TOL, dt) > 1.5) {
        const excess = kmh - zone.limit;
        if (excess > 40) this.report('severe-speeding', { excess, cool: 12 });
        else this.report('speeding', { excess, cool: 12 });
      }
    }

    /* --- in-car behaviour --- */
    if (rider && this.timer('helmet', !p.helmet && kmh > 5, dt) > 2) this.report('scooter-helmet', { cool: 25 });
    if (!rider && this.timer('belt', !p.belt && kmh > 10, dt) > 6) this.report('seatbelt', { cool: 25 });
    if (this.timer('phone', p.phone && kmh > 3, dt) > 3) this.report(rider ? 'scooter-phone' : 'phone-while-driving', { cool: 15 });
    if (p.drunk > 0 && kmh > 5 && !p.duiReported) { p.duiReported = true; this.report(rider ? 'scooter-dui' : 'drunk-driving', { cool: 1 }); }

    /* --- dangerous driving: handbrake drift / zig-zag --- */
    if (this.timer('drift', p.handbrake && kmh > 45 && Math.abs(p.vl) > 2.5, dt) > 0.7) this.report('dangerous-driving', { cool: 15 });
    const s = Math.abs(p.steerIn) > 0.5 ? Math.sign(p.steerIn) : 0;
    if (s && s !== this.lastSteerSign && kmh > 50) { this.flips.push(this.t); this.lastSteerSign = s; }
    while (this.flips.length && this.flips[0] < this.t - 3) this.flips.shift();
    if (this.flips.length >= 5) { this.report('dangerous-driving', { cool: 15 }); this.flips = []; }

    /* --- pedestrians on crosswalks --- */
    if (kmh > 5) {
      for (const cw of this.world.crosswalks) {
        const [x0, x1, z0, z1] = cw.rect;
        if (p.x < x0 - 1 || p.x > x1 + 1 || p.z < z0 - 1 || p.z > z1 + 1) continue;
        if ((this.cwCool.get(cw.id) || 0) > this.t) continue;
        if (this.traffic.crossingOn(cw)) { this.cwCool.set(cw.id, this.t + 6); this.report('pedestrian-yield', { cool: 3 }); }
      }
    }

    /* --- stopping for pedestrians (achievement) & scooter box --- */
    if (kmh < 3) {
      for (const cw of this.world.crosswalks) {
        const cx = (cw.rect[0] + cw.rect[1]) / 2, cz = (cw.rect[2] + cw.rect[3]) / 2;
        if (Math.hypot(cx - p.x, cz - p.z) > 13 || (this.yieldCool.get(cw.id) || 0) > this.t) continue;
        if (this.traffic.crossingOn(cw)) { this.yieldCool.set(cw.id, this.t + 15); this.onEvent('yield'); }
      }
    }
    let inBox = false;
    if (!rider && kmh < 2 && !suppress) {
      for (const b of this.world.scooterBoxes) {
        const [x0, x1, z0, z1] = b.rect;
        if (p.x >= x0 - 0.6 && p.x <= x1 + 0.6 && p.z >= z0 - 0.6 && p.z <= z1 + 0.6 && lightFor(b.ix, b.axis, this.world.time) !== 'g') { inBox = true; break; }
      }
    }
    if (this.timer('sbox', inBox, dt) > 2.5) { this.report('scooter-box', { cool: 15 }); this.timers.sbox = -20; }

    /* --- red curb parking --- */
    let onRed = false;
    if (!suppress && info.type === 'road' && kmh < 1) {
      onRed = this.world.redCurbs.some(rc => {
        if (rc.axis !== info.axis || rc.c !== info.c || Math.sign(info.off) !== rc.side || Math.abs(info.off) < 2.2) return false;
        const along = info.axis === 'v' ? p.z : p.x;
        return along >= rc.from && along <= rc.to;
      });
    }
    if (this.timer('park', onRed, dt) > 4) { this.report('red-curb-parking', { cool: 20 }); this.timers.park = -30; }

    /* --- accidents --- */
    if (this.accident) {
      const a = this.accident;
      if (this.timer('still', kmh < 1, dt) > 2) { this.accident = null; this.timers.still = 0; }
      else if (Math.hypot(p.x - a.x, p.z - a.z) > 40) { this.accident = null; this.report('hit-and-run', { cool: 5 }); }
    }

    this.prev = info;
    this.prevH = p.h;
    return { info, zone, wrongWay, redEntry: !!this.entry?.red };
  }

  collision(x, z) {
    if (!this.accident) this.accident = { x, z };
    this.timers.still = 0;
  }
}
