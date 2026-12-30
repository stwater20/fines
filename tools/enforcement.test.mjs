import test from 'node:test';
import assert from 'node:assert/strict';
import { PublicMap } from '../multiplayer/worker.js';
import { claim, marks, openCase } from '../multiplayer/enforcement.js';
import { MARK_LIFE, PATROL_PAINT, withinReach } from '../assets/js/game/online-protocol.js';

const event = {type:'case', key:'d'.repeat(32), slug:'red-light', amount:1800};
const act = {type:'act', id:0, key:event.key};
const pose = (z, h=0, paint=0xff4238) => [0,z,h,0,0,paint,0,0];

function room() {
  const ctx = { sockets:[], getWebSockets(){ return this.sockets; } };
  const map = new PublicMap(ctx);
  function join(id,role,z,officer=false,taipei=false,enforce=true,street=false) {
    const ws = {
      readyState:1, sent:[], send(raw){ this.sent.push(JSON.parse(raw)); },
      serializeAttachment(data){ this.data=structuredClone(data); },
      deserializeAttachment(){ return structuredClone(this.data); },
      close(){ this.readyState=3; },
      get(type){ return this.sent.filter(m=>m.type===type); },
      write(message){ map.webSocketMessage(this,JSON.stringify(message)); },
    };
    ctx.sockets.push(ws);
    map.add(ws,{id,taipei,start:Date.now(),window:Date.now(),count:0,last:Date.now(),tickets:0,total:0});
    ws.write({type:'hello',role,officer,enforce,street,meet:street?id.toString(16).padStart(24,'0'):undefined});
    ws.write(pose(z,0,officer?PATROL_PAINT:0xff4238));
    return ws;
  }
  return {ctx,map,join};
}

test('only nearby enforcement roles see marks and the first claim collects the original fine once', () => {
  const {join}=room();
  const car=join(0,'car',10), police=join(1,'car',0,true), walk=join(2,'walk',1), other=join(3,'car',4);
  car.write(event);
  assert.equal(police.get('marks').at(-1).marks[0].slug,'red-light');
  assert.equal(walk.get('marks').at(-1).marks[0].key,event.key);
  assert.equal(other.get('marks').length,0);
  other.write(act);
  assert.equal(other.get('result').at(-1).ok,false);
  police.write({...act,slug:'drunk-driving',amount:999999});
  walk.write(act);
  assert.equal(walk.get('result').at(-1).ok,false);
  assert.equal(police.get('result').at(-1).amount,1800);
  assert.equal(car.get('enforced')[0].by,'police');
  assert.equal(car.get('enforced').length,1);
  assert.deepEqual(walk.get('marks').at(-1).marks,[]);
  assert.deepEqual(car.get('board').at(-1).top,[{id:0,total:1800,tickets:1,rank:1}]);
  // A local ticket already in transit must not double-charge, or consume the next sequence.
  car.write({...event,type:'ticket',seq:1});
  assert.equal(car.data.total,1800);
  car.write({type:'ticket',seq:1,slug:'seatbelt',amount:1500});
  assert.equal(car.data.total,3300);
  assert.equal(car.data.tickets,2);
});

test('pedestrians must approach and face the vehicle, including a scooter', () => {
  const {join}=room();
  const rider=join(0,'scooter',17), walk=join(1,'walk',0);
  rider.write(event);
  walk.write(act);
  assert.equal(walk.get('result').at(-1).ok,false);
  walk.write(pose(1,Math.PI));
  walk.write(act);
  assert.equal(walk.get('result').at(-1).ok,false);
  walk.write(pose(1));
  walk.write(act);
  assert.equal(walk.get('result').at(-1).ok,true);
  assert.equal(rider.get('enforced')[0].by,'walk');
  assert.equal(rider.data.total,1800);
  assert.equal(walk.data.total,0);
  assert.ok(withinReach(false,pose(0),pose(40)));
  assert.ok(!withinReach(false,pose(0),pose(40.01)));
});

test('unmarked, settled, forged, same-player and cross-map actions cannot issue a ticket', () => {
  const {join}=room();
  const car=join(0,'car',8), city=join(1,'car',0,true), taipei=join(1,'car',1,true,true);
  city.write(act);
  car.write({...event,amount:999900});
  car.write({...event,slug:'unknown'});
  assert.equal(city.get('marks').length,0);
  car.write(event);
  taipei.write(act);
  assert.equal(taipei.get('marks').length,0);
  city.write({...act,id:city.data.id});
  city.write({...act,key:'x'.repeat(32)});
  car.write({type:'seal'});
  city.write(act);
  assert.ok(city.get('result').every(m=>!m.ok));
  assert.equal(car.data.tickets,0);
  assert.equal(car.get('enforced').length,0);
});

