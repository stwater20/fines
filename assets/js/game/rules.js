// Violation detection — every rule maps to a slug in violations-data.js
import { roadInfo, zoneAt, laneDir, lightFor, getIx, hookBox, approachOf, inRect, nearestLine, ONE_WAY_X, RING_IN, RING_LANE_OUT, HALF, HOOK1, STOP, BOX1 } from './layout.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// This buffer is for the simulation. It does not define a legal tolerance.
const TOL = 10;
const LANE_LINE = RING_IN + 4.5; // between the two freeway lanes
/** following distance on the freeway: metres to keep at this speed (half the speed), and the gap that gets a ticket here */
export const keepGap = (kmh) => Math.round(kmh / 2);
const TOO_CLOSE = 0.3;
/** how far towards the arm with the waiting box, measured from the middle of the junction */
const outTo = (box, p) => -((p.x - box.ix.cx) * box.hx + (p.z - box.ix.cz) * box.hz);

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
    this.env = { night: 0, wet: 0, checkpoint: false }; // set by the game every frame; a checkpoint ahead catches drunk drivers itself
    this.line = null;   // the light shown when the front of the vehicle crossed the stop line
    this.lane = null;   // freeway lane: 0 inner, 1 outer
    this.hook = null;   // two-stage left turn: the box the rider is using
    this.goodCool = 0;
  }

  /** a junction has been left: running the light, a direct left on a scooter, the indicator */
  finishTurn(p, entry, turn, twoStage = false) {
    if (entry.red) this.report(turn === 'right' ? 'red-light-right-turn' : 'red-light');
    if (turn === 'straight') return;
    p.cancelSignals = true;
    if (turn === 'left' && twoStage) this.report('scooter-hook-turn');
    else if (p.kmh > 3) { if (turn === 'left' ? entry.sigL : entry.sigR) this.onEvent('signalTurn'); else this.report('no-turn-signal'); }
  }

  /** metres to the vehicle ahead in the same freeway lane, bumper to bumper */
  gapAhead(p, [dx, dz]) {
    let best = Infinity;
    for (const c of this.traffic.cars) {
      const ax = c.x - p.x, az = c.z - p.z, along = ax * dx + az * dz;
      if (along <= 0 || along > 120 || Math.abs(az * dx - ax * dz) > 1.9) continue;
      best = Math.min(best, Math.max(0, along - (c.half ?? 2) - (p.half ?? 2)));
    }
    return best;
  }

  /** the junction ahead on the road being driven: { ix, axis, front } with the distance from its centre to the front bumper */
  ahead(p, info) {
    if (info.type !== 'road') return null;
    const v = info.axis === 'v', dir = v ? Math.cos(p.h) : Math.sin(p.h);
    if (Math.abs(dir) < 0.9) return null;
    const at = v ? p.z : p.x, near = nearestLine(at), ix = v ? getIx(info.c, near) : getIx(near, info.c);
    const d = (near - at) * Math.sign(dir);
    return ix && d > 0 ? { ix, axis: info.axis, front: d - (p.half ?? 2) } : null;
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
      const e = { ix, h0: p.h, axis, sigL: p.sigL, sigR: p.sigR, red: false, second: this.hook?.ix === ix };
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
      const { ix, h0, second } = this.entry, box = rider && ix ? hookBox(ix, approachOf(h0)) : null;
      const d = wrap(p.h - h0), turn = d > 0.8 ? 'left' : d < -0.8 ? 'right' : 'straight';
      // a rider leaving to the right may be heading for the waiting box or turning right: decided below
      if (box && outTo(box, p) > HALF - 0.5) this.hook = { ix, box, entry: this.entry, waited: false };
      else if (second) {
        if (turn === 'straight' && !this.entry.red) this.onEvent('hookTurn');
        this.finishTurn(p, this.entry, turn);
        this.hook = null; p.cancelSignals = true;
      } else this.finishTurn(p, this.entry, turn, !!box);
      this.entry = null;
    }

    if (this.hook) {
      const { box, entry } = this.hook, inside = inRect(box.rect, p.x, p.z, 0.8);
      if (entry && (inside && kmh < 2 || info.type === 'intersection')) { this.hook.entry = null; this.finishTurn(p, entry, 'straight'); }
      if (inside && kmh < 2) this.hook.waited = true;
      if (info.type !== 'intersection' && outTo(box, p) > HOOK1 + 1.5) { if (entry) this.finishTurn(p, entry, 'right'); this.hook = null; }
      else if (info.type !== 'intersection' && outTo(box, p) < 0) this.hook = null;
    }

    /* --- stop line --- */
    const next = this.ahead(p, info), signal = next?.ix.type === 'signal' ? next : null;
    const lamp = signal && lightFor(signal.ix, signal.axis, this.world.time);
    if (signal && signal.front < STOP - 0.3) this.line ||= { lamp };
    else this.line = null;
    // over the line: a ticket for stopping there at red, unless the light was still green when the front crossed it
    const past = !!this.line && !this.hook, over = past && this.line.lamp !== 'g' && lamp === 'r';
    if (this.timer('line', over && kmh < 2 && !suppress, dt) > 1.2) { this.report('stop-line', { cool: 15 }); this.timers.line = -20; }
    if (this.timer('good', !!signal && lamp === 'r' && kmh < 1 && signal.front >= (rider ? STOP : BOX1) - 0.2 && signal.front < BOX1 + 4, dt) > 0.6 && this.t > this.goodCool) {
      this.goodCool = this.t + 14; this.onEvent('goodStop');
    }

    /* --- lanes: wrong-way, double yellow, u-turn --- */
    let wrongWay = false;
    if (info.type === 'road' && !this.hook) { // the waiting box is entered across the cross street's lanes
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

    /* --- freeway: lane changes and following distance --- */
    let gap = Infinity;
    if (info.type === 'ring' && !info.mountain && !rider) {
      const ax = Math.abs(p.x), az = Math.abs(p.z), m = Math.max(ax, az), corner = Math.min(ax, az) > RING_IN - 16;
      if (corner || wrongWay || kmh < 10) this.lane = null;
      else {
        const lane = m > LANE_LINE ? 1 : 0;
        this.lane ??= lane;
        if (lane !== this.lane && Math.abs(m - LANE_LINE) > 0.3 && m < RING_LANE_OUT) {
          this.lane = lane; // the ring runs clockwise as seen by its drivers' right hand: outwards is to the right
          if (lane ? p.sigR : p.sigL) { this.onEvent('laneChange'); this.settle = true; } else this.report('highway-lane-change');
        }
        if (this.settle && Math.abs(m - (RING_IN + (lane ? 6.75 : 2.25))) < 0.7) { this.settle = false; p.cancelSignals = true; }
      }
      gap = this.gapAhead(p, info.dir);
      if (this.timer('gap', !wrongWay && kmh > 50 && gap < kmh * TOO_CLOSE, dt) > 3) { this.report('following-distance', { cool: 20 }); this.timers.gap = 0; }
    } else { this.lane = null; this.settle = false; this.timers.gap = 0; }

    /* --- headlights: night, rain, tunnels --- */
    const dark = this.env.night > 0.6 || this.env.wet > 0.5 || !!info.inside;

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

    this.habits(dt, p, dark);

    /* --- pedestrians on crosswalks --- */
    if (kmh > 5) {
      for (const cw of this.world.crosswalks) {
        const [x0, x1, z0, z1] = cw.rect;
        if (p.x < x0 - 1 || p.x > x1 + 1 || p.z < z0 - 1 || p.z > z1 + 1) continue;
        if ((this.cwCool.get(cw.id) || 0) > this.t) continue;
        if (this.traffic.crossingOn(cw, p)) { this.cwCool.set(cw.id, this.t + 6); this.report('pedestrian-yield', { cool: 3 }); }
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
    if (!rider && kmh < 2 && !suppress && !past) {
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

    this.prev = info;
    this.prevH = p.h;
    return { info, zone, wrongWay, redEntry: !!this.entry?.red, dark, gap, signal: signal && { ...signal, lamp } };
  }

  /** everything that has nothing to do with the street: headlights, belt or helmet, phone, alcohol, wild driving, leaving a crash */
  habits(dt, p, dark) {
    const rider = p.role === 'scooter', kmh = p.kmh;
    if (this.timer('lamp', dark && p.lights === false && kmh > 5, dt) > 6) { this.report('no-headlights', { cool: 30 }); this.timers.lamp = 0; }

    /* --- in-car behaviour --- */
    if (rider && this.timer('helmet', !p.helmet && kmh > 5, dt) > 2) this.report('scooter-helmet', { cool: 25 });
    if (!rider && this.timer('belt', !p.belt && kmh > 10, dt) > 6) this.report('seatbelt', { cool: 25 });
    if (this.timer('phone', p.phone && kmh > 3, dt) > 3) this.report(rider ? 'scooter-phone' : 'phone-while-driving', { cool: 15 });
    if (p.drunk > 0 && kmh > 5 && !p.duiReported && !this.env.checkpoint) { p.duiReported = true; this.report(rider ? 'scooter-dui' : 'drunk-driving', { cool: 1 }); }

    /* --- dangerous driving: handbrake drift / zig-zag --- */
    if (this.timer('drift', p.handbrake && kmh > 45 && Math.abs(p.vl) > 2.5, dt) > 0.7) this.report('dangerous-driving', { cool: 15 });
    const wheel = p.steer ?? p.steerIn, s = Math.abs(wheel) > 0.5 ? Math.sign(wheel) : 0; // the wheel really swings; short corrections do not count
    if (s && s !== this.lastSteerSign && kmh > 50) { this.flips.push(this.t); this.lastSteerSign = s; }
    while (this.flips.length && this.flips[0] < this.t - 3) this.flips.shift();
    if (this.flips.length >= 5) { this.report('dangerous-driving', { cool: 15 }); this.flips = []; }

    /* --- accidents --- */
    if (this.accident) {
      const a = this.accident;
      if (this.timer('still', kmh < 1, dt) > 2) { this.accident = null; this.timers.still = 0; }
      else if (Math.hypot(p.x - a.x, p.z - a.z) > 40) { this.accident = null; this.report('hit-and-run', { cool: 5 }); }
    }
  }

  collision(x, z) {
    if (!this.accident) this.accident = { x, z };
    this.timers.still = 0;
  }
}
