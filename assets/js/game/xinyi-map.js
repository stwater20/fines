// 真實台北信義區的道路圖：把 assets/data/xinyi.json（tools/taipei_map.py 由開放街圖產生）變成可以查詢的路網。
// Pure data, no three.js: which road is this point on, what does the light show, how do I drive to 台北 101.
// Metres; x grows to the east, z to the south. A heading h points along (sin h, cos h), the driver's right is (−cos h, sin h).

export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const pairs = (a) => { const out = []; for (let k = 0; k < a.length; k += 2) out.push([a[k] / 10, a[k + 1] / 10]); return out; };
/** angle between two undirected lines, 0 … π/2 */
const skew = (a, b) => { const d = Math.abs(wrap(a - b)); return Math.min(d, Math.PI - d); };

/* signals: phase 0 is the wider road, phase 1 the one that crosses it */
const GREEN = 24, YELLOW = 3, CLEAR = 2;
export const CYCLE = 2 * (GREEN + YELLOW + CLEAR);
const clock = (ix, phase, t) => (((t + ix.offset - phase * CYCLE / 2) % CYCLE) + CYCLE) % CYCLE;
export function lightFor(ix, phase, t) { const p = clock(ix, phase, t); return p < GREEN ? 'g' : p < GREEN + YELLOW ? 'y' : 'r'; }
/** seconds until the light shown by lightFor() changes (red: until it turns green) */
export function lightLeft(ix, phase, t) { const p = clock(ix, phase, t); return p < GREEN ? GREEN - p : p < GREEN + YELLOW ? GREEN + YELLOW - p : CYCLE - p; }

const CELL = 48, TILE = 185;
export const BOX = 4.6;          // 機慢車停等區, metres behind the stop line

export class XinyiMap {
  constructor(data) {
    const [x0, z0, x1, z1] = data.box;
    this.box = { x0, z0, x1, z1 };
    this.source = data.source;
    this.nodes = pairs(data.nodes).map(([x, z]) => ({ x, z, out: [] }));
    this.edges = data.edges.map(([a, b, one, lanes, w, c, limit, name, lo, hi, p], id) => {
      const pts = pairs(p), cum = [0];
      for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      const major = c <= 2, width = w / 10, L = cum[cum.length - 1];
      return { id, a, b, one: !!one, lanes, w: width, c, major, limit, name: data.names[name][0], en: data.names[name][1], p: pts, cum, L, lo: Math.min(L, lo / 10), hi: Math.min(L, hi / 10), lw: major ? 3.2 : 2.9 };
    });
    /* ways: one per permitted direction of travel. Way 2e runs along the edge, 2e + 1 against it. */
    this.ways = [];
    for (const e of this.edges) for (const back of e.one ? [false] : [false, true]) {
      const n = e.one ? e.lanes : e.lanes / 2, id = e.id * 2 + (back ? 1 : 0);
      const way = { id, e, back, from: back ? e.b : e.a, to: back ? e.a : e.b, L: e.L, n, lo: back ? e.L - e.hi : e.lo, hi: back ? e.L - e.lo : e.hi, light: null };
      this.ways[id] = way; this.nodes[way.from].out.push(way);
    }
    this.signals = data.signals.map(([x, z, ap, nodes], id) => {
      const ix = { id, x: x / 10, z: z / 10, nodes, approaches: [], offset: (id * 17) % CYCLE };
      for (const [e, fwd, s, phase] of ap) {
        const way = this.ways[e * 2 + (fwd ? 0 : 1)];
        if (way) ix.approaches.push(way.light = { ix, way, s: s / 10, phase, box: way.e.major && way.n >= 2 });
      }
      for (const n of nodes) this.nodes[n].ix = ix;
      return ix;
    });
    this.crossings = data.cross.map(([p, spans, ix, phase], id) => {
      const [a, b] = pairs(p), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { id, a, b, L, ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, spans: spans.map(s => [Math.max(0, s[0] / 10), Math.min(L, s[1] / 10)]), ix: this.signals[ix] || null, phase, half: 2 };
    });
    // 行人專用時相 diagonals run across no single street: painted, but left empty by a two-phase light
    for (const c of this.crossings) c.diag = !!c.ix && c.ix.approaches.every(({ way, s }) => { const h = this.heading(way, Math.min(s, way.L)); return Math.abs(Math.sin(h) * c.ux + Math.cos(h) * c.uz) > 0.45; });
    this.zones = data.zones.map(([id, name, en, x, z, r]) => ({ id, name, en, x, z, r }));
    this.buildings = data.buildings.map(b => ({ rings: b.p.map(pairs), h: b.h / 10, kind: b.k, name: b.n || '' }));
    this.tiles = {};
    for (const k in data.tiles) this.tiles[k] = data.tiles[k].map(r => r.map(pairs));
    this.kerbs = data.kerbs.map(pairs);
    this.trees = []; for (let k = 0; k < data.trees.length; k += 3) this.trees.push({ x: data.trees[k] / 10, z: data.trees[k + 1] / 10, park: data.trees[k + 2] === 1 });
    this.lamps = []; for (let k = 0; k < data.lamps.length; k += 4) this.lamps.push({ x: data.lamps[k] / 10, z: data.lamps[k + 1] / 10, dx: data.lamps[k + 2] / 100, dz: data.lamps[k + 3] / 100 });
    this.metro = pairs(data.metro);
    this.index();
    this.moves = new Map();
  }

