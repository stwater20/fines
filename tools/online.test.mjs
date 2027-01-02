import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { ranking, nearest, recordTicket } from '../multiplayer/scores.js';
import relay, { PublicMap } from '../multiplayer/worker.js';
import { pose, moveToward, validPose, spawnOffset } from '../assets/js/game/online-protocol.js';
import { roadInfo } from '../assets/js/game/layout.js';
import { XinyiMap } from '../assets/js/game/xinyi-map.js';

test('fine totals sort first, then count, then shared rank with no zero-ticket entries', () => {
  const players = [[8,4000],[1,6000],[2,6000],[2,6000],[0,0]]
    .map(([tickets,total],id) => ({tickets,total,id}));
  const result = ranking(players);
  assert.deepEqual(result.map(p=>[p.id,p.rank]), [[2,1],[3,1],[1,3],[0,4]]);
  assert.equal(ranking(players.slice(4)).length, 0);
});

test('only count new tickets from the current drive and validate event amount', () => {
  const p = { tickets:0, total:0, role:'car' };
  const m = { slug:'seatbelt', amount:1500, seq:1 };
  assert.ok(recordTicket(p, m, 0));
  assert.ok(!recordTicket(p, m, 500));
  for (const bad of [{amount:999999},{amount:NaN},{amount:'1500'},{slug:'constructor'},{seq:14}]) {
    assert.ok(!recordTicket(p, { ...m, seq:2, ...bad }, 1000));
  }
  assert.ok(!recordTicket({...p,role:'walk'}, {...m,seq:2}, 1000));
  assert.ok(recordTicket(p, { ...m, seq:2, slug:'red-light', amount:1800 }, 1200));
  assert.equal(p.tickets, 2);
  assert.equal(p.total, 3300);
});

test('everyone shares a map but only the eight nearest are sent, including new arrivals', () => {
  const players = Array.from({length:40}, (_,i)=>({id:i,state:[i*10,3]}));
  assert.deepEqual(nearest(players[0], players).map(p=>p.id),[1,2,3,4,5,6,7,8]);
  players[39].state = [0,1];
  assert.deepEqual(nearest(players[0], players).map(p=>p.id),[39,1,2,3,4,5,6,7]);
  assert.equal(nearest(players[38],players).length,8);
});

test('game packets have finite coordinates and no client-supplied player identity or save', () => {
  const packet = pose({ x:3.15, z:10, h:14, lights:true, sigL:true, braking:true, tickets:13 }, 'sky', 0x223344,
    {position:{y:0},rotation:{z:0}});
  assert.ok(validPose(packet));
  assert.equal(packet[3], 11);
  for (const [k,value] of [[0,Infinity],[1,NaN],[3,32],[4,-1],[5,0x1000000],[6,'0']]) {
    const invalid = [...packet];
    invalid[k] = value;
    assert.ok(!validPose(invalid));
  }
  assert.ok(!validPose([...packet,'pretend-user']));
  const v = {x:0,z:0,h:3.13};
  moveToward(v,[1,0,-3.13], .016);
  assert.ok(v.x > 0 && v.x < 1 && v.h > 3.13);
});

test('public starts have distinct road positions away from intersections', () => {
  const map = new XinyiMap(JSON.parse(readFileSync(new URL('../assets/data/xinyi.json', import.meta.url))));
  for (const taipei of [true,false]) {
    const points = new Set();
    for (let i=0; i<24; i++) {
      const {dx,dz} = spawnOffset(i,taipei);
      const p = taipei ? map.roadInfo(-97.5+dx,-4+dz) : roadInfo(-150+dx,103+dz);
      assert.equal(p.type, 'road');
      points.add([dx,dz].join(','));
    }
    assert.equal(points.size,24);
  }
});

test('a hibernated map recovers the board and clears stale remote vehicles after an exit', () => {
  const socket = id => {
    const data = { id, taipei:false, role:'car', state:[id,0], tickets:1, total:1500 };
    return { deserializeAttachment:()=>data, sent:[], send(s){ this.sent.push(JSON.parse(s)); }, close(){} };
  };
  const a=socket(1), b=socket(2);
  const city = new PublicMap({ getWebSockets:()=>[a,b] });
  city.webSocketClose(b);
  assert.deepEqual(a.sent.find(m=>m.type==='near'), {type:'near',reset:true,added:[],removed:[]});
  assert.equal(a.sent.find(m=>m.type==='board').online, 1);
});

