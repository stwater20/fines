// 「真實台北」模式：載入信義區地圖，並提供 main.js 需要的東西（街景、車流、規則、導航、警車追車路線）。
import { XinyiMap, wrap, lightFor, lightLeft } from './xinyi-map.js';
import { buildXinyi, TOWER } from './xinyi-world.js';
import { XinyiTraffic } from './xinyi-traffic.js';
import { XinyiRules } from './xinyi-rules.js';

/** places to drive to: a point on the road in front of each */
export const PLACES = [
  { id: '101', name: '台北 101', x: 95, z: 396 }, { id: 'hall', name: '臺北市政府', x: -92, z: -90 }, { id: 'sys', name: '國父紀念館', x: -420, z: -36 },
  { id: 'mall', name: '信義商圈', x: 255, z: 145 }, { id: 'station', name: '市府轉運站', x: 90, z: -425 }, { id: 'dome', name: '臺北大巨蛋', x: -560, z: -454 },
  { id: '44', name: '四四南村', x: -240, z: 572 }, { id: 'twtc', name: '世貿中心', x: -240, z: 466 },
];
const TURN = { left: '左轉', right: '右轉', back: '迴轉' };
const metres = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m');

/** turn-by-turn guidance to one of the places */
export class Navigator {
  constructor(map, places = PLACES) { this.map = map; this.places = places; this.k = -1; this.route = null; this.total = 1; this.t = 0; }
  get goal() { return this.places[this.k] || null; }
  set(k, p) { this.k = (k + this.places.length) % this.places.length; this.route = null; this.total = 1; this.t = 0; return this.update(0, p); }
  /** no legal way on from here: a street that leaves the map */
  lost(goal, p) { return { goal, left: Infinity, arrived: false, share: 0, turn: 'back', title: '請迴轉', sub: '前方已到地圖邊界', near: 0, leftText: metres(Math.hypot(goal.x - p.x, goal.z - p.z)) }; }
  next(p) { return this.set(this.k + 1, p); }
  /** the next place that is worth a trip from here */
  after(p) { for (let n = 1; n <= this.places.length; n++) { const q = this.places[(this.k + n) % this.places.length]; if (Math.hypot(q.x - p.x, q.z - p.z) > 300) return this.set(this.k + n, p); } return this.next(p); }
  update(dt, p) {
    const goal = this.goal; if (!goal) return null;
    this.t -= dt;
    if (!this.route) { if (this.t > 0) return this.lost(goal, p); this.route = this.map.route(p.x, p.z, p.h, goal.x, goal.z); this.t = 1; if (!this.route) return this.lost(goal, p); }
    let at = this.map.along(this.route, p.x, p.z);
    if (at.d > 26 && this.t <= 0) { // off the route: find a new one from here
      const r = this.map.route(p.x, p.z, p.h, goal.x, goal.z); this.t = 1.5;
      if (r) { this.route = r; at = this.map.along(r, p.x, p.z); }
    }
    const left = this.route.L - at.s; this.total = Math.max(this.total, left);
    const step = this.route.steps.find(s => s.at > at.s + 4), d = step ? step.at - at.s : left;
    return { goal, left, arrived: left < 24 && at.d < 22, share: 1 - left / this.total, turn: step?.turn || 'goal', title: step ? `${metres(d)} ${TURN[step.turn]}` : `${metres(d)} 抵達`, sub: step ? step.name || '進入巷道' : goal.name, near: d, leftText: metres(left) };
  }
}

export async function openXinyi(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('map ' + res.status);
  const map = new XinyiMap(await res.json());
  const chase = { t: 0, route: null };
  return {
    map, Traffic: XinyiTraffic, Rules: XinyiRules, tower: TOWER, nav: new Navigator(map),
    start: { x: -97.5, z: -4, h: 0 }, // 市府路 southbound, 台北 101 in the windscreen
    build: (scene) => buildXinyi(scene, map),
    roadInfo: (x, z) => map.roadInfo(x, z), zoneAt: (x, z) => map.zoneAt(x, z), roadNameAt: (x, z, h) => map.roadNameAt(x, z, h),
    /** keep vehicles on the map; true when o was stopped at its edge */
    clamp(o) { const b = map.box, x = Math.max(b.x0 + 5, Math.min(b.x1 - 5, o.x)), z = Math.max(b.z0 + 5, Math.min(b.z1 - 5, o.z)), hit = x !== o.x || z !== o.z; o.x = x; o.z = z; return hit; },
    /** where the patrol car steers: along the streets (one-way or not) to the player */
    chase(P, tx, tz, now) {
      const d = Math.hypot(tx - P.x, tz - P.z);
      if (d < 24) return { x: tx, z: tz, max: Infinity };
      if (!chase.route || now > chase.t || now < chase.t - 1) { chase.t = now + 0.6; chase.route = map.route(P.x, P.z, P.h, tx, tz, true); }
      const r = chase.route; if (!r) return { x: tx, z: tz, max: Infinity };
      const at = map.along(r, P.x, P.z), ahead = Math.max(8, Math.min(16, P.v * 0.6)), [x, z] = map.point(r, at.s + ahead);
      const [bx, bz] = map.point(r, at.s + ahead + 14), bend = Math.abs(wrap(Math.atan2(bx - x, bz - z) - Math.atan2(x - P.x, z - P.z)));
      return at.s + ahead >= r.L ? { x: tx, z: tz, max: Infinity } : { x, z, max: bend > 0.5 ? 11 : Infinity };
    },
    /** a street corner for a citizen with a phone */
    corner(player) {
      const near = map.signals.filter(s => { const d = Math.hypot(s.x - player.x, s.z - player.z); return d > 40 && d < 170; });
      const ix = near[Math.floor(Math.random() * near.length)], ap = ix?.approaches[Math.floor(Math.random() * ix.approaches.length)];
      if (!ap) return null;
      const [x, z] = map.at(ap.way, Math.max(0, ap.s - 7), ap.way.e.w / 2 + 1.7);
      return map.on('road', x, z) ? null : { x, z };
    },
    /** the light ahead in words */
    lightText(sig, t) { return sig ? ({ r: '紅燈', g: '綠燈', y: '黃燈' })[lightFor(sig.ix, sig.phase, t)] + ' ' + Math.ceil(lightLeft(sig.ix, sig.phase, t)) + ' 秒' : ''; },
    /** street plan for the minimap, one pixel per metre */
    plan(pal) {
      const { x0, z0, x1, z1 } = map.box, c = document.createElement('canvas'), k = 1.25; c.width = (x1 - x0) * k; c.height = (z1 - z0) * k;
      const g = c.getContext('2d'); g.fillStyle = pal.types[1]; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
      const fill = (polys, col) => { g.fillStyle = col; g.beginPath(); for (const p of polys) for (const r of p) { r.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); } g.fill('evenodd'); };
      fill(map.tiles.green, pal.park); fill(map.tiles.water || [], pal.pool); fill(map.tiles.side, pal.types[2]); fill(map.buildings.map(b => b.rings), pal.house);
      for (const p of map.tiles.road) fill([p], pal.types[3]); // tile by tile: no hairlines where tiles meet
      return { canvas: c, x0, z0, w: x1 - x0, h: z1 - z0 };
    },
  };
}