  /* ---------------------------------------------------------------- lookup tables */
  index() {
    this.grid = new Map();
    const put = (key, v) => { const l = this.grid.get(key); if (l) l.push(v); else this.grid.set(key, [v]); };
    for (const e of this.edges) for (let k = 1; k < e.p.length; k++) {
      const [ax, az] = e.p[k - 1], [bx, bz] = e.p[k], m = e.w / 2 + 9;
      for (let i = Math.floor((Math.min(ax, bx) - m) / CELL); i <= Math.floor((Math.max(ax, bx) + m) / CELL); i++)
        for (let j = Math.floor((Math.min(az, bz) - m) / CELL); j <= Math.floor((Math.max(az, bz) + m) / CELL); j++) put(i * 4096 + j, { e, k });
    }
    this.surface = {};
    for (const kind in this.tiles) {
      const T = this.surface[kind] = new Map();
      for (const poly of this.tiles[kind]) {
        let x = 0, z = 0; for (const p of poly[0]) { x += p[0]; z += p[1]; }
        const key = this.tileOf(x / poly[0].length, z / poly[0].length);
        if (T.has(key)) T.get(key).push(poly); else T.set(key, [poly]);
      }
    }
  }
  tileOf(x, z) { return Math.floor((x - this.box.x0) / TILE) * 64 + Math.floor((z - this.box.z0) / TILE); }
  on(kind, x, z) {
    for (const poly of this.surface[kind].get(this.tileOf(x, z)) || []) {
      let inside = false;
      for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
      if (inside) return true;
    }
    return false;
  }

