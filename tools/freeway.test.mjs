import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Drive, places, point, plan, limitAt, boreAt, transfer, inspect, km} from '../assets/js/freeway/drive.js';
import {bindControls} from '../assets/js/freeway/controls.js';
import {LANE, laneX, guidanceDistance, decodeJourney, journeyLink} from '../assets/js/freeway/drive.js';
import {BY_SLUG} from '../assets/js/violations-data.js';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const load=k=>JSON.parse(read('assets/data/freeway/'+k+'.json'));
const roads=load('roads'), lines=Object.values(roads);
test('行程連結在各國道與反方向還原相同起訖點、畫面和比例',()=>{
  for(const r of lines)for(const course of twoWays(r)){
    const href=journeyLink('https://example.org/site/freeway/1/',course,1,'cabin','rain');
    const url=new URL(href);
    assert.equal(url.pathname,'/site/freeway/'+r.id+'/');
    assert.equal(url.hash,'#fw-form');
    assert.deepEqual(decodeJourney(url.search),{section:[course.start,course.end],scale:1,period:'rain',view:'cabin'});
  }
  for(const query of ['', '?from=&to=3', '?to=10&scale=100', '?from=1&to=-5&view=constructor&period=foo']){
    assert.deepEqual(decodeJourney(query),{section:null,scale:10,view:'chase',period:'day'});
  }
});

test('座艙與路線指示共用顯示精度，接近交流道不顯示零米',()=>{
  assert.equal(guidanceDistance(852.01),'860 m');
  assert.equal(guidanceDistance(990),'990 m');
  assert.equal(guidanceDistance(999),'1.0 km');
  assert.equal(guidanceDistance(1.23),'10 m');
});

const twoWays=r=>[plan(r,r.first,r.last),plan(r,r.last,r.first)];

test('十條國道與國一高架的樁位、練習地標、隧道均在該線里程範圍內',()=>{
  assert.deepEqual(Object.keys(roads).sort(),['1','10','1h','2','2a','3','3a','4','5','6','8']);
  for(const r of lines) {
    const track=load(r.id),stops=places(r);
    for(const series of [track.map(p=>p[0]),stops.map(p=>p.m)]) {
      assert.equal(series[0],r.first);
      assert.equal(series.at(-1),r.last);
      assert.ok(series.every((v,i)=>!i || v>series[i-1]));
    }
    for(const [i,p] of track.entries()) {
      assert.ok(p[1]>0 && p[1]<220000 && p[2]>0 && p[2]<350000);
      if(!i)continue;
      const q=track[i-1], delta=p[0]-q[0];
      if(r.id!=='1h')assert.ok(delta<=100);
      const metres=Math.hypot((p[1]-q[1])*1.015,(p[2]-q[2])*1.11);
      assert.ok(metres>delta*.6 && metres<delta*1.4,r.id+' '+km(p[0]));
      const mid=point(track,(q[0]+p[0])/2);
      assert.equal(mid[0],(p[1]+q[1])/2);
      assert.equal(mid[1],(p[2]+q[2])/2);
    }
    for(const [dir,a,b] of r.tunnels)assert.ok(r.dirs.includes(dir)&&a>=r.first&&a<b&&b<=r.last);
    assert.throws(()=>plan(r,r.first,r.first));
    assert.throws(()=>plan(r,r.first,r.last+1));
  }
});

test('系統交流道轉接依來源與目的方向，所有路線都能接到主路網',()=>{
  const seen=new Set(['1']);
  for(const id of seen)for(const path of twoWays(roads[id])) {
    for(const j of path.joins)for(const d of j.dirs) {
      const out=transfer(roads,j,d);
      assert.equal(out.dir,d);
      assert.equal(out.nodes[0].number,j.to);
      assert.ok(out.length>0);
      seen.add(j.road);
    }
  }
  assert.equal(seen.size,lines.length);
  const trip=new Drive(plan(roads[3],14000,20000));
  const j=trip.join;
  assert.equal(j.label,'南港系統');
  assert.throws(()=>transfer(roads,j,'北'));
  trip.cruise=true;
  for(let n=0;n<500;n++)trip.step(.08,{},j.s);
  assert.equal(trip.position,16000);
  assert.equal(transfer(roads,j,'南').start,0);
  assert.equal(twoWays(roads[10])[0].joins[0].dirs,'南');
  assert.equal(twoWays(roads['1h'])[1].joins.find(j=>j.road==='2').dirs,'西');
});

