
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { makePaper, streetFrame, dialTasks, judgeDial } from '../assets/js/practice.js';

const bank = JSON.parse(execFileSync('python3', ['-B', '-c', `
import json, practice
data = practice.topics()
assert set(data) == set(practice.QUESTIONS) == {v['slug'] for v in practice.VIOLATIONS}
assert set(practice.SCENES) <= set(data)
print(json.dumps(data))
`], {cwd:new URL('.',import.meta.url),encoding:'utf-8'}));

test('every violation has distinct alternatives, feedback and a game destination', () => {
  assert.equal(Object.keys(bank).length,34);
  assert.deepEqual([...new Set(Object.values(bank).map(item=>item.kind))].sort(),
    ['crash','gap','ped','quiz','signal','speed','turn']);
  for (const item of Object.values(bank)) {
    assert.equal(new Set(item.choices).size,3);
    assert.ok(item.title && item.note && item.question && item.choices.every(Boolean));
    assert.match(item.game,/^(play|freeway)\//);
  }
});
for (const role of ['car','scooter']) {
  test(role+' exam reproduces shared order and excludes the other vehicle class', () => {
    const seen = new Set();
    for (let seed=0; seed<100; seed++) {
      const paper = makePaper(bank,role,seed);
      assert.deepEqual(paper,makePaper(bank,role,seed));
      assert.notDeepEqual(paper,makePaper(bank,role,seed+1));
      assert.equal(paper.length,10);
      assert.equal(new Set(paper.map(row=>row.id)).size,10);
      assert.equal(paper.filter(row=>bank[row.id].role===role).length,4);
      assert.equal(paper.filter(row=>bank[row.id].role==='both').length,6);
      for (const row of paper) {
        assert.deepEqual([...row.order].sort(),[0,1,2]);
        seen.add(row.order[0]);
      }
    }
    assert.equal(seen.size,3);
  });
}
test('sign boundaries for both speed zones', () => {
  for (const [i,high] of [100,80].entries()) {
    for (const v of [60,high]) assert.ok(judgeDial('speed',i,v).ok);
    for (const v of [55,high+5]) assert.ok(!judgeDial('speed',i,v).ok);
  }
});
test('tunnel distances are inclusive minima', () => {
  assert.equal(dialTasks.gap.length,3);
  for (const [i,minimum] of [20,50,100].entries()) {
    assert.ok(!judgeDial('gap',i,minimum-5).ok);
    for (const v of [minimum,minimum+5]) assert.ok(judgeDial('gap',i,v).ok);
  }
});
test('light changes, braking distance and overshoot are time-based', () => {
  assert.equal(streetFrame('signal',0.99).light,'綠燈');
  assert.equal(streetFrame('signal',1).light,'黃燈');
  assert.equal(streetFrame('signal',3.2).light,'紅燈');
  assert.ok(streetFrame('signal',4).failed);
  const stopped = streetFrame('signal',4,1.5);
  assert.ok(stopped.stopped && !stopped.failed);
  assert.equal(stopped.speed,0);
  assert.equal(stopped.distance,10.5);
  assert.equal(streetFrame('signal',10,1.5).distance,10.5);
  assert.ok(!streetFrame('signal',6,2.55).failed);
  assert.ok(streetFrame('signal',6,2.56).failed);
});
test('pedestrian is still crossing when the vehicle first stops', () => {
  const waiting = streetFrame('ped',4,1.5);
  assert.ok(waiting.stopped && !waiting.failed && waiting.crossing<1);
  assert.equal(streetFrame('ped',5.6,1.5).crossing,1);
  assert.ok(streetFrame('ped',5).failed);
});
