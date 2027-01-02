import { bindControls } from './controls.js';
import { Drive, LANE, distance, km, nameOf, places, plan, point, transfer } from './drive.js';
import { BY_SLUG } from '../violations-data.js';
import { captureTicket, captureFrame, fileTicket } from '../game/casebook.js';
import { addRecord } from '../game/conditions.js';
import { Sound } from '../game/audio.js';

const $=id=>document.getElementById('fw-'+id);
const text=(el,val)=>{const node=$(el);if(node.textContent!==String(val))node.textContent=val;};
const num=v=>v.toLocaleString('zh-TW');
const files=JSON.parse($('files').textContent),cache=new Map();
async function load(id) {
  if(!cache.has(id))cache.set(id,fetch(files[id]).then(r=>{
    if(!r.ok)throw Error('讀取失敗');
    return r.json();
  }).catch(e=>{cache.delete(id);throw e;}));
  return cache.get(id);
}
const canvas=document.getElementById('road'), game=$('game');
const sound=new Sound();
let turnUntil=0, timeOfDay='day';
let roads,line,preview,view,trip,records,sceneLine,bonnet=false,active=false,paused=false,done=false;
let pending=null,visited,total,good,amount,last,notice=0,radarTime=0,frameId=0,travelTime=0,muted=false;
const saveKey='fines.save.v1';
function saveData() {
  try {const data=JSON.parse(localStorage.getItem(saveKey));if(data?.collected)return data;}catch{}
  return {collected:{},total:0,tickets:0,best:0};
}
function readPlan(){
  const start=Number($('from').value),end=Number($('to').value);
  preview=null;
  $('span').replaceChildren();
  $('detail').replaceChildren();
  $('inset').hidden=true;
  $('start').disabled=true;
  if(start===end){text('summary','請選不同地標');text('msg','起點與終點不可相同');return;}
  const r=roads[$('select').value];
  const course=preview=plan(r,start,end);
  text('summary',course.dir+'向　'+distance(course.length)+'　·　測速 '+course.cameras.length+' 筆');
  text('start','開始駕駛　→');
  $('start').disabled=false;
  const svg=(tag,attrs,target='span')=>{
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    $(target).append(n);
  };
  const coords=([x,y])=>[(x-20000)*.000914,y*.001];
  const first=point(line,start),endPt=point(line,end);
  const span=[first,...line.filter(([m])=>course.along(m)>0&&course.along(m)<course.length)
    .sort(([a],[b])=>course.sign*(a-b)).map(p=>p.slice(1)),endPt];
  svg('polyline',{points:span.map(p=>coords(p).join(',')).join(' '),fill:'none',stroke:'#ffe132','stroke-width':3});
  for(const [i,p] of [endPt,first].entries()){
    const [cx,cy]=coords(p);
    svg('circle',{cx,cy,r:i?3.4:4.4,fill:i?'#fff':'#ff674e',stroke:'#132234','stroke-width':1.6});
  }
  // Fit short branches as well as long north-south trips into a local inset.
  const xs=span.map(p=>p[0]*.914),ys=span.map(p=>p[1]);
  const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,h=Math.max(...ys)-y0;
  const zoom=Math.min(144/(w||1),100/(h||1));
  const detail=([x,y])=>[82+(x*.914-x0-w/2)*zoom,60+(y-y0-h/2)*zoom];
  const path=span.map(p=>detail(p).join(',')).join(' ');
  svg('polyline',{points:path,fill:'none',stroke:'#ffdd35','stroke-width':3.5,'stroke-linejoin':'round'},'detail');
  for(const [i,p] of [first,endPt].entries()){
    const [cx,cy]=detail(p);
    svg('circle',{cx,cy,r:6,fill:i?'#ff674e':'white',stroke:'#112f32','stroke-width':2},'detail');
  }
  const label=node=>node.label.split('・')[0].replace(/(系統)?交流道$|交控中心專用道$/,'');
  text('zoomtitle',nameOf(r)+'　'+course.dir+'向');
  text('ends',label(course.nodes[0])+' → '+label(course.nodes.at(-1)));
  $('inset').hidden=false;
  const mins=Math.max(1,Math.round(course.length/Number($('scale').value)/1400));
  text('msg','約 '+mins+' 分鐘（均速 84 km/h） · 可巡航跟車');
}
async function choose(section){
  const id=$('select').value;
  const activeTab=document.querySelector('.fw-tabs [aria-current]');
  if(activeTab) {
    const bar=activeTab.parentNode;
    bar.scrollLeft=activeTab.getBoundingClientRect().left-bar.getBoundingClientRect().left-(bar.clientWidth-activeTab.clientWidth)/2;
  }
  $('start').disabled=$('from').disabled=$('to').disabled=$('switch').disabled=true;
  text('start','載入路線中…');
  preview=null;
  try{
    const [data,points]=await Promise.all([load('roads'),load(id)]);
    if(id!==$('select').value)return;
    roads=data;line=points;
    const r=roads[id],list=places(r);
    document.querySelectorAll('.fw-line').forEach(n=>n.classList.toggle('chosen',n.dataset.id===id));
    const current=document.querySelector('.fw-line.chosen');
    if(current)$('span').before(current);
    for(const field of ['from','to']){
      $(field).replaceChildren(...list.map(p=>new Option(p.label+'　'+p.number+'K',p.m)));
    }
    // Start on an open three-lane stretch where both directions are available.
    const sample=section || (!activeTab && {1:[23000,41000],5:[14000,30000]}[id]);
    $('from').value=sample?sample[0]:r.first;
    $('to').value=sample?sample[1]:r.last;
    $('from').disabled=$('to').disabled=$('switch').disabled=false;
    readPlan();
  }catch(e){ console.error(e);text('start','重試載入');$('start').disabled=false;text('msg','路線暫時無法讀取，請重新載入。'); }
}
$('select').onchange=()=>{
  if(document.querySelector('.fw-tabs [aria-current]')) {
    location.assign(new URL('../'+$('select').value+'/',location.href));return;
  }
  choose();
};
for(const el of document.querySelectorAll('[data-journey]'))el.onclick=()=>{
  const [id,a,b]=el.dataset.journey.split(',');
  $('select').value=id;choose([a,b]);
};
$('from').onchange=$('to').onchange=$('scale').onchange=()=>{if(line&&!$('from').disabled)readPlan();};
$('switch').onclick=()=>{const v=$('from').value;$('from').value=$('to').value;$('to').value=v;readPlan();};
choose();

