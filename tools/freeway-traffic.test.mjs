import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Drive,plan} from '../assets/js/freeway/drive.js';

const roads=JSON.parse(readFileSync(new URL('../assets/data/freeway/roads.json',import.meta.url),'utf8'));
const city=()=>new Drive(plan(roads[1],23000,41000),1);

test('等候起步時對向車照常通過，兩側換道的空間不會消失',()=>{
  const t=city();
  const start=t.cars.map(c=>c.z);
  const oncoming=t.oncoming[0].z;
  for(let i=0;i<350;i++)t.step(.06,{});
  assert.deepEqual(t.cars.map(c=>c.z),start);
  assert.notEqual(t.oncoming[0].z,oncoming);
  for(const side of [-1,1])assert.equal(t.neighbour(side),undefined);
});

test('並排能靠近但不穿車，鬆手後鄰車讓出空檔也不會自動換道',()=>{
  const t=city();
  t.speed=96;
  t.cruise=true;
  t.cars=[{lane:0,z:1,pace:.96,speed:96}];
  for(let i=0;i<9;i++)t.step(.08,{l:true});
  assert.match(t.caution,/左側有車/);
  const x=t.x;
  assert.ok(x<-.8&&x>-1.31);
  for(let i=0;i<60;i++)t.step(.08,{});
  assert.equal(t.lane,1);
  assert.equal(t.signal,0);
  assert.ok(t.cars[0].z< -14);
  assert.equal(t.x,x);
  for(let i=0;i<7;i++)t.step(.08,{l:true});
  assert.equal(t.lane,0);
});

test('高速接近慢車先保留煞車空間，持續踩油門跟車不反覆衝刺',()=>{
  const t=city();
  t.speed=168;
  t.cars=[{lane:0,z:46,pace:.84,speed:84,truck:true},{lane:1,z:110,pace:.8,speed:80}];
  assert.equal(t.neighbour(-1),t.cars[0]);
  const car=t.cars[1];
  for(let i=0;i<400;i++){
    const before=t.speed;
    t.step(.08,{gas:true});
    assert.ok(before-t.speed<=7*.08*3.6+1e-5);
    assert.ok(car.z>=7);
    if(i>=300)assert.ok(Math.abs(t.speed-80)<.1);
  }
});

function checkSpacing(cars,lanes,period,min) {
  for(let lane=0;lane<lanes;lane++) {
    const positions=cars.filter(c=>c.lane===lane).map(c=>c.z).sort((a,b)=>a-b);
    for(let i=0;i<positions.length;i++) {
      const gap=(positions[i+1]??positions[0]+period)-positions[i];
      assert.ok(gap>=min-1e-6);
    }
  }
}

test('兩至四車道長停、再起步與連續轉向時不穿車，遠近回收點也保留間隔',()=>{
  for(const r of [roads[5],roads[1],roads[2]]) {
    const t=new Drive(plan(r,r.first,r.last),1);
    for(let i=0;i<6000;i++) {
      const before=t.s;
      const brake=i>=90&&i<1030 || i>1600&&i%535<71;
      const steer=i>1200&&i%29<17;
      t.step(i%3?.08:.037,{gas:!brake,brake,l:steer&&i%203<93,r:steer&&i%203>=93});
      if(i===1000)assert.equal(t.speed,0);
      if(i===1140)assert.ok(t.speed>40);
      assert.ok(t.s>=before);
      for(const c of t.cars) {
        if(t.occupied(c.lane))assert.ok(Math.abs(c.z)>=(c.truck?10:7)-1e-6);
      }
      checkSpacing(t.cars,t.lanes,672,9);
      checkSpacing(t.oncoming,t.lanes,448,58);
    }
  }
});