test('rejoining the nearest eight and worker wake-up restore only unsettled marks', () => {
  const {join,ctx}=room();
  const car=join(0,'car',10);
  car.write(event);
  const police=join(1,'car',0,true);
  assert.equal(police.get('near').at(-1).added[0].marks[0].key,event.key);
  const awake = new PublicMap(ctx);
  awake.webSocketMessage(police,JSON.stringify(act));
  assert.equal(car.data.tickets,1);
  const resumed = new PublicMap(ctx);
  resumed.webSocketMessage(police,JSON.stringify(act));
  assert.equal(police.get('result').at(-1).ok,false);
  assert.equal(car.data.tickets,1);
});

test('expired cases, unavailable vehicles, disguise changes, and rapid retries are rejected', () => {
  const now = 1000;
  const car = {enforce:true,role:'car',last:now,state:pose(12),tickets:0,total:0};
  const officer = {...car,officer:true,visible:new Set([car]),state:pose(0,0,PATROL_PAINT)};
  assert.ok(openCase(car,event,now));
  assert.ok(!openCase(car,event,now));
  assert.equal(marks(car,now+MARK_LIFE).length,0);
  assert.equal(claim(officer,car,event.key,now+MARK_LIFE),null);
  assert.equal(claim({...officer,visible:new Set()},car,event.key,now),null);
  assert.equal(claim({...officer,state:pose(0)},car,event.key,now),null);
  car.state[3]=16;
  assert.equal(claim(officer,car,event.key,now),null);
  car.state[3]=0;
  assert.ok(claim(officer,car,event.key,now));
  const next = {...event,key:'b'.repeat(32),slug:'seatbelt',amount:1500};
  assert.ok(openCase(car,next,now));
  assert.equal(claim(officer,car,next.key,now+100),null);
  assert.ok(claim(officer,car,next.key,now+2000));
  assert.equal(car.total,3300);
});

test('new cases can replace expired ones, stale positions and settled batches are ineligible', () => {
  const now = 50000;
  const car = {enforce:true,role:'car',last:now,poseAt:now-36000,state:pose(12),tickets:0,total:0};
  const officer = {...car,poseAt:now,officer:true,visible:new Set([car]),state:pose(0,0,PATROL_PAINT)};
  assert.ok(openCase(car,event,now-MARK_LIFE));
  const next = {...event,key:'b'.repeat(32)};
  assert.ok(openCase(car,next,now));
  assert.equal(car.cases.length,1);
  assert.equal(claim(officer,car,next.key,now),null);
  car.poseAt = now;
  assert.ok(claim(officer,car,next.key,now));

  const {join} = room();
  const driver=join(0,'car',5), walk=join(1,'walk',1);
  driver.write(event);
  driver.write({...next,slug:'seatbelt',amount:1500});
  assert.equal(walk.get('marks').at(-1).marks.length,2);
  driver.write({type:'seal'});
  assert.deepEqual(walk.get('marks').at(-1).marks,[]);
  walk.write({...act,key:next.key});
  assert.equal(walk.get('result').at(-1).ok,false);
});

test('legacy peers remain connected, with no enforcement messages', () => {
  const {join}=room();
  const car=join(0,'car',5), legacy=join(1,'walk',1,false,false,false);
  car.write(event);
  assert.equal(legacy.get('marks').length,0);
  assert.equal(legacy.data.enforce,false);
  assert.equal(legacy.readyState,1);
});

const enter=(join,id,role,z,officer=false,taipei=false)=>join(id,role,z,officer,taipei,true,true);
const sendStreet=(ws,op,id,data={})=>ws.write({type:'street',op,id,...data});
const replies=(ws,op)=>ws.get('street').filter(m=>m.op===op);

test('a passenger needs mutual visibility, a nearby stationary vehicle and consent',()=>{
  const {join,map}=room();
  const car=enter(join,0,'car',0), walk=enter(join,1,'walk',2);
  const far=enter(join,2,'walk',8), other=enter(join,3,'car',1,false,true);
  sendStreet(far,'ask',0);
  sendStreet(walk,'ask',3);
  sendStreet(car,'reply',1,{yes:true});
  assert.equal(replies(car,'ask').length+replies(other,'ask').length,0);
  assert.equal(walk.data.host,undefined);
  sendStreet(walk,'ask',0);
  assert.equal(replies(car,'ask')[0].id,1);
  assert.equal(walk.data.host,undefined);
  car.write(pose(1));
  sendStreet(car,'reply',1,{yes:true});
  assert.equal(walk.data.host,undefined);
  map.drop(car);
  assert.equal(replies(walk,'ride').length,0);
});

