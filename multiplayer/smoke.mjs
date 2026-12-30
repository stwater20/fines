// Run with Node 26 before publishing the new client. The test drivers
// disconnect on completion. No leaderboard entries are written to storage.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { MAX_ONLINE, NEARBY, PATROL_PAINT } from '../assets/js/game/online-protocol.js';

const live = process.argv.includes('--live');
const base = live ? 'wss://fines-roadroom.54sakuramiku.workers.dev' : 'ws://127.0.0.1:8794';
const origin = live ? 'https://fines.sectools.tw' : 'http://127.0.0.1:8131';
const opened = [];
async function connect(map = 'city', sid = 'drive-' + crypto.randomUUID().replaceAll('-', ''), role = 'car', officer = false) {
  const ws = new WebSocket(base + '/v2/' + map, { protocols: [sid], headers: { Origin: origin } });
  opened.push(ws);
  const messages = [], nearby = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    messages.push(m);
    if (m.type === 'near') {
      if (m.reset) nearby.clear();
      for (const id of m.removed) nearby.delete(id);
      for (const v of m.added) nearby.set(v.id,v);
    }
  };
  async function wait(type, filter = () => true) {
    const signal = AbortSignal.timeout(10000);
    while (true) {
      const msg = messages.find(m => (type === 'admission' ? ['ready','full'].includes(m.type) : m.type === type) && filter(m));
      if (msg) return msg;
      if (ws.readyState === 3) throw Error('Disconnected while waiting for ' + type);
      await once(ws, 'message', { signal });
    }
  }
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Handshake timeout')), 10000);
    ws.onopen = () => { clearTimeout(timer); resolve(); };
    ws.onerror = e => { clearTimeout(timer); reject(Error(e.message || 'WebSocket failed')); };
  });
  const send = obj => ws.send(JSON.stringify(obj));
  send({ type:'hello', role, officer, enforce:true, street:true });
  const {id,type} = await wait('admission');
  if (type === 'full') return null;
  return { ws, wait, id, sid, nearby, messages, send };
}

