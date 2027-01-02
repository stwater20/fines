import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import { tracker,key,read,points,dayNumber,dateString,week,weekly,personality,daily,matches,passed } from '../assets/js/journey.js';
import { decodeJourney,places,plan,Drive } from '../assets/js/freeway/drive.js';
const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const roads=JSON.parse(file('assets/data/freeway/roads.json'));
const base=Date.parse('2027-01-03T15:59:59.999Z'), day=dayNumber(base);
function local(){
  const m=new Map();
  return {setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k),removeItem:k=>m.delete(k)};
}
test('Taiwan day rolls at midnight, Monday starts next weekly color',()=>{
  assert.equal(dateString(day),'2027-01-03');
  assert.equal(dayNumber(base+1),day+1);
  assert.equal(week(day+1),week(day)+1);
  assert.deepEqual(weekly(day),weekly(day-6));
  assert.notEqual(weekly(day)[1],weekly(day+1)[1]);
});
test('All 44 course and weather combinations resolve to playable real road endpoints and keep shared settings',()=>{
  const set=new Set();
  for(let d=day;d<day+44;d++){
    const mission=daily(d),u=new URL(mission.href,'https://example.org/');
    const {section,scale,period}=decodeJourney(u.search);
    assert.equal(u.searchParams.get('daily'),dateString(d));
    assert.equal(u.pathname,'/freeway/'+mission.id+'/');
    const road=roads[mission.id], stops=places(road).map(p=>p.m);
    for(const end of section)assert.ok(stops.includes(end),mission.name+' '+end);
    const course=plan(road,...section);
    assert.ok(matches(mission,course,scale,period));
    assert.ok(!matches(mission,course,1,period));
    assert.ok(!matches(mission,course,scale,'fog'));
    assert.ok(!matches(mission,plan(road,...section.reverse()),scale,period));
    set.add(mission.id+mission.period);
  }
  assert.equal(set.size,44);
});
test('Daily is winnable by obeying limits and using cruise on each course',()=>{
  for(let d=day;d<day+11;d++){
    const m=daily(d);
    const trip=new Drive(plan(roads[m.id],m.from,m.to),10);
    trip.cruise=true;
    let tickets=0;
    for(let i=0;i<20000&&trip.remaining;i++)
      tickets+=trip.step(1/30,{}).filter(e=>e.slug).length;
    assert.equal(trip.remaining,0,m.label);
    assert.ok(passed(trip.safe,trip.s,tickets),m.label);
  }
  assert.ok(!passed(899.99,1000,0));
  assert.ok(!passed(1000,1000,1));
  assert.ok(passed(900,1000,0));
});
test('A day earns one reward, high score retained, expired invite only stamps the road',()=>{
  let ms=base;
  const store=local(), t=tracker(store,()=>ms);
  t.finish('3a',dateString(day),98);
  t.finish('3a',dateString(day),92);
  assert.equal(points(t.data),70);
  assert.equal(t.data.days[day],98);
  assert.deepEqual(t.colors(),[weekly(day)[1]]);
  ms++;
  t.finish('2a',dateString(day),100);
  assert.equal(points(t.data),90);
  assert.equal(t.data.days[day+1],undefined);
  assert.deepEqual(read(store),t.data);
});
test('Real moving seconds sampled across saves, pauses ignored, exercise points counted once, other tab preserved',()=>{
  const store=local(), t=tracker(store,()=>base), other=tracker(store,()=>base);
  for(let i=0;i<449;i++)t.drive('city',.2,1,true);
  t.drive('city',12,100,false);t.drive('city',.2,0,true);
  other.solve('red-light');other.solve('red-light');
  t.flush();
  assert.equal(points(t.data),29);
  assert.equal(t.data.stamps.city,day);
  assert.ok(!t.data.last);
  const resumed=tracker(store,()=>base);
  for(let i=0;i<452;i++)resumed.drive('ride',.2,2,true);
  resumed.ticket(1200);
  const y=resumed.data.years['2027'];
  assert.equal(y.count,1);assert.equal(y.amount,1200);
  assert.equal(y.metres,1353);
  assert.ok(Math.abs(y.seconds-180.2)<.001);
  assert.equal(personality(resumed.data.last)[0],'夜路巡航家');
  assert.ok(Math.abs(resumed.data.sample.seconds-.2)<.001);
  resumed.clear();
  assert.ok(!store.getItem(key));
});
test('Annual boundary splits a drive even before local save, blocked storage never stops game',()=>{
  let ms=Date.parse('2026-12-31T15:59:59.999Z');
  const t=tracker(local(),()=>ms);
  t.drive('taipei',.1,4,true);
  ms++;t.drive('taipei',.1,5,false);t.flush();
  assert.equal(t.data.years['2026'].safe,4);
  assert.equal(t.data.years['2027'].metres,5);
  const denied=tracker(undefined,()=>ms);
  denied.ticket(800);denied.stamp('ride');
  assert.equal(denied.available,false);
  assert.equal(denied.data.years['2027'].amount,800);
});
test('Every violation connects to a corresponding exercise and calculator, all utility pages share the navigation state',()=>{
  let count=0;
  for(const slug of readdirSync(new URL('../violations/',import.meta.url),{withFileTypes:true})){
    if(!slug.isDirectory())continue;
    count++;
    const html=file('violations/'+slug.name+'/index.html');
    for(const target of ['practice','calculator'])assert.ok(html.includes('../../'+target+'/?case='+slug.name+'"'));
  }
  assert.equal(count,34);
  for(const page of ['practice','calculator','cameras','passport'])
    assert.match(file(page+'/index.html'),/aria-current="location">查詢與練習/);
});
