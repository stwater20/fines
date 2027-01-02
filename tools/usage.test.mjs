import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { group, visitor } from '../assets/js/usage.js';
import { validated,createSQL,addSQL,values,dateAt } from '../metrics/schema.js';
import worker from '../metrics/worker.js';
const start=Date.parse('2027-01-02T15:59:59Z');
const day=86400000;
test('Taiwan daily browser count, D1, D7 and no repeating first visits',()=>{
  const visit=visitor(start);
  assert.deepEqual(visit.flags,{unique:1,first:1});
  assert.deepEqual(visitor(start+200,visit.next).flags,{});
  const tomorrow=visitor(start+1000,visit.next);
  assert.deepEqual(tomorrow.flags,{unique:1,d1:1});
  assert.deepEqual(visitor(start+day*7,tomorrow.next).flags,{unique:1,d7:1});
  assert.deepEqual(visitor(start+day*8,tomorrow.next).flags,{unique:1});
  assert.equal(dateAt(start+1000),'2027-01-03');
});
test('Page grouping drops all detail, game roles and arbitrary user input',()=>{
  assert.equal(group('/play/','?role=police&mode=online'),'online');
  assert.equal(group('/cameras/','?q=test'),'cameras');
  assert.equal(group('/freeway/1/',''),'freeway');
  assert.equal(group('/anything',''),'other');
});
const valid={page:'play',device:'mobile',views:1,unique:1,first:1,frames:120,slow:10};
test('Aggregate schema has bounded numbers, rejects unknown fields and impossible combinations',()=>{
  assert.ok(validated(valid));
  for(const bad of [{id:2},{url:'path'},{load:123},{page:'route'},{views:3},{slow:121},{frames:-3},{d7:1}]){
    assert.equal(validated({...valid,...bad}),null);
  }
});
test('Aggregate adds numeric fields only and separates dates and device groups',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(createSQL);
  const stmt=db.prepare(addSQL);
  stmt.run(...values(start,valid));
  stmt.run(...values(start,{...valid,unique:0,first:0}));
  stmt.run(...values(start,{...valid,device:'desktop'}));
  stmt.run(...values(start+day,valid));
  const rows=db.prepare('SELECT * FROM usage').all();
  assert.equal(rows.length,3);
  assert.equal(rows[0].views,2);
  assert.equal(rows[0].unique,1);
  assert.equal(rows[0].frames,240);
  db.close();
});
test('No public report, cross-origin ingestion or invalid body',async()=>{
  const send=(path,options)=>worker.fetch(new Request('https://example.org/'+path,options),{REPORT_TOKEN:'test'});
  assert.equal((await send('report')).status,403);
  assert.equal((await send('count',{method:'POST'})).status,403);
  assert.equal((await send('count',{method:'POST',headers:{Origin:'https://fines.sectools.tw','Content-Length':999}})).status,400);
});