test('driver zero owns passenger pose even after hibernation and disconnect releases the seat',()=>{
  const {ctx,join}=room();
  const car=enter(join,0,'car',0),walk=enter(join,1,'walk',2);
  sendStreet(walk,'ask',0);
  sendStreet(car,'reply',1,{yes:true});
  assert.equal(walk.data.host,0);
  assert.equal(car.data.guest,1);
  const map=new PublicMap(ctx);
  map.webSocketMessage(car,JSON.stringify(pose(12)));
  map.webSocketMessage(walk,JSON.stringify(pose(100)));
  assert.equal(map.players.get(walk).state[1],12);
  map.webSocketMessage(walk,JSON.stringify({type:'street',op:'leave',id:0}));
  assert.equal(walk.data.host,0);
  map.drop(car);
  assert.equal(walk.data.host,undefined);
  assert.equal(replies(walk,'end').length,1);
});

test('no seat request survives a departure and reuse of a public number',()=>{
  const {map,join}=room();
  const car=enter(join,1,'car',0),walk=enter(join,0,'walk',1);
  sendStreet(walk,'ask',1);
  map.drop(walk);
  const replacement=enter(join,0,'walk',1);
  sendStreet(car,'reply',0,{yes:true});
  assert.equal(replacement.data.host,undefined);
  assert.equal(car.data.guest,undefined);
});

test('presets only, nearby and rate limited, with validated vehicle metadata',()=>{
  const {join}=room();
  const car=enter(join,0,'car',0),near=enter(join,1,'walk',1),far=enter(join,2,'car',90);
  for(const n of [-1,'1',100,1,2])sendStreet(car,'say',null,{n});
  assert.deepEqual(replies(near,'said').map(m=>m.n),[1]);
  assert.equal(replies(far,'said').length,0);
  for(const [plate,rim] of [['bad',1],['ABC-1234',5],['ABC-1234',2]])sendStreet(car,'gear',null,{plate,rim});
  assert.deepEqual(replies(near,'meta').map(m=>m.plate),['ABC-1234']);
  assert.equal(car.data.rim,2);
});

test('meet links are scoped to the current map and expire when the sharer leaves',()=>{
  const {join,map}=room();
  const car=enter(join,0,'car',100),walk=enter(join,1,'walk',3),other=enter(join,2,'car',2,false,true);
  for(const q of [walk,other])sendStreet(q,'locate',null,{code:'0'.repeat(24)});
  assert.equal(replies(walk,'point')[0].z,100);
  assert.equal(replies(other,'lost').length,1);
  map.drop(car);
  assert.equal(replies(walk,'lost').length,1);
  assert.equal(walk.data.track,undefined);
});

test('a broadcast preserves expiry and requires a stopped vehicle and officer on foot within five metres',()=>{
  const {join,map}=room();
  const car=enter(join,0,'car',8),officer=enter(join,1,'car',0,true),walk=enter(join,2,'walk',2);
  sendStreet(officer,'pull',0,{key:event.key});
  assert.equal(replies(car,'yield').length,0);
  car.write(event);
  const target=map.players.get(car);
  const until=target.cases[0].until=Date.now()+9500;
  sendStreet(walk,'pull',0,{key:event.key});
  sendStreet(officer,'pull',0,{key:event.key});
  assert.equal(replies(car,'yield').length,1);
  assert.ok(replies(car,'yield')[0].ms<=9500);
  assert.equal(target.cases[0].until,until);
  officer.write(act);
  assert.equal(officer.get('result').at(-1).ok,false);
  sendStreet(officer,'foot',null,{out:true});
  officer.write(act);
  assert.equal(officer.get('result').at(-1).ok,false);
  officer.write(pose(5,0,PATROL_PAINT));
  target.movedAt=Date.now();
  officer.write(act);
  assert.equal(officer.get('result').at(-1).ok,false);
  target.movedAt-=900;
  officer.write(act);
  assert.equal(officer.get('result').at(-1).ok,true);
  assert.equal(car.get('enforced').length,1);
});
