// Night-time breath-test checkpoint (酒測攔檢站): where it is set up and how a passing driver is judged.
// Plain numbers only; roadblock.js draws it. Drivers who are waved into the box must stop to be tested.
import { G, ONE_WAY_X, laneDir } from './layout.js';

export const LANE = 3, BOX = 3.6, WARN = 26, TEST = 2.6; // lane centre, half length of the box, first notice, seconds for a test
const MIDS = [-1.5, -0.5, 0.5, 1.5].map(k => k * G);

/** the middle of a block ahead on the road being driven, or null. avoid: [{ x, z }] places to keep clear */
export function findSite(p, info, avoid = []) {
  if (info.type !== 'road' || info.spur || (info.axis === 'v' && info.c === ONE_WAY_X)) return null;
  const v = info.axis === 'v', heading = v ? Math.cos(p.h) : Math.sin(p.h), dir = Math.sign(heading);
  if (Math.abs(heading) < 0.95 || laneDir(info.axis, info.off) !== dir) return null;
  const at = v ? p.z : p.x, lat = info.c + Math.sign(info.off) * LANE;
  for (const mid of MIDS) {
    const d = (mid - at) * dir, x = v ? lat : mid, z = v ? mid : lat;
    if (d < 60 || d > 150 || avoid.some(o => Math.hypot(o.x - x, o.z - z) < 24)) continue;
    return { axis: info.axis, c: info.c, dir, x, z, h: v ? (dir > 0 ? 0 : Math.PI) : dir * Math.PI / 2, state: 'open', t: 0, seen: false };
  }
  return null;
}

export class Checkpoint {
  constructor(rand = Math.random) { this.rand = rand; this.site = null; this.wait = 14; }

  /** where the player is, in the site's frame: rel < 0 before the box, lat = sideways distance from the lane centre */
  at(p) {
    const s = this.site, v = s.axis === 'v';
    return { rel: ((v ? p.z - s.z : p.x - s.x)) * s.dir, lat: Math.abs(v ? p.x - s.x : p.z - s.z) };
  }

  /**
   * Returns '' or one of: 'open' (just set up), 'sober', 'drunk', 'refused', 'closed'.
   * ready: may a new site be set up now (night, no police chase, not in a tunnel)?
   */
  advance(dt, p, info, ready, avoid) {
    if (!this.site) {
      if (!ready) return '';
      this.wait -= dt;
      if (this.wait > 0) return '';
      this.site = findSite(p, info, avoid);
      return this.site ? 'open' : '';
    }
    const s = this.site, { rel, lat } = this.at(p), on = lat < 9;
    s.here = Math.abs(rel) < BOX + 2 && lat < 3;
    if (s.state === 'open') {
      if (ready && on && rel > -WARN && rel < 0 && Math.cos(p.h - s.h) > 0.5) s.seen = true;
      if (s.seen && Math.abs(rel) < BOX && lat < 2.4 && p.kmh < 1.5) { s.state = 'test'; s.t = 0; }
      else if (s.seen && on && rel > BOX + 3) { s.state = 'done'; return 'refused'; }
    } else if (s.state === 'test') {
      if (p.kmh > 6 || Math.abs(rel) > BOX + 2) { s.state = 'done'; return 'refused'; }
      s.t += dt;
      if (s.t > TEST) { s.state = 'done'; return p.drunk > 0 ? 'drunk' : 'sober'; }
    }
    if (Math.hypot(p.x - s.x, p.z - s.z) > (s.state === 'done' ? 75 : 190)) {
      this.site = null; this.wait = 70 + this.rand() * 60;
      return 'closed';
    }
    return '';
  }
  /** the player is being handled here (or still stands in the box): no parking tickets */
  get busy() { return !!this.site && (this.site.here || this.site.state === 'test' || (this.site.seen && this.site.state === 'open')); }
}