  /** roads close to a point, nearest centre line first: { e, s, off (to the right of the edge's direction), h, d } */
  near(x, z, reach = 0.3) {
    const best = new Map();
    for (const { e, k } of this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []) {
      const [ax, az] = e.p[k - 1], [bx, bz] = e.p[k], len = e.cum[k] - e.cum[k - 1] || 1e-6, ux = (bx - ax) / len, uz = (bz - az) / len;
      const u = Math.max(0, Math.min(len, (x - ax) * ux + (z - az) * uz)), px = x - ax - ux * u, pz = z - az - uz * u, d = Math.hypot(px, pz);
      if (d > e.w / 2 + reach) continue;
      const o = best.get(e.id);
      if (!o || d < o.d) best.set(e.id, { e, s: e.cum[k - 1] + u, off: -px * uz + pz * ux, h: Math.atan2(ux, uz), d });
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  }

  /** { type: 'road' | 'intersection' | 'sidewalk' | 'block' | 'offroad', e, s, off, h, ix } */
  roadInfo(x, z, heading = null) {
    const B = this.box;
    if (x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) return { type: 'offroad' };
    if (!this.on('road', x, z)) return { type: this.on('side', x, z) ? 'sidewalk' : 'block' };
    const hits = this.near(x, z), at = hits.length ? hits : this.near(x, z, 8);
    if (!at.length) return { type: 'road', loose: true };
    let q = at[0];
    if (heading != null) for (const o of at) if (skew(o.h, heading) < skew(q.h, heading) - 0.3) q = o;
    const crossed = !hits.length || hits.some(o => skew(o.h, q.h) > 0.55) || q.s < q.e.lo || q.s > q.e.hi;
    if (!crossed) return { type: 'road', e: q.e, s: q.s, off: q.off, h: q.h };
    const n = this.nodes[q.s < q.e.L / 2 ? q.e.a : q.e.b];
    return { type: 'intersection', e: q.e, s: q.s, off: q.off, h: q.h, ix: n.ix || null, loose: !hits.length };
  }
  /** the way somebody heading h is driving on: { way, s, lat } with s along the direction of travel */
  wayAt(info, h) {
    if (!info.e) return null;
    const back = Math.cos(h - info.h) < 0;
    if (info.e.one) return { way: this.ways[info.e.id * 2], s: info.s, lat: info.off, against: back };
    return { way: this.ways[info.e.id * 2 + (back ? 1 : 0)], s: back ? info.e.L - info.s : info.s, lat: back ? -info.off : info.off, against: false };
  }
  /** the next signal ahead of position s on a way, looking through joints without a choice */
  lightAhead(way, s, reach = 60) {
    let base = -s;
    for (let k = 0; k < 5 && way; k++) {
      if (way.light && base + way.light.s > -14) return base + way.light.s < reach ? { ...way.light, dist: base + way.light.s } : null;
      base += way.L;
      if (base > reach) return null;
      const out = this.nodes[way.to].out.filter(w => w.e !== way.e);
      way = out.length === 1 ? out[0] : out.find(w => w.e.name && w.e.name === way.e.name && Math.abs(wrap(this.heading(w, 0) - this.heading(way, way.L))) < 0.5);
    }
    return null;
  }

  zoneAt(x, z) {
    let zone = null, best = 1;
    for (const q of this.zones) { const d = Math.hypot(q.x - x, q.z - z) / q.r; if (d < best) { best = d; zone = q; } }
    const at = this.near(x, z, 3)[0];
    return { id: zone?.id || 'xinyi', name: zone?.name || '信義區', en: zone?.en || 'Xinyi District', limit: at?.e.limit || 50 };
  }
  roadNameAt(x, z, h) {
    const at = this.near(x, z).filter(o => o.e.name);
    const q = h == null ? at[0] : at.find(o => skew(o.h, h) < 0.6);
    return q ? { zh: q.e.name, en: q.e.en } : null;
  }

  /* ---------------------------------------------------------------- geometry of a way */
  /** point s metres along a way, `lat` metres to the right of the centre line: [x, z, heading] */
  at(way, s, lat = 0) {
    const e = way.e, t = Math.max(0, Math.min(e.L, way.back ? e.L - s : s));
    let k = 1; while (k < e.cum.length - 1 && e.cum[k] < t) k++;
    const [ax, az] = e.p[k - 1], [bx, bz] = e.p[k], len = e.cum[k] - e.cum[k - 1] || 1e-6, dir = way.back ? -1 : 1;
    const ux = (bx - ax) / len * dir, uz = (bz - az) / len * dir, u = (t - e.cum[k - 1]) / len;
    return [ax + (bx - ax) * u - uz * lat, az + (bz - az) * u + ux * lat, Math.atan2(ux, uz)];
  }
  heading(way, s) { return this.at(way, s)[2]; }
  /** lateral position of lane k (0 = leftmost) */
  lane(way, k) { return way.e.one ? (k - (way.n - 1) / 2) * way.e.lw : (k + 0.5) * way.e.lw; }

  /** where a driver can go at the end of a way: [{ way, turn: 'straight' | 'left' | 'right' | 'back' }]. Short pieces inside a junction are passed through. */
  exits(way) {
    if (this.moves.has(way.id)) return this.moves.get(way.id);
    const out = [], seen = new Set([way.id]), h0 = this.heading(way, Math.max(0, way.hi - 1));
    const walk = (w, depth) => {
      for (const q of this.nodes[w.to].out) {
        if (seen.has(q.id) || q.e === w.e) continue;
        seen.add(q.id);
        if (q.hi - q.lo < 7 && depth < 4 && this.nodes[q.to].out.some(r => r.e !== q.e)) { walk(q, depth + 1); continue; }
        const d = wrap(this.heading(q, Math.min(q.L, q.lo + 1)) - h0);
        out.push({ way: q, turn: Math.abs(d) < 0.7 ? 'straight' : Math.abs(d) > 2.6 ? 'back' : d > 0 ? 'left' : 'right', d });
      }
    };
    walk(way, 0);
    const fine = out.filter(o => o.turn !== 'back'), list = fine.length ? fine : out;
    this.moves.set(way.id, list);
    return list;
  }

  /* ---------------------------------------------------------------- routes */
  /**
   * Quickest legal way from (x, z), heading h, to (tx, tz). free: a patrol car with its siren on may ignore one-way streets.
   * → { pts: [[x, z]], cum: [], L, steps: [{ at, turn, name }] } or null
   */
  route(x, z, h, tx, tz, free = false) {
    const from = this.near(x, z, 14).sort((a, b) => (a.d + skew(a.h, h) * 12) - (b.d + skew(b.h, h) * 12))[0];
    const goals = this.near(tx, tz, 30).slice(0, 3);
    if (!from || !goals.length) return null;
    const flip = (w) => (free ? this.virtual(w.e, !w.back) : null);
    const first = [];
    for (const back of [false, true]) {
      if (from.e.one && back && !free) continue;
      const w = this.ways[from.e.id * 2 + (back ? 1 : 0)] || this.virtual(from.e, back), s = back ? from.e.L - from.s : from.s;
      first.push({ way: w, s, cost: Math.cos(from.h + (back ? Math.PI : 0) - h) < -0.2 ? (from.e.major && !free ? 5000 : 90) : 0 }); // no U-turn over a double yellow line: round the block instead
    }
    const goalAt = new Map(goals.map(g => [g.e.id, g]));
    const cost = new Map(), prev = new Map(), done = new Set(), open = [];
    let end = null, total = Infinity;
    const finish = (w, base, s0, via) => {
      const g = goalAt.get(w.e.id); if (!g) return;
      const s = w.back ? w.e.L - g.s : g.s;
      if (s < s0 - 1) return;
      const c = base + (s - s0) + g.d * 3;
      if (c < total) { total = c; end = { way: w, s, via }; }
    };
    for (const f of first) { finish(f.way, f.cost, f.s, null); cost.set(f.way.id, f.cost + f.way.L - f.s); prev.set(f.way.id, null); open.push(f.way); }
    while (open.length) {
      let k = 0; for (let i = 1; i < open.length; i++) if (cost.get(open[i].id) < cost.get(open[k].id)) k = i;
      const w = open.splice(k, 1)[0], c = cost.get(w.id);
      if (done.has(w.id)) continue;
      if (c >= total) break;
      done.add(w.id);
      const h1 = this.heading(w, w.L), next = this.nodes[w.to].out.slice();
      if (free) for (const o of this.arrivals(w.to)) if (o.e.one) next.push(flip(o));
      for (const q of next) {
        if (q.e === w.e || done.has(q.id)) continue;
        const d = Math.abs(wrap(this.heading(q, 0) - h1)), n = c + (d > 2.6 ? 160 : d > 0.7 ? 22 : 0) + (w.light ? 12 : 0) + (free && q.wrong ? q.L : 0);
        finish(q, n, 0, w);
        if (n + q.L < (cost.get(q.id) ?? Infinity)) { cost.set(q.id, n + q.L); prev.set(q.id, w); open.push(q); }
      }
    }
    if (!end) return null;
    const ways = [];
    for (let w = end.via; w; w = prev.get(w.id)) ways.unshift(w);
    ways.push(end.way);
    const s0 = first.find(f => f.way === ways[0])?.s ?? 0;
    return this.trace(ways, s0, end.s);
  }
  arrivals(n) { return (this.into ||= this.nodes.map((_, k) => this.ways.filter(w => w && w.to === k)))[n]; }
  /** a one-way street driven the wrong way round (police only) */
  virtual(e, back) {
    this.wrongs ||= new Map();
    const id = e.id * 2 + (back ? 1 : 0);
    if (this.ways[id]) return this.ways[id];
    if (!this.wrongs.has(id)) this.wrongs.set(id, { id, e, back, wrong: true, from: back ? e.b : e.a, to: back ? e.a : e.b, L: e.L, n: e.lanes, lo: e.L - e.hi, hi: e.L - e.lo, light: null });
    return this.wrongs.get(id);
  }
  trace(ways, s0, s1) {
    const pts = [], marks = [];
    let gone = 0;
    ways.forEach((w, k) => {
      const a = k ? 0 : s0, b = k === ways.length - 1 ? s1 : w.L, inner = w.e.cum.map(c => (w.back ? w.L - c : c)).filter(s => s > a + 0.5 && s < b - 0.5).sort((p, q) => p - q);
      for (const s of [a, ...inner, b]) { const [x, z] = this.at(w, s), l = pts[pts.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.4) pts.push([x, z]); }
      marks.push({ w, at: gone }); gone += b - a;
    });
    const cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const L = cum[cum.length - 1], long = marks.filter((m, k) => k === 0 || k === marks.length - 1 || m.w.hi - m.w.lo >= 7), steps = [];
    for (let k = 1; k < long.length; k++) {
      const p = long[k - 1], q = long[k], d = wrap(this.heading(q.w, Math.min(q.w.L, q.w.lo + 1)) - this.heading(p.w, Math.max(0, p.w.hi - 1)));
      if (Math.abs(d) > 0.7) steps.push({ at: q.at, turn: Math.abs(d) > 2.6 ? 'back' : d > 0 ? 'left' : 'right', name: q.w.e.name });
    }
    return { pts, cum, L, steps, ways };
  }
  /** nearest point of a route: { s, d } */
  along(route, x, z) {
    let best = { s: 0, d: Infinity };
    for (let k = 1; k < route.pts.length; k++) {
      const [ax, az] = route.pts[k - 1], [bx, bz] = route.pts[k], len = route.cum[k] - route.cum[k - 1] || 1e-6;
      const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (len * len))), d = Math.hypot(x - ax - (bx - ax) * u, z - az - (bz - az) * u);
      if (d < best.d) best = { s: route.cum[k - 1] + u * len, d };
    }
    return best;
  }
  point(route, s) {
    let k = 1; while (k < route.cum.length - 1 && route.cum[k] < s) k++;
    if (route.pts.length < 2) return route.pts[0];
    const u = Math.max(0, Math.min(1, (s - route.cum[k - 1]) / (route.cum[k] - route.cum[k - 1] || 1e-6))), [ax, az] = route.pts[k - 1], [bx, bz] = route.pts[k];
    return [ax + (bx - ax) * u, az + (bz - az) * u];
  }
}