test('固定測速依方向與里程觸發一次，匝道及速限分歧的六筆不計罰',()=>{
  const ids=new Set();
  for(const r of lines)for(const route of twoWays(r)) {
    const t=new Drive(route);
    const all=inspect(t,0,route.length,127,127);
    assert.deepEqual(inspect(t,0,route.length,127,127),[]);
    for(const ev of all) {
      assert.ok(!ids.has(ev.id));
      ids.add(ev.id);
      assert.equal(limitAt(r,route.dir,ev.m),ev.limit);
      assert.ok(BY_SLUG[ev.slug].fine[0]>0);
      assert.equal(route.at(ev.s),ev.m);
    }
  }
  assert.equal(ids.size,170);
  const notes=lines.flatMap(r=>r.notes.map(n=>n[0])).sort((a,b)=>a-b);
  assert.deepEqual(notes,[6,45,121,154,170,177]);
  for(const id of notes)assert.ok(!ids.has(id));
});

test('雪隧兩端分向里程、坪林速限和其他國道的單方向速限例外',()=>{
  const r=roads[5];
  assert.deepEqual(boreAt(r,'南',17000),['南',15203,28128,'雪山']);
  assert.deepEqual(boreAt(r,'北',17000),['北',15179,28134,'雪山']);
  assert.equal(boreAt(r,'南',15190),undefined);
  assert.equal(boreAt(r,'北',15190)[3],'雪山');
  assert.equal(limitAt(r,'南',14999),80);
  assert.equal(limitAt(r,'南',15000),90);
  assert.equal(limitAt(roads[1],'南',499),60);
  assert.equal(limitAt(roads[1],'北',499),100);
  assert.equal(limitAt(roads[1],'北',371619),100);
  assert.equal(limitAt(roads[1],'北',371620),80);
  assert.equal(limitAt(roads['3a'],'西',4000),70);
  assert.equal(limitAt(roads['3a'],'東',4000),80);
  for(const path of [plan(r,14000,30000),plan(r,30000,14000)]) {
    assert.equal(path.cameras.length,8);
    assert.ok(path.cameras.every(c=>path.tunnel(c.s)[3]==='雪山'));
  }
});

test('以通過瞬間的儀表車速判定，停車、掉幀、起點 0K 和重複檢查',()=>{
  const route=plan(roads[5],14000,30000);
  for(const [v,slug] of [[90,null],[91,'highway-speed'],[130,'highway-speed'],[131,'severe-speeding']]) {
    const t=new Drive(route);
    assert.deepEqual(inspect(t,2800,2800,0,0),[]);
    const [event]=inspect(t,2800,3000,v+5,v-5);
    assert.equal(event.actual,v);
    assert.equal(event.slug,slug);
    assert.equal(inspect(t,3000,6000,100,100).length,2);
  }
  const start=new Drive(twoWays(roads[8])[0]);
  assert.deepEqual(start.step(.08,{}),[]);
  assert.equal(start.step(.08,{gas:true})[0].m,0);
  assert.deepEqual(start.step(.08,{gas:true}),[]);
});

test('原里程與十倍縮程巡航跑完全路網雙向，不漏拍、不誤開單',()=>{
  for(const scale of [1,10]) {
    let count=0;
    for(const r of lines)for(const route of twoWays(r)) {
      const t=new Drive(route,scale);
      t.cruise=true;
      for(let i=0;i<400000 && t.remaining;i++) {
        for(const e of t.step(.08,{})) {
          assert.equal(e.slug,null,r.id+' '+km(e.m));
          count++;
        }
      }
      assert.equal(t.position,route.end);
      assert.equal(t.safe,route.length);
      assert.equal(t.index,route.cameras.length);
    }
    assert.equal(count,170);
  }
});

