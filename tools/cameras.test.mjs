import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare,filterRows,practice,lookupLink,restoreSelection} from '../assets/js/cameras.js';
import {decodeJourney,places,plan,boreAt} from '../assets/js/freeway/drive.js';

const json=path=>JSON.parse(readFileSync(new URL('../assets/data/'+path,import.meta.url)));
const data=json('cameras/map.json'),roads=json('freeway/roads.json'),records=prepare(data);
const select=filters=>filterRows(records,filters);
const stops=select({kind:'stop'}),highway=select({kind:'national'});

test('reviewed snapshot, county outlines and unavailable markers',()=>{
  assert.equal(Object.keys(data.areas).length,22);
  for(const polys of Object.values(data.areas))assert.ok(polys.some(p=>p.length>3));
  assert.equal(select({kind:'local'}).length,1774);
  assert.equal(highway.length,176);
  assert.equal(records.filter(r=>!r.point).length,2);
  assert.equal(highway.filter(r=>r.note?.includes('里程樁')).length,9);
  for(const row of records){
    if(row.point) {
      const [x,y]=row.point;
      assert.ok(x>117 && x<123 && y>21 && y<27);
    }else assert.match(row.note,/僅列文字/);
    if(row.kind!=='stop')assert.ok(row.limit>=20 && row.limit<=110);
    assert.ok(row.address && row.label);
  }
});

test('query terms, script variants, county, speed, direction, empty states',()=>{
  const taipei=select({q:'台北'});
  assert.ok(taipei.length>1);
  assert.deepEqual(taipei,select({q:'臺北'}));
  assert.deepEqual(select({q:'國五'}),select({q:'國道５號'}));
  assert.equal(select({q:'國一',area:'10'}).length,0);
  assert.ok(select({q:'國十',area:'10'}).length);
  assert.ok(select({q:'圓山',kind:'stop',area:'1'}).length);
  assert.equal(select({area:'連江縣'}).length,0);
  assert.equal(select({kind:'stop',limit:50}).length,0);
  assert.equal(select({q:'<script>'}).length,0);
  const tunnel=select({q:'雪隧 南往北',limit:'90'});
  assert.ok(tunnel.length);
  for(const t of tunnel) {
    assert.equal(t.limit,90);assert.equal(t.direction,'南往北');
    assert.equal(boreAt(roads[t.road],'北',t.m)[3],'雪山');
  }
});

const home='https://fines.sectools.tw/cameras/';
test('map keys are unique and independent of snapshot order',()=>{
  const keys=rows=>rows.map(r=>r.id).sort();
  assert.equal(new Set(keys(records)).size,records.length);
  assert.deepEqual(keys(prepare({...data,rows:[...data.rows].reverse()})),keys(records));
});

test('share and back restore a selected tunnel camera or interchange and its practice links',()=>{
  for(const filters of [{q:'雪隧',kind:'national',area:'5',limit:'90'},{q:'石碇交流道',kind:'stop'}]){
    const rows=select(filters),active=rows.at(-1),page=Math.floor((rows.length-1)/5);
    const url=lookupLink(home,filters,page,active);
    assert.equal(url.searchParams.get('id'),active.id);
    assert.equal(url.searchParams.get('page'),String(page+1));
    assert.equal(url.searchParams.get('q'),filters.q);
    assert.equal(url.hash,'#cm-card');
    const copy=Object.fromEntries(url.searchParams);
    const refreshed=filterRows(prepare(data),{...copy,area:copy.road||copy.city});
    const saved=restoreSelection(refreshed,url.searchParams);
    assert.deepEqual(saved,{active,page});
    const links=r=>practice(r,data.roads[r.road]);
    assert.ok(links(active).length);
    assert.deepEqual(links(saved.active),links(active));
  }
});

test('paging, stale IDs, out-of-range pages and filter changes',()=>{
  const filters={area:'臺北市'},rows=select(filters);
  const link=lookupLink(home,filters,2,rows[2]);
  assert.equal(link.searchParams.get('city'),'臺北市');
  assert.deepEqual(restoreSelection(rows,link.searchParams),{active:rows[2],page:2});
  assert.deepEqual(restoreSelection(rows,new URLSearchParams('page=3')),{active:null,page:2});
  assert.deepEqual(restoreSelection(rows,new URLSearchParams('id=obsolete&page=9999')),{active:null,page:0});
  assert.deepEqual(restoreSelection([],link.searchParams),{active:null,page:0});
  assert.deepEqual(restoreSelection(stops,link.searchParams),{active:null,page:2});
  assert.deepEqual(restoreSelection(rows,new URLSearchParams({id:rows[7].id,page:'-9'})),{active:rows[7],page:1});
  const changed=lookupLink(link,{kind:'stop'},0,null);
  assert.equal(changed.search,'?kind=stop');
  assert.deepEqual(restoreSelection(stops,changed.searchParams),{active:null,page:0});
});

function journey(row,link){
  const url=new URL(link.href,'https://fines.sectools.tw/cameras/');
  assert.equal(url.pathname,'/freeway/'+row.road+'/');
  assert.equal(url.hash,'#fw-form');
  const {section,scale}=decodeJourney(url.search),r=roads[row.road];
  assert.equal(scale,10);
  assert.ok(section.every(n=>places(r).some(stop=>n===stop.m)));
  return plan(r,...section);
}

test('each eligible camera is in the selected game itinerary and direction',()=>{
  const seen=new Set();
  for(const row of highway) {
    const links=practice(row,data.roads[row.road]);
    if(row.camera==null) {
      assert.equal(links.length,0);
      assert.match(row.note,/不計入/);
      continue;
    }
    const course=journey(row,links[0]);
    assert.equal(links.length,1);
    assert.ok(course.cameras.some(c=>c.id===row.camera && c.limit===row.limit && c.m===row.m));
    assert.ok(row.direction.endsWith(course.dir));
    assert.ok(!seen.has(row.camera));
    seen.add(row.camera);
  }
  assert.equal(seen.size,170);
  assert.equal(seen.size,Object.values(roads).reduce((n,r)=>n+r.cameras.length,0));
});

test('all facilities match game stops, shared signs and terminal metres',()=>{
  assert.equal(stops.length,Object.values(roads).reduce((n,r)=>n+places(r).length,0));
  for(const row of stops){
    const r=roads[row.road],links=practice(row,data.roads[row.road]);
    assert.ok(places(r).some(s=>s.m===row.m && s.number===row.km && s.label===row.address));
    assert.equal(links.length,row.m===r.first||row.m===r.last?1:2);
    for(const link of links)assert.equal(journey(row,link).start,row.m);
  }
});
