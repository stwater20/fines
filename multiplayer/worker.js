import { ROLES, NEARBY, MAX_ONLINE, validPose } from '../assets/js/game/online-protocol.js';
import { nearest, ranking, recordTicket } from './scores.js';
import { canAct, claim, closeCase, marks, openCase } from './enforcement.js';

import { signIn, profile, streetMessage, depart, moveStreet } from './street.js';

export default {
  fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin');
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (origin !== 'https://fines.sectools.tw' && !(local && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))) {
      return new Response('Forbidden', { status: 403 });
    }
    const session = request.headers.get('Sec-WebSocket-Protocol');
    if (!/^\/v2\/(city|taipei)$/.test(url.pathname) || !/^drive-[a-f0-9]{32}$/.test(session) ||
        request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Invalid map request', { status: 400 });
    }
    // One object serializes admission for BOTH maps. No cross-object counter race.
    return env.MAPS.get(env.MAPS.idFromName('public-roads')).fetch(request);
  }
};

function send(ws, data) {
  try { ws.send(JSON.stringify(data)); } catch { /* close/error event releases the socket */ }
}

export class PublicMap {
  constructor(ctx) {
    this.ctx = ctx;
    this.players = new Map();
    for (const ws of ctx.getWebSockets()) this.add(ws, ws.deserializeAttachment());
    this.nextScan = 0;
  }

  add(ws, data) {
    this.players.set(ws, { ...data, ws, viewers: new Set(), visible: new Set() });
  }

  save(p) {
    // Hibernation attachments are discarded with the socket. Don't persist the graph.
    const { ws, viewers, visible, ...data } = p;
    ws.serializeAttachment(data);
  }

  fetch(request) {
    const session = request.headers.get('Sec-WebSocket-Protocol');
    const pair = new WebSocketPair(), ws = pair[1], now = Date.now();
    const reply = new Response(null, { status:101, webSocket:pair[0], headers:{ 'Sec-WebSocket-Protocol':session } });
    const taipei = new URL(request.url).pathname === '/v2/taipei';
    let previous;
    const ids = new Set();
    for (const p of this.players.values()) {
      if (session === p.session && taipei === p.taipei) { previous = p; this.drop(p.ws, 4002); }
      else if (p.ws.readyState !== 1 || now - p.last > (p.role ? 120000 : 15000)) this.drop(p.ws, 4001);
      else if (p.taipei === taipei) ids.add(p.id);
    }
    // Count pending handshakes too. A refusal never joins the game or the board.
    if (this.players.size >= MAX_ONLINE) {
      ws.accept();
      send(ws, { type:'full' });
      ws.close(4004, 'Full');
      return reply;
    }
    let id = previous?.id ?? 0;
    while (ids.has(id)) id++;
    const start = this.players.values().next().value?.start ?? previous?.start ?? now;
    this.ctx.acceptWebSocket(ws);
    this.add(ws, { id, session, start, taipei, last:now, count:0, window:now, state:null,
      tickets:previous?.tickets ?? 0, total:previous?.total ?? 0, seq:previous?.seq, taken:previous?.taken });
    this.save(this.players.get(ws));
    return reply;
  }

  board() {
    const online = [...this.players.values()].filter(p => p.role);
    for (const taipei of [false,true]) this.mapBoard(online.filter(p => p.taipei === taipei), online.length);
  }

  mapBoard(drivers, siteCount) {
    const scores = ranking(drivers);
    const ranks = new Map(scores.map(s => [s.id, s.rank]));
    const top = scores.slice(0, 10);
    for (const p of drivers) {
      send(p.ws, { type:'board', online:drivers.length, siteCount, top, rank:ranks.get(p.id) || 0, tickets:p.tickets, total:p.total });
    }
  }

  scan(now) {
    const active = [...this.players.values()].filter(p => p.state);
    // View subscriptions are intentionally transient. After hibernation the
    // first scan replaces each view, including a newly empty one.
    const reset = !this.nextScan;
    this.nextScan = now + (active.length > NEARBY + 1 ? 700 : 10000);
    for (const p of active) {
      const next = new Set(nearest(p, active.filter(v => v.taipei === p.taipei)));
      if (p.host!=null) {
        const driver=active.find(v=>v.taipei===p.taipei && v.id===p.host);
        if (driver && !next.has(driver)) {
          if (next.size===NEARBY) next.delete([...next].at(-1));
          next.add(driver);
        }
      }
      const added = [], removed = [];
      for (const old of p.visible) if (!next.has(old)) {
        old.viewers.delete(p);
        removed.push(old.id);
      }
      for (const v of next) if (!p.visible.has(v)) {
        v.viewers.add(p);
        const item = { id:v.id, role:v.role, state:v.state };
        if (p.street) Object.assign(item,profile(v));
        if (canAct(p) && v.cases?.length) item.marks = marks(v,now);
        added.push(item);
      }
      p.visible = next;
      if (reset || added.length || removed.length) send(p.ws, { type:'near', reset, added, removed });
    }
  }