test('手動油門解除巡航，前車與相鄰車道有防撞保護',()=>{
  const t=new Drive(twoWays(roads[1])[0]);
  t.speed=168;t.cruise=true;
  t.cars=[{lane:1,z:8,pace:.85},{lane:0,z:5,pace:.99}];
  assert.equal(t.neighbour(-1),t.cars[1]);
  t.step(.08,{gas:true});
  assert.equal(t.cruise,false);
  assert.equal(t.guard,1);
  assert.ok(t.cars[0].z>=7);
  assert.equal(t.lane,1);
});

test('縮程手動駕駛保留測速結果，隧道跟車保護仍能作用',()=>{
  const t=new Drive(plan(roads[5],14000,30000)),events=[];
  for(let i=0;i<5000 && t.remaining;i++)events.push(...t.step(.04,{gas:true}));
  assert.equal(t.position,30000);
  assert.equal(events.length,8);
  assert.equal(events[0].slug,'severe-speeding');
  assert.equal(events.at(-1).slug,null);
});

test('總覽與十一個路線頁都有獨立標題、canonical、結構化資料、內鏈與網站地圖',()=>{
  const map=read('sitemap.xml'),hub=read('freeway/index.html'),titles=new Set();
  assert.ok(read('index.html').includes('href="freeway/"'));
  for(const id of ['',...Object.keys(roads)]) {
    const path='freeway/'+(id?id+'/':'');
    const url='https://fines.sectools.tw/'+path, html=read(path+'index.html');
    titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
    assert.ok(html.includes('<link rel="canonical" href="'+url+'">'));
    assert.ok(html.includes('content="index,follow'));
    assert.equal(map.split('<loc>'+url+'</loc>').length,2);
    const docs=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    assert.equal(docs.find(x=>x['@type']==='VideoGame').url,url);
    assert.ok(docs.some(x=>x['@type']==='BreadcrumbList'));
    if(!id) {
      assert.equal(docs.find(x=>x['@type']==='ItemList').itemListElement.length,11);
      continue;
    }
    assert.ok(hub.includes('href="../'+path+'"'));
    assert.equal((html.match(/K <b>\d+ km\/h<\/b>/g)||[]).length,roads[id].cameras.length);
    assert.ok(html.includes('data.gov.tw/dataset/13940'));
    assert.ok(html.includes('data.gov.tw/dataset/95016'));
  }
  assert.equal(titles.size,12);
});

function inputRig(rail){
  const buttons={};
  let hit;
  const doc={elementFromPoint:()=>hit};
  for(const id of ['l','r','brake','gas']){
    const captured=new Set();
    buttons[id]={ownerDocument:doc,closest:()=>buttons[id],
      classList:{toggle(name,v){if(name==='held')buttons[id].held=v;}},
      setPointerCapture:pointer=>captured.add(pointer),
      hasPointerCapture:pointer=>captured.has(pointer)};
  }
  const controls=bindControls(buttons,()=>true,rail);
  function touch(id,action,pointer,over=id,x=0,y=0){
    hit=buttons[over];
    buttons[id]['on'+action]({pointerId:pointer,clientX:x,clientY:y,button:0,isPrimary:pointer===1,preventDefault(){}});
  }
  const press=(code,other={})=>controls.down({code,preventDefault(){},...other});
  const lift=code=>controls.up({code});
  return {buttons,controls,keys:controls.keys,sample:controls.sample,touch,press,lift};
}

test('手指滑離踏板即鬆開，跨區不轉向，滑回可直接煞車，短按不漏掉',()=>{
  const {sample,touch,buttons}=inputRig();
  const empty={l:0,r:0,brake:false,gas:false};
  touch('gas','pointerdown',1);touch('gas','pointermove',1,'l');
  assert.deepEqual(sample(.016),empty);
  assert.ok(!buttons.gas.held);
  touch('gas','pointermove',1,'brake');
  assert.deepEqual(sample(.016),{...empty,brake:true});
  touch('gas','pointermove',1,null);
  assert.deepEqual(sample(.016),empty);
  touch('gas','pointerup',1);
  touch('brake','pointerdown',2);touch('brake','pointerup',2);
  assert.ok(sample(.016).brake);
  assert.deepEqual(sample(.016),empty);
  touch('r','pointerdown',3);touch('r','pointermove',3,'gas');
  assert.deepEqual(sample(.016),empty);
});