try {
  const first = await connect();
  const initial = await first.wait('board');
  if (initial.siteCount !== 1) throw Error('Other drivers online, skipping test traffic');
  const rest = await Promise.all(Array.from({length:9}, (_,i) => connect('city',undefined,i===2 ? 'walk' : 'car',i===1)));
  const other = await connect('taipei');
  assert.equal((await other.wait('board')).online,1);
  assert.equal(new Set([first,...rest].map(p=>p.id)).size,10);
  await first.wait('board',m=>m.online===10);
  const pos = x => [x,34,0.2,13,0,0x223344,0,0];
  first.send(pos(0));
  other.send(pos(0));
  rest.forEach((p,i) => p.send(pos(i+1)));
  await first.wait('near',()=>first.nearby.size === NEARBY);
  // A ping response is ordered after the sender's last state.
  await Promise.all(rest.map(p => {p.send('ping');return p.wait('pong');}));
  first.send(pos(.1));
  first.send('ping');
  await first.wait('pong');
  assert.equal(first.nearby.size,8);
  assert.ok(!first.nearby.has(rest.at(-1).id));
  rest[0].send(pos(.9));
  await first.wait('pose',m => m.id===rest[0].id && m.state[0]===.9);
  const wreck = [.8,34,.2,16,0,PATROL_PAINT,0,-.09];
  rest[0].send(wreck);
  const crash = await first.wait('pose', m => m.id === rest[0].id && m.state[3] === 16);
  assert.deepEqual(crash.state, wreck);
  const repaired = [...wreck];
  repaired[3] = repaired[7] = 0;
  rest[0].send(repaired);
  const ready = await first.wait('pose', m => m.id === rest[0].id && m.state[3] === 0);
  assert.deepEqual(ready.state, repaired);
  rest[0].send('horn');
  assert.equal((await first.wait('horn')).id,rest[0].id);
  console.log('PASS 10 players on one map, nearest 8, motion, police wreck and repair, horn');
  // Real sockets, a police/witness race, then a pedestrian reporting a second offence.
  const police = rest[1], walker = rest[2];
  const patrol = pos(2);
  patrol[5] = PATROL_PAINT;
  police.send(patrol);
  walker.send([.1,30,0,0,0,0,0,0]);
  await first.wait('pose',m=>m.id===police.id && m.state[5]===PATROL_PAINT);
  await first.wait('pose',m=>m.id===walker.id && m.state[1]===30);
  const offer = (key,slug,amount) => first.send({type:'case',key,slug,amount});
  const key = crypto.randomUUID().replaceAll('-','');
  offer(key,'red-light',1800);
  await Promise.all([police,walker].map(p=>p.wait('marks',m=>m.marks.some(q=>q.key===key))));
  police.send({type:'act',id:first.id,key});
  await police.wait('result',m=>m.ok);
  walker.send({type:'act',id:first.id,key});
  await walker.wait('result',m=>!m.ok);
  assert.equal((await first.wait('enforced',m=>m.key===key)).by,'police');
  const secondKey = crypto.randomUUID().replaceAll('-','');
  offer(secondKey,'red-curb-parking',600);
  await walker.wait('marks',m=>m.marks.some(q=>q.key===secondKey));
  walker.send({type:'act',id:first.id,key:secondKey});
  assert.equal((await first.wait('enforced',m=>m.key===secondKey)).by,'walk');
  assert.equal((await first.wait('board',m=>m.tickets===2)).total,2400);
  console.log('PASS officer ticket, pedestrian report, one fine per case, live amount');
  await new Promise(resolve=>setTimeout(resolve,700));
  walker.send({type:'street',op:'ask',id:first.id});
  await first.wait('street',m=>m.op==='ask' && m.id===walker.id);
  first.send({type:'street',op:'reply',id:walker.id,yes:true});
  await walker.wait('street',m=>m.op==='ride' && m.host===first.id);
  walker.send({type:'street',op:'leave',id:first.id});
  await first.wait('street',m=>m.op==='end');
  console.log('PASS nearby passenger request, consent, exit at rest');
  const crowd = await Promise.all(Array.from({length:6}, () => connect('taipei')));
  assert.equal(crowd.filter(Boolean).length,5);
  assert.equal(await connect('city'),null);
  assert.equal(await connect('taipei'),null);
  await first.wait('board',m=>m.siteCount===MAX_ONLINE && m.online===10);
  await other.wait('board',m=>m.siteCount===MAX_ONLINE && m.online===6);
  assert.equal(other.nearby.size,0);
  console.log('PASS shared 16-player cap, simultaneous joins, both maps refuse overflow');
  first.send({type:'ticket',seq:1,slug:'seatbelt',amount:1500});
  const score = {type:'ticket',seq:1,slug:'pedestrian-yield',amount:6000};
  rest[0].send(score);
  const board = await first.wait('board',m=>m.top.length===2 && m.tickets===3);
  assert.equal(board.total,3900);
  assert.equal(board.rank,2);
  assert.equal(board.top[0].total,6000);
  rest[0].send(score);
  assert.equal((await rest[0].wait('sync')).tickets,1);
  const resumed = await connect('city',rest[0].sid);
  assert.equal(resumed.id,rest[0].id);
  assert.equal((await resumed.wait('board')).total,6000);
  const before = first.messages.length;
  resumed.ws.close();
  await first.wait('board',m=>first.messages.indexOf(m)>=before && m.online===9 && m.rank===1);
  const replacement = await connect('taipei');
  assert.equal((await replacement.wait('board')).siteCount,16);
  assert.equal((await replacement.wait('board')).online,7);
  console.log('PASS a released city slot is available in Taipei');
  assert.ok(other.messages.every(m=>m.type!=='board' || !m.top.length));
  const last = rest.at(-1);
  last.send({type:'board',online:500});
  const [closed] = await once(last.ws,'close',{signal:AbortSignal.timeout(10000)});
  assert.equal(closed.code,4003);
  console.log('PASS live fine amounts, deduplication, replacement, exit, map isolation, invalid input');
} finally {
  for (const ws of opened) ws.close();
}
