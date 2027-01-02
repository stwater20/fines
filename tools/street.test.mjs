import test from 'node:test';
import assert from 'node:assert/strict';
import { TouchBudget, touchSize } from '../assets/js/game/quality.js';
import { PLACES, nearestStop, dayKey, weekly, logTicket, review, QUIZ, bearing } from '../assets/js/game/street-data.js';
import { captureTicket, captureFrame, fileTicket, erasePhotos } from '../assets/js/game/casebook.js';
import { quickAction } from '../assets/js/game/street-ui.js';
import { BY_SLUG } from '../assets/js/violations-data.js';

test('street dock prioritizes the passenger and the officer without requiring a keyboard',()=>{
  const ctx={officer:true,player:{x:0,z:0}};
  const s={street:true,atRest:true,stop:{id:'mart'}};
  assert.deepEqual(quickAction(s,ctx,true),['pull','攔查']);
  assert.deepEqual(quickAction({...s,invite:{}},ctx,true),['invite','邀請']);
  assert.deepEqual(quickAction({...s,seat:true},ctx,true),['leave','下車']);
  assert.deepEqual(quickAction({...s,patrol:{}},ctx,true),['exit','下車']);
  assert.equal(quickAction({...s,guest:1},ctx,false),null);
  assert.deepEqual(quickAction({...s,street:false},ctx,true),['visit','進店']);
});

test('street dock filters unavailable services and keeps the way back to a parked car',()=>{
  const ctx={player:{x:0,z:0}};
  const s={atRest:true,stop:{id:'lot'}};
  assert.deepEqual(quickAction(s,ctx),['visit','停車']);
  assert.deepEqual(quickAction(s,{...ctx,riding:true}),['exit','下車']);
  assert.equal(quickAction({...s,atRest:false},ctx),null);
  assert.deepEqual(quickAction({...s,stop:{id:'fest'}},ctx),['exit','下車']);
  const walker={...s,foot:true,nearestDriver:()=>true};
  assert.equal(quickAction(walker,ctx),null);
  assert.deepEqual(quickAction({...walker,stop:{id:'fest'}},ctx),['visit','廟會']);
  assert.deepEqual(quickAction({...walker,street:true},ctx),['ask','搭車']);
  assert.deepEqual(quickAction({...walker,street:true,park:{x:4,z:0}},ctx),['exit','上車']);
});

test('touch quality responds to sustained stutter within 24 real frames and has recovery hysteresis',()=>{
  const governor=new TouchBudget();
  governor.frame(1200);
  for (let i=0;i<23;i++)assert.equal(governor.frame(i%4===0?34:16),1);
  assert.equal(governor.frame(16),0);
  for(let i=0;i<539;i++)assert.equal(governor.frame(16),0);
  assert.equal(governor.frame(16),1);
  for(let i=0;i<24;i++)governor.frame(i===12?230:16);
  assert.equal(governor.tier,1);
  for(let i=0;i<24;i++)governor.frame(33);
  assert.equal(governor.tier,0);
  for(let i=0;i<540;i++)assert.equal(governor.frame(16),0);
});

test('mobile render budget is orientation independent and lowers resolution on large screens too',()=>{
  for (const [w,h] of [[320,568],[390,844],[1024,1366]]) {
    const high=touchSize(w,h,1.08),low=touchSize(w,h,.82);
    assert.ok(low<high);
    assert.ok(w*h*low**2<340001 && w*h*high**2<540001);
    assert.equal(touchSize(h,w,1.08),high);
  }
});

test('city destinations have reachable entrances and each quiz names a valid offence',()=>{
  for (const stop of PLACES.filter(q=>q.face)) {
    assert.equal(nearestStop({x:stop.x,z:stop.z+stop.face*4}),stop);
  }
  assert.equal(nearestStop({x:0,z:0}),null);
  assert.equal(bearing({x:0,z:0,h:0},{x:1,z:0}),Math.PI/2);
  for (const [,who,slug] of QUIZ) {
    assert.match(who,/^[AB]$/);
    assert.ok(BY_SLUG[slug]?.short);
  }
});

test('seven local days include zeroes and cross New Year, records are bounded separately',()=>{
  const save={};
  for(let i=0;i<10;i++){
    const at=new Date(2026,11,26+i,14).getTime();
    logTicket(save,dayKey(at),{slug:'seatbelt',id:i,charge:1500,at});
  }
  assert.equal(dayKey(new Date(2027,0,1)),'2027-01-01');
  assert.equal(save.files.length,8);
  assert.deepEqual(save.files.map(d=>d.id),[9,8,7,6,5,4,3,2]);
  const w=weekly(save,new Date(2027,0,5));
  assert.equal(w.days[0].date,'2026-12-30');
  assert.equal(w.count,6);
  assert.equal(w.days[6].n,0);
  assert.equal(w.cost,9000);
  assert.deepEqual(w.top,[['seatbelt',6]]);
});

test('review uses captured facts and does not change a ticket',()=>{
  const doc={slug:'seatbelt',charge:1500,facts:{belt:false,kmh:32}};
  assert.match(review(doc,[1500,1500],'facts'),/維持原判/);
  assert.match(review({...doc,facts:{belt:false,kmh:0}},null,'facts'),/不足/);
  assert.match(review(doc,[100,500],'amount'),/不符/);
  assert.match(review({...doc,duplicate:true},[100,500],'duplicate'),/建議回報/);
  assert.match(review({slug:'red-light',facts:{}},null,'facts'),/不足/);
  assert.equal(doc.charge,1500);
});

test('async evidence stays out of the progress save and cannot be restored after erasure',t=>{
  const saved=new Map(), pending=[], save={};
  const shot={getContext:()=>({drawImage(){}}),toBlob:f=>pending.push(f)};
  globalThis.document={createElement:()=>shot};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});
  globalThis.FileReader=class { readAsDataURL(){this.result='data:image/jpeg;base64,ABC';this.onload();} };
  t.after(()=>{delete globalThis.document;delete globalThis.localStorage;delete globalThis.FileReader;});
  for(const id of ['a','b']) {
    const ticket={key:id,v:BY_SLUG.seatbelt,charge:1500};
    captureTicket(ticket,{role:'car',kmh:30},{});
    captureFrame({width:1080,height:1920});
    fileTicket(save,ticket);
  }
  pending[0]({size:7000});
  assert.equal(saved.size,1);
  assert.ok(!JSON.stringify(save).includes('base64'));
  erasePhotos(save.files);
  pending[1]({size:9000});
  assert.equal(saved.size,0);
  assert.equal(shot.height,512);
  for(let id=0;id<10;id++)fileTicket(save,{file:{slug:'seatbelt',id,charge:1500,at:Date.now()}});
  assert.equal(new Set(save.files.map(d=>d.slot)).size,8);
});