function sliderRig(){
  const rail={dataset:{method:'slide'},getBoundingClientRect:()=>({left:10,width:160,top:40,bottom:100}),
    style:{setProperty(name,value){rail.thumb=value;},removeProperty(){delete rail.thumb;}}};
  const rig=inputRig(rail);
  const slide=(x,y=80)=>rig.touch('l','pointermove',2,'l',x,y);
  rig.touch('gas','pointerdown',1);
  rig.touch('l','pointerdown',2,'l',90,80);
  return {...rig,rail,slide};
}

test('轉向滑桿有中央死區、雙向漸進控制與邊界，轉向時仍可換踏板',()=>{
  const {sample,slide,rail,touch,controls}=sliderRig();
  const step=()=>sample(1/60);
  slide(84);
  assert.deepEqual(step(),{l:0,r:0,gas:true,brake:false});
  slide(65);
  const gentle=step().l;
  slide(49);
  const medium=step().l;
  assert.ok(0<gentle&&gentle<medium&&medium<1);
  slide(18);assert.equal(step().l,1);
  touch('r','pointerdown',3,'r',165,80);
  assert.equal(step().l,1);
  slide(162);touch('gas','pointermove',1,'brake');
  assert.deepEqual(step(),{l:0,r:1,gas:false,brake:true});
  slide(150,15);assert.equal(step().r,0);
  slide(156);assert.equal(step().r,1);
  controls.release();slide(22);
  assert.deepEqual(step(),{l:0,r:0,gas:false,brake:false});
  assert.equal(rail.thumb,undefined);
});

test('滑桿短點依力道保留，取消觸碰不殘留，車身放手後維持原位',()=>{
  const {sample,slide,touch}=sliderRig();
  slide(60);touch('l','pointerup',2);
  const tap=sample(.05);
  assert.ok(tap.l>0&&tap.l<.5);
  assert.equal(sample(.016).l,0);
  touch('l','pointerdown',2,'l',10,80);touch('l','pointercancel',2);
  assert.equal(sample(.016).l,0);
  const t=straight();
  touch('l','pointerdown',2,'l',60,80);
  for(let i=0;i<25;i++)t.step(1/60,sample(1/60));
  touch('l','pointerup',2);
  for(let i=0;i<50;i++)t.step(1/60,sample(1/60));
  const x=t.x;
  assert.ok(x<-.1&&x>-LANE/2);
  for(let i=0;i<20;i++)t.step(1/60,sample(1/60));
  assert.equal(t.x,x);
});

test('踩油門時第二指可持續轉向，滑向另一側立即反向，取消或放手不重複觸發',()=>{
  const {sample,buttons,keys,touch}=inputRig();
  touch('gas','pointerdown',1);touch('l','pointerdown',2);
  assert.ok(keys.gas&&keys.l&&buttons.l.held);
  for(let i=0;i<30;i++)assert.deepEqual(sample(.016),{gas:true,brake:false,l:1,r:0});
  touch('l','pointermove',2,'r');touch('l','pointermove',2,'r');
  assert.ok(keys.gas&&keys.r&&!keys.l&&!buttons.l.held&&buttons.r.held);
  assert.deepEqual(sample(.06),{gas:true,brake:false,l:0,r:1});
  touch('l','pointerup',2);touch('l','lostpointercapture',2);
  buttons.l.onclick({detail:1});
  assert.deepEqual(sample(.016),{gas:true,brake:false,l:0,r:0});
  for(const event of ['pointercancel','lostpointercapture']){
    touch('r','pointerdown',3);touch('r',event,3);
    assert.equal(sample(.016).r,0);
  }
  assert.ok(keys.gas && !keys.r);
  touch('gas','pointerup',1);
  assert.ok(!keys.gas);
});