function radar(){
  const c=$('radar').getContext('2d'),route=trip.route,m=trip.position;
  const [x,y]=point(sceneLine,m),a=point(sceneLine,m-75*route.sign),b=point(sceneLine,m+75*route.sign);
  c.fillStyle='#11242b'; c.fillRect(0,0,288,288);
  c.strokeStyle='#25404a';c.lineWidth=1;c.beginPath();
  for(let i=0;i<288;i+=36){c.moveTo(0,i);c.lineTo(288,i);c.moveTo(i,0);c.lineTo(i,288);}c.stroke();
  c.save();c.translate(144,200);
  c.rotate(-Math.atan2((b[0]-a[0])*.914,a[1]-b[1]));
  const xy=p=>[(p[0]-x)*.0914,(p[1]-y)*.1];
  for(const dir of [-1,1]){
    c.beginPath();c.moveTo(0,0);
    for(let i=1;i<=36;i++){
      const u=m+dir*route.sign*i*100;
      c.lineTo(...xy(point(sceneLine,u)));
    }
    c.lineJoin='round';c.strokeStyle=dir===1?'#ffdf37':'#85979a';c.lineWidth=13;c.stroke();
  }
  for(const n of route.nodes)if(Math.abs(n.s-trip.s)<3100){
    const [u,v]=xy(point(sceneLine,n.m));
    c.fillStyle='white'; c.beginPath();c.arc(u,v,8,0,7);c.fill();
  }
  c.restore();
  c.beginPath();c.moveTo(144,174);c.lineTo(162,218);c.lineTo(144,211);c.lineTo(126,218);c.closePath();
  c.lineWidth=6;c.strokeStyle='#10253a';c.stroke();c.fillStyle='#59daff';c.fill();
}
function tell(message,life=2.8){
  text('alert',message);notice=trip.elapsed+life;
}
function ticket(ev) {
  const v=BY_SLUG[ev.slug],now=new Date(),route=trip.route;
  const place=nameOf(route.r)+' '+route.dir+'向 '+km(ev.m);
  const tk={v,place,charge:v.fine[0],time:now.toTimeString().slice(0,5),tags:['國道固定測速']};
  captureTicket(tk,{kmh:ev.actual,role:'car',belt:true,phone:false,lights:true},{excess:ev.actual-ev.limit});
  const save=saveData();
  save.collected[v.slug]=(save.collected[v.slug]||0)+1;
  save.total+=tk.charge;save.tickets++;
  addRecord(save,timeOfDay==='night'?'night':'day','got',v.slug);
  fileTicket(save,tk);
  let recorded=true;
  try{localStorage.setItem(saveKey,JSON.stringify(save));}catch{recorded=false;}
  amount+=tk.charge;
  records.push({...ev,place,charge:tk.charge,recorded});
  tell('測速 '+ev.actual+' ／ 限速 '+ev.limit+'　模擬罰單 NT$ '+num(tk.charge),4);
  if(!muted)sound.shutter();
}
function hud(){
  const route=trip.route, v=Math.round(trip.speed), next=trip.next, change=trip.nextLimit, inside=trip.tunnel;
  const bridge=route.r.id==='3' && trip.position>=386038 && trip.position<=386554;
  text('road',nameOf(route.r)+' '+route.dir+'向');
  text('km',km(Math.round(trip.position/10)*10)+(inside?'　'+inside[3]+'隧道':bridge?'　高屏溪斜張橋':''));
  $('progress').value=trip.s/route.length;
  if($('speed').textContent!==String(v))$('dial').style.setProperty('--rev',Math.min(1,v/168)*260+'deg');
  text('speed',v);text('limit',trip.limit);
  $('l').classList.toggle('blind',!!trip.neighbour(-1));
  $('r').classList.toggle('blind',!!trip.neighbour(1));
  const lanes=$('lanes');
  if(lanes.childElementCount!==trip.lanes)lanes.replaceChildren(...Array.from({length:trip.lanes},()=>document.createElement('i')));
  const offset=(trip.x/(trip.lanes*LANE)+.5)*100;
  if(lanes.dataset.position!==offset.toFixed(1)){
    lanes.dataset.position=offset.toFixed(1);
    lanes.style.setProperty('--car',offset.toFixed(1)+'%');
  }
  if(trip.elapsed>=turnUntil)text('turn','');
  $('speed').classList.toggle('excess',v>trip.limit);
  const lower=change && change.limit<trip.limit && change.s-trip.s<130*trip.scale+240;
  text('next',lower?'前方限速 '+change.limit:next?.label.split('・')[0]||'行程終點');
  text('distance',lower?distance(change.s-trip.s):next?distance(next.s-trip.s)+'　'+next.number+'K':'已抵達');
  text('score','測速 '+visited+' · 罰單 '+records.length);
  text('left','剩 '+distance(trip.remaining));
  text('cruise',trip.cruise?(trip.follow?'跟車':'巡航中'):'巡航');
  $('cruise').setAttribute('aria-pressed',String(trip.cruise));
  if(trip.elapsed>=notice)text('alert',trip.guard?'保持車距 · 輔助減速':trip.speed===0?'按住油門，或點巡航出發':'');
  const j=trip.join;
  const show=!!j && j.s-trip.s<=Math.max(1200,trip.scale*380);
  if(show) text('join',(pending?'已選轉接 · ':'轉接 ↗ ')+j.label+'　'+distance(j.s-trip.s));
  $('join').hidden=!show;
  if(trip.elapsed>=radarTime){radar();radarTime=trip.elapsed+.14;}
}
function release(){controls.release();turnUntil=0;text('turn','');}
function enableSound(){
  try{sound.init();}catch{muted=true;}
}
function freeze(){
  game.querySelector('.fw-hud').inert=true;
  paused=true;release();cancelAnimationFrame(frameId);
  sound.ctx?.suspend();
}
function resume(){
  if(!active||done)return;
  $('sheet').hidden=true;paused=false;
  game.querySelector('.fw-hud').inert=false;
  if(!muted)sound.ctx?.resume();
  cancelAnimationFrame(frameId);last=performance.now();frameId=requestAnimationFrame(frame);
}
function menu(title,body,actions){
  freeze();
  const panel=$('sheet').firstElementChild;
  panel.innerHTML='<h2 id="fw-caption">'+title+'</h2>'+body;
  for(const [label,fn] of actions) {
    const button=document.createElement('button');button.textContent=label;button.onclick=fn;panel.append(button);
  }
  $('sheet').hidden=false;
  panel.scrollTop=0;
  panel.querySelector('button').focus({preventScroll:true});
}
function summary(){
  const n=total+trip.s, ratio=n?Math.round((good+trip.safe)*100/n):0;
  const sec=Math.floor(travelTime+trip.elapsed);
  return '<p>'+nameOf(trip.route.r)+' '+trip.route.dir+'向　'+km(trip.position)+' · '+trip.scale+' 倍里程</p>'+
    '<p>累計 '+distance(n)+'　'+Math.floor(sec/60)+' 分 '+sec%60+' 秒<br>遵守速限里程 '+ratio+'%　經過測速 '+visited+' 筆</p>'+
    '<strong>模擬罰單 '+records.length+' 張　NT$ '+num(amount)+'</strong>'+
    (records.length?'<details><summary>查看測速紀錄</summary>'+records.map(r=>'<p>'+r.place+'<br>'+r.actual+' km/h ／ 限速 '+r.limit+'　NT$ '+num(r.charge)+(r.recorded?'':'（未存檔）')+'</p>').join('')+'</details>':'')+
    '<p>罰單留在遊戲裡，現實上路請守法。</p>';
}
function pause(){
  if(!active||paused)return;
  const options=[['繼續駕駛',resume]];
  if(trip.join)options.push(['預選轉接 · '+trip.join.label,chooseJoin]);
  const periods=['day','dusk','night'],labels=['日間','黃昏','夜間'];
  const next=(periods.indexOf(timeOfDay)+1)%3;
  options.push(['切換至'+labels[next],()=>{
    timeOfDay=periods[next];$('form').elements.period.value=timeOfDay;resume();
  }]);
  options.push([muted?'開啟音效':'關閉音效',()=>{muted=!muted;if(!muted)enableSound();resume();}],['結束並回到選線',exit]);
  menu('行程暫停',summary(),options);
}
function chooseJoin(){
  const j=trip.join;
  if(!j)return;
  const choices=[...j.dirs].map(d=>{
    const to=transfer(roads,j,d);
    return [nameOf(to.r)+' '+d+'向 · 往'+to.nodes.at(-1).label.split('・')[0],()=>{pending={j,to};resume();}];
  });
  choices.push(['維持原路線',()=>{pending=null;resume();}]);
  menu(j.label,'<p>還有 '+distance(j.s-trip.s)+'。到達地標時切換至所選國道，略過匝道行駛。</p>',choices);
}
function finish() {
  done=true;
  const choices=[];
  const j=trip.route.joins.find(o=>o.s===trip.s);
  if(j) for(const d of j.dirs){
    const to=transfer(roads,j,d);
    choices.push(['接續 '+nameOf(to.r)+' '+d+'向',()=>connect(to)]);
  }
  choices.push(['回到選線',exit],['反向再開一趟',()=>begin(plan(trip.route.r,trip.route.end,trip.route.start),sceneLine,trip.scale)]);
  menu('抵達'+trip.route.nodes.at(-1).label.split('・')[0],summary(),choices);
}
async function connect(to) {
  freeze();
  $('sheet').hidden=false;$('sheet').firstElementChild.textContent='轉接至'+nameOf(to.r)+'…';
  try {
    const data=await load(to.r.id);
    if(!active)return;
    total+=trip.s;good+=trip.safe;travelTime+=trip.elapsed;
    const prev=trip;
    trip=new Drive(to,prev.scale);sceneLine=data;
    trip.speed=Math.min(prev.speed,trip.limit-4);trip.cruise=prev.cruise;
    pending=null;done=false;radarTime=0;
    tell('已轉入'+nameOf(to.r)+' '+to.dir+'向'); resume();
  }catch(e){
    console.error(e);menu('連線中斷','<p>路線尚未下載完成。</p>',[['重試',()=>connect(to)],['回到選線',exit]]);
  }
}
function frame(now) {
  if(!active||paused)return;
  const dt=(now-last)/1000; last=now;
  const events=trip.step(dt,keys,pending?.j.s);
  for(const ev of events) {
    visited++;
    if(ev.slug)ticket(ev);
    else tell('通過 '+km(ev.m)+'　車速 '+ev.actual+' ／ 限速 '+ev.limit,1.9);
  }
  if(!muted)sound.engine(trip.speed/3.6,keys.gas);
  hud();view.draw(trip,sceneLine,dt,bonnet,timeOfDay,keys.brake);
  if(events.length)captureFrame(canvas);
  if(pending && trip.s>=pending.j.s)return connect(pending.to);
  if(!trip.remaining)return finish();
  frameId=requestAnimationFrame(frame);
}
function begin(course,points,scale){
  trip=new Drive(course,scale);sceneLine=points;
  records=[];total=visited=good=amount=notice=radarTime=travelTime=0;
  active=true;done=false;pending=null;
  timeOfDay=$('form').elements.period.value;
  game.hidden=false;
  document.body.classList.add('driving');
  for(const el of document.querySelectorAll('body > main,body > header,body > footer'))el.inert=true;
  resume();
  $('pause').focus({preventScroll:true});
}
function exit(){
  freeze();active=false;game.hidden=true;
  document.body.classList.remove('driving');
  for(const el of document.querySelectorAll('body > main,body > header,body > footer,.fw-hud'))el.inert=false;
  $('start').focus({preventScroll:true});
}
$('form').onsubmit=async e=>{
  e.preventDefault();
  if(!preview)return choose();
  $('start').disabled=true;text('start','準備車輛中…');
  try {
    if(!muted)enableSound();
    if(!view)view=(await import('./scene.js')).createView(canvas,saveData());
    begin(preview,line,Number($('scale').value));
  } catch(error) {
    if(active)exit();
    console.error(error);text('msg','無法載入 3D 畫面，請確認網路與 WebGL 支援再試。');
  }finally{$('start').disabled=false;text('start','開始駕駛　→');}
};
function move(dx){
  const reason=trip.change(dx);
  text('turn',reason || ((dx<0?'← 左換道':'右換道 →')+'　'+(trip.lane+1)+' / '+trip.lanes));
  turnUntil=trip.elapsed+(reason?1.65:1.25);
}
const controls=bindControls({gas:$('gas'),brake:$('brake'),l:$('l'),r:$('r')},()=>active&&!paused,move);
const {keys}=controls;
$('view').onclick=()=>{bonnet=!bonnet;};
$('cruise').onclick=()=>{trip.cruise=!trip.cruise;tell(trip.cruise?'巡航跟車 · 踩踏板即可解除':'已解除巡航',1.5);};
$('pause').onclick=pause;
$('join').onclick=chooseJoin;
window.addEventListener('keydown',e=>{
  if(!active)return;
  if(e.code==='Escape'){if(!paused)pause();else if(!done&&$('sheet').querySelector('button'))resume();return;}
  if(paused)return;
  if(controls.down(e)||e.repeat)return;
  const id={KeyC:'cruise',KeyV:'view',KeyP:'pause'}[e.code];
  if(id){e.preventDefault();$(id).click();}
});
window.addEventListener('keyup',controls.up);
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
canvas.addEventListener('webglcontextlost',()=>{if(active)menu('畫面已中斷','<p>請重新載入頁面。</p>',[['重新載入',()=>location.reload()]]);});
