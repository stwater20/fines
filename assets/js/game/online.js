// Loaded on explicit multiplayer entry only. The game starts even if the
// socket fails, and no historic tickets or account identifiers are sent.
import { ACTION_DELAY, spawnOffset } from './online-protocol.js';

const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
const service = local ? 'ws://127.0.0.1:8794' : 'wss://fines-roadroom.54sakuramiku.workers.dev';

export let online;

export function joinMap(mapURL) {
  const params = new URLSearchParams(location.search);
  const map = params.get('map') === 'taipei' ? 'taipei' : 'city';
  if (map === 'taipei') {
    document.body.dataset.map = mapURL;
    document.querySelector('#loading p').textContent = '正在載入真實台北…';
  }
  document.body.dataset.online = 'true';
  const role = params.get('role') === 'scooter' ? 'scooter' :
    map === 'city' && params.get('role') === 'walk' ? 'walk' : 'car';
  online = new Online(map, role, params.get('role') === 'police');
  addEventListener('pagehide', () => online.leave());
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  online.connect();
  return online;
}

function timedMarks(marks) {
  const now = performance.now();
  return marks.map(m => ({key:m.key, slug:m.slug, until:now+m.ms}));
}

class Online {
  constructor(map, role, officer = false) {
    this.officer = officer;
    this.enforce = false;
    this.meet = crypto.randomUUID().replaceAll('-','').slice(0,24);
    this.gear = {};
    this.street = false;
    this.nextAction = 0;
    this.map = map;
    this.role = role;
    this.sid = 'drive-' + crypto.randomUUID().replaceAll('-', '');
    this.peers = new Map();
    this.status = 'connecting';
    this.attempt = 0;
    this.count = 0;
    this.sequence = 0;
    this.admission = new Promise(resolve => {
      this.admitted = resolve;
      setTimeout(resolve, 1800); // keep the map playable if the relay is down
    });
  }
  async spawn(player) {
    await this.admission;
    const { dx, dz } = spawnOffset(this.id ?? 0, this.map === 'taipei');
    player.x += dx;
    player.z += dz;
  }
  send(value) {
    if (this.socket?.readyState === 1 && this.socket.bufferedAmount < 4096) {
      this.socket.send(JSON.stringify(value));
      return true;
    }
    return false;
  }
  event(op,data={}) {
    return this.street && this.status==='live' && this.send({type:'street',op,...data});
  }
  offer(tk) {
    if (!this.enforce || this.status !== 'live') return;
    const key = crypto.randomUUID().replaceAll('-', '');
    if (this.send({type:'case', key, slug:tk.v.slug, amount:tk.charge})) tk.key = key;
  }
  seal() {
    if (this.enforce && this.status === 'live') this.send({type:'seal'});
  }
  ticket(slug, amount, key) {
    if (this.status === 'live' && this.send({ type:'ticket', seq:this.sequence + 1, slug, amount, key })) this.sequence++;
  }
  act(id, key, position) {
    const now = performance.now();
    if (!this.enforce || this.status !== 'live' || now < this.nextAction) return false;
    // Report the current heading first. A pedestrian may have just turned.
    if (!this.send(position) || !this.send({type:'act', id, key})) return false;
    this.nextAction = now + ACTION_DELAY;
    return true;
  }
  connect() {
    clearTimeout(this.retry);
    this.status = 'connecting';
    this.changed?.();
    let ws;
    try { ws = this.socket = new WebSocket(service + '/v2/' + this.map, this.sid); }
    catch { this.status = 'offline'; this.changed?.(); return; }
    const timer = setTimeout(() => ws.close(), 12000);
    ws.onopen = () => this.send({ type:'hello', role:this.role, officer:this.officer, enforce:true, street:true, meet:this.meet, ...this.gear, park:this.park });
    ws.onmessage = e => {
      if (ws !== this.socket || this.quit) return;
      const msg = JSON.parse(e.data);
      switch (msg.type) {
        case 'full':
          this.status = 'full';
          this.admitted();
          this.changed?.();
          break;
        case 'ready':
          clearTimeout(timer);
          this.id = msg.id;
          this.admitted();
          this.started = performance.now() - msg.elapsed;
          this.sequence = msg.seq ?? msg.tickets;
          this.enforce = !!msg.enforce;
          this.street = !!msg.street;
          this.status = 'live';
          this.attempt = 0;
          this.lastPong = Date.now();
          this.pulse = setInterval(() => {
            if (Date.now() - this.lastPong > 65000) ws.close();
            else this.send('ping');
          }, 25000);
          this.changed?.();
          break;
        case 'pong': this.lastPong = Date.now(); break;
        case 'sync': this.sequence = msg.seq ?? msg.tickets; break;
        case 'marks': {
          const peer = this.peers.get(msg.id);
          if (peer) peer.marks = timedMarks(msg.marks);
          break;
        }
        case 'street':
          if (msg.op==='meta') {
            const peer=this.peers.get(msg.id);
            if (peer) Object.assign(peer,msg);
          } else this.onStreet?.(msg);
          break;
        case 'enforced': this.enforced?.(msg); break;
        case 'result': this.result?.(msg); break;
        case 'board':
          this.count = msg.online;
          this.board = msg;
          this.changed?.();
          break;
        case 'near':
          if (msg.reset) this.peers.clear();
          for (const id of msg.removed) this.peers.delete(id);
          for (const peer of msg.added) {
            peer.marks = timedMarks(peer.marks || []);
            this.peers.set(peer.id, peer);
          }
          this.refresh?.();
          break;
        case 'pose': {
          const peer = this.peers.get(msg.id);
          if (peer) peer.state = msg.state;
          break;
        }
        case 'horn': this.horn?.(msg.id); break;
      }
    };
    ws.onclose = e => {
      clearTimeout(timer);
      if (ws !== this.socket) return;
      clearInterval(this.pulse);
      this.peers.clear();
      this.enforce = this.street = false;
      this.onStreet?.({op:'disconnect'});
      this.refresh?.();
      if (this.quit) return;
      this.board = null;
      this.count = 0;
      if (e.code === 4004 || this.status === 'full') this.status = 'full';
      else if (e.code === 4002 || e.code === 4003 || this.attempt >= 4) this.status = 'offline';
      else {
        this.status = 'connecting';
        this.retry = setTimeout(() => this.connect(), 1000 * 2 ** this.attempt++);
      }
      this.changed?.();
    };
  }
  leave() {
    this.quit = true;
    clearInterval(this.pulse);
    clearTimeout(this.retry);
    this.socket?.close();
  }
}