test('A、D、方向鍵、觸控相互獨立，左右同按抵消，暫停後不殘留輸入',()=>{
  const {controls,keys,touch,press,lift,sample}=inputRig();
  press('KeyW');press('ArrowLeft');press('ArrowLeft',{repeat:true});press('KeyA');
  lift('ArrowLeft');assert.ok(keys.l);
  press('KeyD');
  const both=sample(.01);
  assert.equal(both.r-both.l,0);
  lift('KeyA');assert.equal(sample(.01).r,1);
  lift('KeyD');assert.equal(sample(.01).l,0);
  press('ArrowRight');touch('gas','pointerdown',1);lift('KeyW');
  assert.ok(keys.r&&keys.gas);
  controls.release();assert.ok(!Object.values(keys).some(Boolean));
  touch('gas','pointermove',1,'brake');
  press('ArrowRight',{repeat:true});
  assert.deepEqual(sample(.016),{gas:false,brake:false,l:0,r:0});
});

test('兩幀之間的鍵盤、第二指、輔助點擊保留短轉向，不因幀率放大',()=>{
  for(const dt of [1/120,1/60,1/30,.08]){
    const {press,lift,touch,buttons,sample}=inputRig();
    function duration(){
      let total=0;
      for(let i=0;i<15;i++)total+=sample(dt).l*dt;
      assert.ok(total>0&&total<=.06);
      return total;
    }
    press('KeyA');lift('KeyA');
    const seconds=duration();
    touch('l','pointerdown',2);touch('l','pointerup',2);
    touch('l','lostpointercapture',2);buttons.l.onclick({detail:1});
    assert.equal(duration(),seconds);
    buttons.l.onclick({detail:0});
    assert.equal(duration(),seconds);
  }
});

test('保留瀏覽器組合鍵與輔助鍵盤操作，空白鍵可在方向按鈕上轉向',()=>{
  const {press,buttons,lift,sample,keys}=inputRig();
  assert.equal(press('KeyW',{metaKey:true}),false);
  assert.equal(press('KeyA',{ctrlKey:true}),false);
  assert.equal(press('ArrowLeft',{altKey:true}),false);
  assert.ok(!Object.values(keys).some(Boolean));
  press('Space',{target:buttons.l});
  assert.deepEqual(sample(.08),{gas:false,brake:false,l:1,r:0});
  lift('Space');press('Space');
  assert.deepEqual(sample(.08),{gas:false,brake:true,l:0,r:0});
});

function straight(road=1,scale=10){
  const r=roads[road],t=new Drive(plan(r,r.first,r.last),scale);
  t.cars=[];t.speed=96;t.cruise=true;
  return t;
}

test('圓山左右輕點、短按、長按位移不同，放開後保留任意橫向位置',()=>{
  for(const dir of [-1,1])for(const scale of [1,10]){
    const offsets=[];
    for(const frames of [3,12,30,53]){
      const t=new Drive(plan(roads[1],23000,41000),scale);
      t.cars=[];t.speed=96;t.cruise=true;
      const pad=dir<0?'l':'r';
      for(let i=0;i<frames;i++)t.step(1/60,{[pad]:true});
      assert.equal(Math.sign(t.yaw),dir);
      for(let i=0;i<60;i++)t.step(1/60,{});
      const x=t.x;
      assert.equal(t.yaw,0);
      for(let i=0;i<120;i++)t.step(1/60,{});
      assert.equal(t.x,x);
      assert.ok(t.cruise);
      assert.ok(Math.abs(x-laneX(t.lane,3))>.08);
      offsets.push(x*dir);
    }
    assert.ok(offsets[0]>.08&&offsets[0]<.3);
    assert.ok(offsets[1]>offsets[0]&&offsets[1]<LANE/2);
    assert.ok(offsets[2]>LANE/2&&offsets[2]<LANE);
    assert.ok(offsets[3]>LANE);
  }
});

