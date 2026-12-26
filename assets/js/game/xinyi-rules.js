// 信義區的違規判定：和晴空市同一套規則，改用真實道路圖的車道方向、停止線、標線與速限。
import { Rules } from './rules.js';
import { wrap, lightFor, BOX } from './xinyi-map.js';

const TOL = 10; // same buffer as rules.js: for the simulation, not a legal tolerance

export class XinyiRules extends Rules {
  /** waiting behind somebody is not parking */
  queued(p) {
    if (this.traffic.peds.some(q => q.state === 'cross' && Math.hypot(q.x - p.x, q.z - p.z) < 18)) return true; // or for somebody on a crossing
    const fx = Math.sin(p.h), fz = Math.cos(p.h); return this.traffic.near.some(o => { const dx = o.x - p.x, dz = o.z - p.z, f = dx * fx + dz * fz; return o.npc && f > 0 && f < 14 && Math.abs(dx * fz - dz * fx) < 2.2; });
  }

  update(dt, p, suppress) {
    this.t += dt;
    const { map } = this.world, t = this.world.time, kmh = p.kmh, rider = p.role === 'scooter', half = p.half ?? 2;
    const info = map.roadInfo(p.x, p.z, p.h), zone = map.zoneAt(p.x, p.z), at = map.wayAt(info, p.h);
    const sure = info.type === 'road' && !info.loose && at;

    /* --- the light ahead, the stop line, the junction --- */
    const facing = at && !at.against && Math.abs(wrap(p.h - map.heading(at.way, at.s))) < 0.6 ? at : null;
    const next = facing && map.lightAhead(facing.way, facing.s, 45), front = next ? next.dist - half : Infinity, lamp = next && lightFor(next.ix, next.phase, t);
    if (next && this.last?.ix === next.ix && this.last.front > 0 && front <= 0 && this.last.front < 4 && kmh > 1) this.cross = { ix: next.ix, lamp, h0: p.h, x: p.x, z: p.z, sigL: p.sigL, sigR: p.sigR, red: lamp === 'r', sure: false };
    this.last = next ? { ix: next.ix, front } : null;
    const c = this.cross;
    if (c) {
      const gone = Math.hypot(p.x - c.x, p.z - c.z);
      c.sigL ||= p.sigL; c.sigR ||= p.sigR;
      if (gone > 7) c.sure = true;
      if (!c.sure && lamp === 'g') c.red = false; // waited over the line, then left on green
      const clear = c.ix.nodes.every(n => Math.hypot(map.nodes[n].x - p.x, map.nodes[n].z - p.z) > 15);
      if (gone > 16 && (clear && info.type !== 'intersection' || gone > 70)) {
        const d = wrap(p.h - c.h0), turn = d > 0.8 ? 'left' : d < -0.8 ? 'right' : 'straight';
        this.finishTurn(p, c, turn); this.cross = null;
      }
    } else if (sure) { // turns at junctions without lights: only the indicator counts
      if (this.side && this.side.way !== at.way) {
        const d = wrap(p.h - this.side.h);
        if (Math.abs(d) > 0.8 && this.t - this.side.t < 9) this.finishTurn(p, { red: false, sigL: this.sigSeen > 0 && this.sigWas === 'L', sigR: this.sigSeen > 0 && this.sigWas === 'R' }, d > 0 ? 'left' : 'right');
      }
      this.side = { way: at.way, h: p.h, t: this.t };
    }
    if (p.sigL || p.sigR) { this.sigSeen = 6; this.sigWas = p.sigL ? 'L' : 'R'; } else this.sigSeen = Math.max(0, (this.sigSeen || 0) - dt);

    const waiting = c && !c.sure && c.red;
    if (this.timer('line', !!waiting && kmh < 2 && !suppress, dt) > 1.2) { this.report('stop-line', { cool: 15 }); this.timers.line = -20; }
    const boxed = next?.box && Math.abs(at.lat) < at.way.e.w / 2, limitLine = boxed && !rider ? BOX : 0;
    if (this.timer('good', !!next && lamp === 'r' && kmh < 1 && front >= limitLine - 0.2 && front < limitLine + 4, dt) > 0.6 && this.t > this.goodCool) { this.goodCool = this.t + 14; this.onEvent('goodStop'); }
    if (this.timer('sbox', !rider && !!boxed && lamp === 'r' && kmh < 2 && !suppress && !waiting && front > 0 && front < BOX - 0.5, dt) > 2.5) { this.report('scooter-box', { cool: 15 }); this.timers.sbox = -20; }

    /* --- lanes --- */
    let wrongWay = false;
    if (sure && kmh > 7) {
      const e = info.e, along = Math.cos(Math.atan2(p.vx, p.vz) - info.h), travel = Math.sign(along);
      if (Math.abs(along) > 0.6) {
        if (e.one) wrongWay = travel < 0;
        else { // keep to the right of the centre line
          const over = -info.off * travel;
          wrongWay = over > 0.8;
          if (e.major && over > 1.2 && at.s > at.way.lo + 9 && at.s < at.way.hi - 9 && !this.dyFlag) { this.dyFlag = true; this.report('double-yellow', { cool: 4 }); }
          if (over < 0) this.dyFlag = false;
        }
      }
    }
    if (sure && info.e.major && !info.e.one) {
      this.yaw.push([this.t, wrap(p.h - (this.prevH ?? p.h))]);
      while (this.yaw.length && this.yaw[0][0] < this.t - 6) this.yaw.shift();
      if (Math.abs(this.yaw.reduce((a, b) => a + b[1], 0)) > 2.6) { this.report('illegal-u-turn'); this.yaw = []; }
    } else if (info.type !== 'intersection') this.yaw = [];
    if (this.timer('wrong', wrongWay, dt) > 2.5) { this.report('wrong-way'); this.timers.wrong = 0; }
    if (this.timer('side', (info.type === 'sidewalk' || info.type === 'block') && kmh > 3, dt) > 1.5) this.report('sidewalk-driving');

    /* --- speed --- */
    if (this.timer('sp', kmh > zone.limit + TOL, dt) > 1.5) { const excess = kmh - zone.limit; this.report(excess > 40 ? 'severe-speeding' : 'speeding', { excess, cool: 12 }); }

    /* --- people --- */
    if (kmh < 60) for (const cw of map.crossings) {
      const dx = p.x - cw.a[0], dz = p.z - cw.a[1], u = dx * cw.ux + dz * cw.uz, v = Math.abs(-dx * cw.uz + dz * cw.ux);
      if (u < -14 || u > cw.L + 14 || v > 13) continue;
      if (kmh > 5 && v < cw.half + 1 && u > -1 && u < cw.L + 1 && (this.cwCool.get(cw.id) || 0) <= this.t && this.traffic.crossingOn(cw, p)) { this.cwCool.set(cw.id, this.t + 6); this.report('pedestrian-yield', { cool: 3 }); }
      if (kmh < 3 && lamp !== 'r' && (this.yieldCool.get(cw.id) || 0) <= this.t && this.traffic.crossingOn(cw, p)) { this.yieldCool.set(cw.id, this.t + 15); this.onEvent('yield'); }
    }

    /* --- red kerbs: every main street here has one --- */
    const onRed = !suppress && sure && info.e.major && kmh < 1 && !at.against && at.lat > at.way.e.w / 2 - 2.4 && !(next && next.dist < 40) && !this.queued(p);
    if (this.timer('park', onRed, dt) > 4) { this.report('red-curb-parking', { cool: 20 }); this.timers.park = -30; }

    const dark = this.env.night > 0.6 || this.env.wet > 0.5;
    this.habits(dt, p, dark);
    this.prevH = p.h;
    return { info, zone, wrongWay, redEntry: !!c?.red, dark, gap: Infinity, signal: next && { ix: next.ix, phase: next.phase, front, lamp } };
  }
}