test('only the two public map paths accept browser connections from the site', () => {
  const req = (path,origin) => new Request('https://relay.example' + path, {headers: {
    Origin:origin, Upgrade:'websocket', 'Sec-WebSocket-Protocol':'drive-'+'b'.repeat(32)
  }});
  const site = 'https://fines.sectools.tw';
  assert.equal(relay.fetch(req('/v2/city','https://example.org'),{}).status,403);
  assert.equal(relay.fetch(req('/v2/custom',site),{}).status,400);
  assert.equal(relay.fetch(req('/v1/CTEST22/create',site),{}).status,400);
  const env = { MAPS: { idFromName:name=>name, get:name=>({fetch:()=>name}) } };
  for (const path of ['/v2/city','/v2/taipei']) assert.equal(relay.fetch(req(path,site),env),'public-roads');
});

test('maps share capacity but never poses or ticket rankings, even at matching coordinates', () => {
  const socket = (taipei, id) => {
    const data = { id, taipei, role:'car', state:[0,0], tickets:taipei?0:1, total:taipei?0:1500 };
    return { deserializeAttachment:()=>data, sent:[], send(s){ this.sent.push(JSON.parse(s)); } };
  };
  const a = socket(false,0), b = socket(true,0);
  const city = new PublicMap({getWebSockets:()=>[a,b]});
  city.scan(0);
  city.board();
  for (const ws of [a,b]) {
    assert.deepEqual(ws.sent[0].added,[]);
    assert.equal(ws.sent[1].siteCount,2);
    assert.equal(ws.sent[1].online,1);
  }
  assert.equal(a.sent[1].top.length,1);
  assert.equal(b.sent[1].top.length,0);
});

test('the mobile ranking opens with current data and never rebuilds a hidden list', async t => {
  // Exercise the real HUD without mounting a renderer or making a public connection.
  register('data:text/javascript,' + encodeURIComponent(`
    export function resolve(specifier, context, next) {
      if (!context.parentURL?.endsWith('/game/convoy.js')) return next(specifier, context);
      const stubs = {
        './vehicles.js':'HEAD,TAIL,makeSkin,makeRider,makeLabel,patrolLights,setIndicators',
        './people.js':'animateWalker,makeWalker', './impact.js':'samplePeer',
        './blast.js':'scorched', './trim.js':'trim,releaseTrim'
      };
      if (specifier === './online.js') return {url:'data:text/javascript,export const online=globalThis.testOnline',shortCircuit:true};
      if (!stubs[specifier]) return next(specifier, context);
      return {url:'data:text/javascript,export let '+stubs[specifier],shortCircuit:true};
    }
  `));
  const online = globalThis.testOnline = { map:'city', role:'car', status:'live', count:2, id:0,
    board:{siteCount:5, tickets:1, total:1500, rank:1, top:[{id:0,tickets:1,total:1500,rank:1}]} };
  const cells = {}, elements = {};
  globalThis.matchMedia = () => ({matches:false});
  globalThis.location = {hash:''};
  globalThis.document = {body:{append(){}}, createElement:tag => elements[tag] = {
    setAttribute(){}, classList:{toggle(){}}, style:{setProperty(){}}, append(){},
    querySelector:key=>cells[key]??={}, showModal(){this.open=true;}, blur(){},
    close(){this.open=false;this.onclose();}
  }};
  t.after(() => {
    delete globalThis.document; delete globalThis.location;
    delete globalThis.matchMedia; delete globalThis.testOnline;
  });
  const {connectWorld} = await import('../assets/js/game/convoy.js');
  let releases=0, builds=0;
  cells.ol={replaceChildren(...rows){builds++;this.rows=rows;}};
  const world=connectWorld(null,{root:{querySelector:()=>document.body},info(){}},null,null,
    {touch:true,release(){releases++;}});
  assert.equal(cells.span.textContent,'2 人在線');
  assert.equal(builds,0);
  elements.button.onclick();
  assert.ok(world.open);
  assert.equal(cells.ol.rows.length,1);
  assert.match(cells['.my-rank'].textContent,/1,500/);
  assert.equal(cells['.crew-scroll'].scrollTop,0);
  cells['.crew-scroll'].scrollTop=110;
  online.changed();
  assert.equal(cells['.crew-scroll'].scrollTop,110);
  cells['.crew-close'].onclick();
  assert.equal(releases,2);
  assert.ok(!world.open);
  online.status='full'; online.board=null; online.changed();
  assert.equal(builds,2);
  elements.button.onclick();
  assert.equal(cells.ol.rows.length,0);
  assert.equal(cells['.crew-retry'].hidden,false);
  assert.match(cells['.my-rank'].textContent,/16 人已滿/);
});
