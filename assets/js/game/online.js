// Loaded on explicit multiplayer entry only. The game starts even if the
// socket fails, and no historic tickets or account identifiers are sent.
import { spawnOffset } from './online-protocol.js';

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
  online = new Online(map, role);
  addEventListener('pagehide', () => online.leave());
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  online.connect();
  return online;
}

class Online {
  constructor(map, role) {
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
  ticket(slug, amount) {
    if (this.status === 'live' && this.send({ type:'ticket', seq:this.sequence + 1, slug, amount })) this.sequence++;
  }
  connect() {
    clearTimeout(this.retry);
    this.status = 'connecting';
    this.changed?.();
    let ws;
    try { ws = this.socket = new WebSocket(service + '/v2/' + this.map, this.sid); }
    catch { this.status = 'offline'; this.changed?.(); return; }
    const timer = setTimeout(() => ws.close(), 12000);
    ws.onopen = () => this.send({ type:'hello', role:this.role });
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
          this.sequence = msg.tickets;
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
        case 'sync': this.sequence = msg.tickets; break;
        case 'board':
          this.count = msg.online;
          this.board = msg;
          this.changed?.();
          break;
        case 'near':
          if (msg.reset) this.peers.clear();
          for (const id of msg.removed) this.peers.delete(id);
          for (const peer of msg.added) this.peers.set(peer.id, peer);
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