test('連續按住可以跨過多條車道，護欄擋住後可立即往回轉',()=>{
  const t=straight(2),start=t.x;
  for(let i=0;i<50;i++)t.step(.05,{l:true});
  assert.ok(start-t.x>LANE*2);
  assert.ok(t.x>-LANE*2&&t.x<-LANE*1.5);
  assert.equal(t.lane,0);
  assert.match(t.caution,/左側護欄/);
  const edge=t.x;
  for(let i=0;i<4;i++)t.step(.05,{r:true});
  assert.ok(t.x>edge&&t.yaw>0);
  for(let i=0;i<70;i++)t.step(.05,{r:true});
  assert.equal(t.lane,3);
  assert.ok(t.x<LANE*2+1);
  assert.match(t.caution,/右側護欄/);
});

test('不同更新率及里程比例下持續轉向軌跡一致，停車只能轉動方向盤',()=>{
  const traces=[];
  for(const hz of [30,60,120])for(const scale of [1,10]){
    const t=new Drive(plan(roads[1],23000,41000),scale);
    for(let i=0;i<hz;i++)t.step(1/hz,{l:true});
    assert.equal(t.x,0);assert.ok(t.wheel<-.99);assert.equal(t.yaw,0);
    t.releaseSteering();
    t.cars=[];t.speed=96;t.cruise=true;
    for(let i=0;i<hz*.6;i++)t.step(1/hz,{r:true});
    for(let i=0;i<hz;i++)t.step(1/hz,{});
    traces.push(t.x);
    assert.ok(t.s/scale<96/3.6*1.6);
  }
  assert.ok(Math.max(...traces)-Math.min(...traces)<.005);
});

test('雙指按住油門和轉向、反打、暫停及放開均直接作用於車身',()=>{
  const t=straight(),{controls,touch,sample}=inputRig();
  const frame=()=>t.step(1/60,sample(1/60));
  touch('gas','pointerdown',1);
  touch('l','pointerdown',2);
  for(let i=0;i<16;i++)frame();
  assert.ok(t.x<-.5&&t.speed>96&&!t.cruise);
  touch('l','pointermove',2,'r');
  for(let i=0;i<29;i++)frame();
  assert.ok(t.x>0&&t.wheel>.9);
  const x=t.x;
  controls.release();t.releaseSteering();
  for(let i=0;i<40;i++)frame();
  assert.equal(t.x,x);
  touch('l','pointerdown',2);touch('l','pointerup',2);
  for(let i=0;i<40;i++)frame();
  assert.ok(x-t.x>.07&&x-t.x<.3);
});

test('雪隧雙白線提醒不鎖方向，進隧道前路肩平順收窄',()=>{
  const t=new Drive(plan(roads[5],14000,30000));
  t.cars=[];t.speed=80;t.cruise=true;
  const w=t.lanes*LANE/2;
  for(let i=0;i<90;i++)t.step(1/60,{r:true});
  assert.ok(t.x>w);
  for(let i=0;i<360;i++){
    const x=t.x;
    t.step(1/60,{});
    assert.ok(Math.abs(t.x-x)<.1);
  }
  assert.ok(t.tunnel&&t.x<w);
  for(let i=0;i<57;i++)t.step(1/60,{l:true});
  assert.ok(t.x<0&&t.lane===0);
  assert.match(t.caution,/隧道雙白線/);
  const x=t.x;
  for(let i=0;i<130;i++)t.step(1/60,{});
  assert.ok(t.x<=x&&Math.abs(t.x-laneX(0,2))>.1);
  assert.equal(t.caution,'');
});

test('各路線使用高公局主線代表車道數，所有車流均在車道內',()=>{
  for(const r of lines) {
    const t=new Drive(plan(r,r.first,r.last));
    assert.ok(r.section.sampleCount>0 && [2,3,4].includes(r.section.lanes));
    assert.ok(t.cars.every(c=>c.lane>=0&&c.lane<t.lanes));
  }
  assert.equal(roads[2].section.lanes,4);
  assert.equal(roads[5].section.lanes,2);
  assert.ok(read('freeway/index.html').includes('data.gov.tw/dataset/37661'));
});