/* ------------------------------------------------------------------ building walls as colliders */
/** outward-facing wall segments in a grid. push() moves a circle out of the walls, ray() finds the first wall on a line. */
export class Walls {
  constructor(buildings) {
    this.cells = new Map(); this.stamp = 0;
    for (const b of buildings) b.rings.forEach((r, hole) => {
      let area = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) area += r[j][0] * r[i][1] - r[i][0] * r[j][1];
      const sign = (area > 0 ? 1 : -1) * (hole ? -1 : 1);
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.05) continue;
        const w = { ax, az, L, ux: (bx - ax) / L, uz: (bz - az) / L, top: b.h, seen: 0, kind: 'building' };
        w.nx = w.uz * sign; w.nz = -w.ux * sign;
        this.each(Math.min(ax, bx) - 3, Math.min(az, bz) - 3, Math.max(ax, bx) + 3, Math.max(az, bz) + 3, (key) => { const l = this.cells.get(key); if (l) l.push(w); else this.cells.set(key, [w]); });
      }
    });
  }
  each(x0, z0, x1, z1, fn) { for (let i = Math.floor(x0 / 24); i <= Math.floor(x1 / 24); i++) for (let j = Math.floor(z0 / 24); j <= Math.floor(z1 / 24); j++) fn(i * 4096 + j); }
  push(o, onHit) {
    for (const w of this.cells.get(Math.floor(o.x / 24) * 4096 + Math.floor(o.z / 24)) || []) {
      const px = o.x - w.ax, pz = o.z - w.az, u = px * w.ux + pz * w.uz, d = px * w.nx + pz * w.nz;
      if (d >= o.r || d < -3 || u < -o.r || u > w.L + o.r) continue;
      if (u >= 0 && u <= w.L) { o.x += w.nx * (o.r - d); o.z += w.nz * (o.r - d); onHit?.(w.nx, w.nz, w); continue; }
      const ex = o.x - w.ax - (u < 0 ? 0 : w.ux * w.L), ez = o.z - w.az - (u < 0 ? 0 : w.uz * w.L), r = Math.hypot(ex, ez);
      if (d > 0 && r < o.r && r > 1e-3) { o.x += ex / r * (o.r - r); o.z += ez / r * (o.r - r); onHit?.(ex / r, ez / r, w); }
    }
  }
  /** share (0–1) of the line a → b that is free of walls higher than y */
  ray(ax, az, bx, bz, y = 0) {
    let best = 1; const id = ++this.stamp, dx = bx - ax, dz = bz - az;
    this.each(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), (key) => {
      for (const w of this.cells.get(key) || []) {
        if (w.seen === id || w.top < y) continue;
        w.seen = id;
        const den = dx * w.nx + dz * w.nz;
        if (den >= -1e-6) continue; // only walls seen from outside
        const t = ((w.ax - ax) * w.nx + (w.az - az) * w.nz) / den;
        if (t < 0 || t >= best) continue;
        const u = (ax + dx * t - w.ax) * w.ux + (az + dz * t - w.az) * w.uz;
        if (u > -0.4 && u < w.L + 0.4) best = t;
      }
    });
    return best;
  }
}