  broadcastMarks(p, now) {
    if (!this.nextScan) this.scan(now);
    const msg = {type:'marks', id:p.id, marks:marks(p,now)};
    for (const viewer of p.viewers) if (canAct(viewer)) send(viewer.ws, msg);
  }

  takeCase(p, msg, now) {
    if (!this.nextScan) this.scan(now);
    const target = [...p.visible].find(v => v.id === msg.id);
    const event = claim(p,target,msg.key,now);
    if (!event) {
      send(p.ws, {type:'result', ok:false});
      return;
    }
    this.save(target);
    const by = p.role === 'walk' ? 'walk' : 'police';
    send(target.ws, {type:'enforced', key:event.key, slug:event.slug, by});
    send(p.ws, {type:'result', ok:true, id:target.id, slug:event.slug, amount:event.amount});
    this.broadcastMarks(target,now);
    this.board();
  }

  webSocketMessage(ws, raw) {
    const p = this.players.get(ws);
    if (!p) return;
    const now = Date.now();
    if (now - p.window >= 1000) { p.window = now; p.count = 0; }
    if (++p.count > 20 || typeof raw !== 'string' || raw.length > 256) return this.drop(ws, 4003);
    let msg;
    try { msg = JSON.parse(raw); } catch { return this.drop(ws, 4003); }
    if (!p.role) {
      if (msg?.type !== 'hello' || typeof msg.role !== 'string' ||
          !Object.hasOwn(ROLES, msg.role) || (p.taipei && msg.role === 'walk')) return this.drop(ws, 4003);
      p.role = msg.role;
      p.enforce = msg.enforce === true;
      p.officer = p.role === 'car' && msg.officer === true;
      signIn(p,msg);
      send(ws, { type:'ready', street:p.street, id:p.id, elapsed:now - p.start, tickets:p.tickets, seq:p.seq ?? p.tickets, enforce:p.enforce });
      this.board();
    } else if (msg === 'ping') {
      send(ws, { type:'pong' });
      for (const other of this.players.values()) {
        if (other !== p && now - other.last > (other.role ? 120000 : 15000)) this.drop(other.ws, 4001);
      }
    } else if (msg === 'horn') {
      if (!p.horn || now - p.horn >= 1200) {
        p.horn = now;
        if (!this.nextScan) this.scan(now);
        for (const v of p.viewers) send(v.ws, { type:'horn', id:p.id });
      }
    } else if (msg?.type==='street' && p.street) {
      streetMessage(this,p,msg,now);
    } else if (msg?.type === 'case' && p.enforce) {
      if (openCase(p,msg,now)) this.broadcastMarks(p,now);
    } else if (msg?.type === 'act' && p.enforce) {
      this.takeCase(p,msg,now);
    } else if (msg?.type === 'seal' && p.enforce) {
      // Local collection has begun. A ticket carousel may stay open for minutes.
      if (p.cases?.length) {
        p.cases = [];
        this.broadcastMarks(p,now);
      }
    } else if (msg?.type === 'ticket') {
      if (closeCase(p,msg.key)) this.broadcastMarks(p,now);
      if (!p.taken?.includes(msg.key) && recordTicket(p, msg, now)) this.board();
      else send(ws, { type:'sync', tickets:p.tickets, seq:p.seq ?? p.tickets });
    } else if (validPose(msg)) {
      if (p.host!=null) return;
      const first = !p.state;
      if (!first && Math.hypot(p.state[0]-msg[0],p.state[1]-msg[1])>.085) p.movedAt=now;
      if (!first && (p.state[4] !== msg[4] || p.state[5] !== msg[5])) {
        if (p.skinAt && now - p.skinAt < 750) return;
        p.skinAt = now;
      }
      p.state = msg;
      p.poseAt = now;
      moveStreet(this,p,now);
      if (first || now >= this.nextScan) this.scan(now);
      for (const v of p.viewers) send(v.ws, { type:'pose', id:p.id, state:msg });
    } else return this.drop(ws, 4003);
    p.last = now;
    this.save(p);
  }

  drop(ws, code = 1000) {
    const p = this.players.get(ws);
    if (!p) return;
    depart(this,p);
    this.players.delete(ws);
    for (const old of p.visible) old.viewers.delete(p);
    if (p.role) {
      this.scan(Date.now());
      this.board();
    }
    try { ws.close(code); } catch { /* already closed */ }
  }

  webSocketClose(ws) { this.drop(ws); }
  webSocketError(ws) { this.drop(ws); }
}
