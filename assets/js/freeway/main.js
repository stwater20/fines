import { bindControls } from './controls.js';
import { Drive, LANE, conditions, decodeJourney, distance, guidanceDistance, journeyLink, km, nameOf, places, plan, point, transfer, views } from './drive.js';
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
const config=$('config'), rail=$('steering'), method=$('method'), hand=$('hand');
const preferences='fines.freeway.controls.v1';
function configure(){
  rail.dataset.method=method.value;
  game.dataset.hand=hand.value;
  text('help',method.value==='slide'?'從中間往左右滑，越遠轉得越多，放開就回正。':'輕點微調，按住持續轉向。油門和煞車可滑動切換。');
}
try{
  const choice=JSON.parse(localStorage.getItem(preferences));
  if(choice?.method==='slide')method.value='slide';
  if(choice?.hand==='right')hand.value='right';
}catch{}
configure();
config.onchange=()=>{
  configure();
  try{localStorage.setItem(preferences,JSON.stringify({method:method.value,hand:hand.value}));}catch{}
};
function restoreConfig(){
  if(config.parentNode!==$('options'))$('options').append(config);
}
let drawn=false, turnUntil=0, timeOfDay='day';
let roads,line,preview,view,trip,records,sceneLine,camera=0,active=false,paused=false,done=false;
let pending=null,visited,total,good,amount,last,notice=0,radarTime=0,frameId=0,travelTime=0,muted=false;
const saveKey='fines.save.v1';
function saveData() {
  try {const data=JSON.parse(localStorage.getItem(saveKey));if(data?.collected)return data;}catch{}
  return {collected:{},total:0,tickets:0,best:0};
}
const challengeDate=new URLSearchParams(location.search).get('daily');
let dailyRun=null;
function challenge(course,scale,period){
  const book=window.journey;
  if(!book||!challengeDate)return null;
  const today=book.daily();
  return today.date===challengeDate && book.matches(today,course,scale,period)?today:null;
}
function labelChallenge(){
  if(!challengeDate||!window.journey)return;
  const box=$('daily');
  box.hidden=false;
  const target=challenge(preview,Number($('scale').value),$('form').elements.period.value);
  box.textContent=target?'每日挑戰 · '+target.weather+'　零罰單且遵守速限里程達 90%。中途不轉接、不換天候。':
    (challengeDate===window.journey.daily().date?'行程已更改':'挑戰已過期')+'，本趟為一般練習。';
  if(!target){
    const link=document.createElement('a');
    const daily=window.journey.daily();
    link.href=daily.href;
    link.onclick=e=>{
      if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey||daily.id!==$('select').value||daily.date!==challengeDate)return;
      e.preventDefault();
      $('form').elements.period.value=daily.period;
      $('scale').value='10';
      $('from').value=daily.from;
      $('to').value=daily.to;
      readPlan();
      $('start').focus({preventScroll:true});
      $('start').scrollIntoView({block:'nearest'});
    };
    link.textContent='回今日挑戰';
    box.append(link);
  }
}
$('form').addEventListener('change',labelChallenge);
if(challengeDate){
  let shown=window.journey?.daily().date;
  setInterval(()=>{
    const date=window.journey?.daily().date;
    if(shown!==date){shown=date;labelChallenge();}
  },15000);
}
function readPlan(){
  const start=Number($('from').value),end=Number($('to').value);
  preview=null;
  text('pair','');
  $('span').replaceChildren();
  $('detail').replaceChildren();
  $('inset').hidden=true;
  $('start').disabled=$('copy').disabled=true;
  if(start===end){text('summary','請選不同地標');text('msg','起點與終點不可相同');return;}
  const r=roads[$('select').value];
  const course=preview=plan(r,start,end);
  const ends=[course.nodes[0],course.nodes.at(-1)];
  text('pair',ends.map(n=>n.label.split('・')[0]+' '+n.number+'K').join(' → '));
  text('summary',course.dir+'向　'+distance(course.length)+'　·　測速 '+course.cameras.length+' 筆');
  labelChallenge();
  text('start','開始駕駛　→');
  $('start').disabled=$('copy').disabled=false;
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
  $('copy').disabled=$('start').disabled=$('from').disabled=$('to').disabled=$('switch').disabled=true;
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
    const valid=section&&section[0]!==section[1]&&section.every(v=>list.some(p=>p.m===Number(v)));
    const sample=valid?section:(!activeTab&&{1:[23000,41000],5:[14000,30000]}[id]);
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
const shared=decodeJourney(location.search);
$('form').elements.camera.value=shared.view;
$('form').elements.period.value=shared.period;
$('scale').value=shared.scale;
choose(shared.section);

$('copy').onclick=async()=>{
  if(!preview)return;
  const form=$('form').elements;
  const target=challenge(preview,Number($('scale').value),form.period.value);
  const link=target?new URL(target.href,location.origin).href:journeyLink(document.querySelector('.fw-tabs a').href,preview,$('scale').value,form.camera.value,form.period.value);
  try{
    await navigator.clipboard.writeText(link);
    window.finesStats?.shared();
    text('msg',target?'已複製今日挑戰連結。':'已複製行程連結，包含路段、比例、天候和視角。');
  }catch{
    const field=document.createElement('input');
    field.value=link;field.readOnly=true;field.setAttribute('aria-label','行程連結');
    $('msg').replaceChildren('請複製行程連結　',field);field.select();
  }
  $('msg').scrollIntoView({block:'nearest'});
};

// Heading-up route preview. Use the survey polyline for bends and the
// facility chainage for nodes, independently of the chosen time scale.
function radar(){
  const c=$('radar').getContext('2d'),route=trip.route,m=trip.position;
  const [x,y]=point(sceneLine,m),a=point(sceneLine,m-75*route.sign),b=point(sceneLine,m+75*route.sign);
  const bearing=Math.atan2((b[0]-a[0])*.914,a[1]-b[1]);
  const circle=(u,v,r,fill)=>{
    c.beginPath();c.arc(u,v,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
  };
  c.clearRect(0,0,288,288);
  c.save();c.translate(144,144);
  circle(0,0,143,'#071521e8');c.strokeStyle='#c5e7f488';c.lineWidth=4;c.stroke();
  circle(0,0,123,'#152c37');c.clip();
  c.save();c.translate(0,46);c.rotate(-bearing);
  const xy=p=>[(p[0]-x)*.0914,(p[1]-y)*.1];
  c.strokeStyle='#b1d4da18';c.lineWidth=1.25;c.beginPath();
  for(let i=-240;i<=240;i+=40){
    const u=i-x*.0914%40,v=i-y*.1%40;
    c.moveTo(u,-240);c.lineTo(u,240);c.moveTo(-240,v);c.lineTo(240,v);
  }
  c.stroke();
  const nodes=route.nodes.filter(n=>Math.abs(n.s-trip.s)<2700);
  for(const dir of [-1,1]){
    c.beginPath();c.moveTo(0,0);
    for(let i=1;i<=30;i++){
      const u=m+dir*route.sign*i*100;
      c.lineTo(...xy(point(sceneLine,u)));
    }
    c.lineJoin='round';
    for(const [w,col] of [[32,'#0a1820'],[25,'#547080'],[17,'#0f2131'],[10,dir===1?'#ffda37':'#8eabb9']]){
      c.strokeStyle=col;c.lineWidth=w;c.stroke();
    }
  }
  for(const n of nodes){
    const [u,v]=xy(point(sceneLine,n.m));
    circle(u,v,12,'#0f2131');
    circle(u,v,8,n.s===route.length?'#ff795c':'#e1f7f5');
  }
  c.restore();
  // Current course and a short field of view at the front of the car.
  c.translate(0,46);c.rotate(trip.yaw);c.translate(0,-46);
  const light=c.createLinearGradient(0,43,0,-55);
  light.addColorStop(0,'#69eaff88');light.addColorStop(1,'#69eaff00');
  c.fillStyle=light;c.beginPath();c.moveTo(0,46);c.lineTo(-69,-54);c.lineTo(69,-54);c.fill();
  c.beginPath();c.moveTo(0,16);c.lineTo(19,62);c.lineTo(0,55);c.lineTo(-19,62);c.closePath();
  c.lineWidth=6;c.strokeStyle='#091828';c.stroke();c.fillStyle='#68e3ff';c.fill();
  c.restore();
  c.save();c.translate(144,144);c.rotate(-bearing);
  for(let i=0;i<48;i++){
    if(i){c.fillStyle=i%6?'#92a9b766':'#eef6ff';c.fillRect(-1,-137,i%6?2:3,i%6?4:9);}
    c.rotate(Math.PI/24);
  }
  c.translate(0,-127);c.rotate(bearing);
  circle(0,0,14,'#cd422d');
  c.fillStyle='#fff';c.font='bold 19px Arial';c.textAlign='center';c.fillText('N',0,7);
  c.restore();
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
  addRecord(save,timeOfDay==='rain'?'rain':timeOfDay==='night'?'night':'day','got',v.slug);
  fileTicket(save,tk);
  let recorded=true;
  try{localStorage.setItem(saveKey,JSON.stringify(save));}catch{recorded=false;}
  amount+=tk.charge;
  window.journey?.ticket(tk.charge);
  records.push({...ev,place,charge:tk.charge,recorded});
  tell('測速 '+ev.actual+' ／ 限速 '+ev.limit+'　模擬罰單 NT$ '+num(tk.charge),4);
  if(!muted)sound.shutter();
}
function hud(){
  const route=trip.route, v=Math.round(trip.speed), next=trip.next, change=trip.nextLimit, inside=trip.tunnel;
  const bridge=route.r.id==='3' && trip.position>=386038 && trip.position<=386554;
  text('road',nameOf(route.r)+' '+route.dir+'向');
  text('km',km(Math.round(trip.position/10)*10)+(inside?'　'+inside[3]+'隧道':bridge?'　高屏溪斜張橋':''));
  if($('progress').value!==trip.s/route.length)$('progress').value=trip.s/route.length;
  if($('speed').textContent!==String(v))$('dial').style.setProperty('--rev',Math.min(1,v/168)*260+'deg');
  text('speed',v);text('limit',trip.limit);
  const left=trip.neighbour(-1),right=trip.neighbour(1);
  $('l').classList.toggle('blind',!!left);
  $('r').classList.toggle('blind',!!right);
  const lanes=$('lanes');
  if(lanes.childElementCount!==trip.lanes)lanes.replaceChildren(...Array.from({length:trip.lanes},()=>document.createElement('i')));
  for(let i=0;i<trip.lanes;i++){
    const car=i===trip.lane-1?left:i===trip.lane+1?right:null;
    lanes.children[i].classList.toggle('near',!!car);
    lanes.children[i].classList.toggle('closing',!!car&&car.z<0);
  }
  const offset=Math.min(94,Math.max(6,(trip.x/(trip.lanes*LANE)+.5)*100));
  if(lanes.dataset.position!==offset.toFixed(1)){
    lanes.dataset.position=offset.toFixed(1);
    lanes.style.setProperty('--car',offset.toFixed(1)+'%');
  }
  const tilt=Math.round((trip.yaw+trip.wheel*.11)*180/Math.PI);
  if(lanes.dataset.tilt!==String(tilt)){
    lanes.dataset.tilt=String(tilt);
    lanes.style.setProperty('--steer',tilt+'deg');
  }
  if(trip.elapsed>=turnUntil)text('turn','');
  $('speed').classList.toggle('excess',v>trip.limit);
  const lower=change && change.limit<trip.limit && change.s-trip.s<130*trip.scale+240;
  text('next',lower?'前方限速 '+change.limit:next?.label.split('・')[0]||'行程終點');
  text('distance',lower?distance(change.s-trip.s):next?guidanceDistance(next.s-trip.s)+'　'+next.number+'K':'已抵達');
  text('score','測速 '+visited+' · 罰單 '+records.length);
  text('left','剩 '+guidanceDistance(trip.remaining));
  text('cruise',trip.cruise?(trip.follow?'跟車':'巡航中'):'巡航');
  if($('cruise').getAttribute('aria-pressed')!==String(trip.cruise))$('cruise').setAttribute('aria-pressed',String(trip.cruise));
  if(trip.elapsed>=notice){
    const startHint=method.value==='slide'?'按住油門或點巡航，滑動轉向':'按住油門或點巡航，按左右鍵轉向';
    text('alert',trip.caution||(trip.guard?'保持車距 · 輔助減速':trip.speed===0?startHint:''));
  }
  const j=trip.join;
  const show=!dailyRun && !!j && j.s-trip.s<=Math.max(1200,trip.scale*380);
  if(show) text('join',(pending?'已選轉接 · ':'轉接 ↗ ')+j.label+'　'+distance(j.s-trip.s));
  if($('join').hidden===show)$('join').hidden=!show;
  if(trip.elapsed>=radarTime){radar();radarTime=trip.elapsed+.14;}
}
function release(){controls.release();trip?.releaseSteering();turnUntil=0;text('turn','');}
function enableSound(){
  try{sound.init();}catch{muted=true;}
}
function freeze(){
  game.querySelector('.fw-hud').inert=true;
  paused=true;release();cancelAnimationFrame(frameId);
  sound.ctx?.suspend();
}
let fps=0,samples=0,elapsed=0;
function resume(){
  samples=elapsed=0;
  if(!active||done)return;
  restoreConfig();
  $('sheet').hidden=true;paused=false;
  game.querySelector('.fw-hud').inert=false;
  if(!muted)sound.ctx?.resume();
  cancelAnimationFrame(frameId);last=performance.now();frameId=requestAnimationFrame(frame);
}
function menu(title,body,actions){
  freeze();
  restoreConfig();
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
  const n=total+trip.s, ratio=n?Math.floor((good+trip.safe)*100/n):0;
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
  if(!dailyRun&&trip.join)options.push(['預選轉接 · '+trip.join.label,chooseJoin]);
  const labels=['日間','黃昏','夜間','雨夜'];
  const next=(conditions.indexOf(timeOfDay)+1)%conditions.length;
  if(!dailyRun)options.push(['切換至'+labels[next],()=>{
    timeOfDay=conditions[next];$('form').elements.period.value=timeOfDay;resume();
  }]);
  options.push([view.manual?'恢復自動畫質':'切換至流暢模式',()=>{view.toggleQuality();resume();}]);
  options.push([muted?'開啟音效':'關閉音效',()=>{muted=!muted;if(!muted)enableSound();resume();}],['結束並回到選線',exit]);
  const status=(view.low?'流暢':'標準')+'畫質　'+canvas.width+' × '+canvas.height+(fps?'　'+fps+' FPS':'');
  menu(dailyRun?'每日挑戰暫停':'行程暫停',summary()+'<small>'+status+'</small>',options);
  $('sheet').querySelector('button').after(config);
}
function chooseJoin(){
  const j=trip.join;
  if(!j||dailyRun)return;
  const choices=[...j.dirs].map(d=>{
    const to=transfer(roads,j,d);
    return [nameOf(to.r)+' '+d+'向 · 往'+to.nodes.at(-1).label.split('・')[0],()=>{pending={j,to};resume();}];
  });
  choices.push(['維持原路線',()=>{pending=null;resume();}]);
  menu(j.label,'<p>還有 '+distance(j.s-trip.s)+'。到達地標時切換至所選國道，略過匝道行駛。</p>',choices);
}
function finish() {
  done=true;
  window.finesStats?.finish();
  const book=window.journey;
  const today=dailyRun && dailyRun.date===book.daily().date;
  const win=today&&book.passed(trip.safe,trip.s,records.length);
  const score=Math.floor(trip.safe*100/trip.s);
  book?.finish(trip.route.r.id,win?dailyRun.date:null,score);
  let verdict=dailyRun ? (!today?'已跨日，本次為練習。':win?'通關成功！本週車漆已解鎖，前往晴空市車庫換裝。':'再試一次！需零罰單且遵守速限里程達 90%。'):'';
  if(book)verdict+=book.available?'　已收集 '+nameOf(trip.route.r)+' 印章。':'　本機儲存受限，離開後無法保留進度。';
  const choices=[];
  if(today&&!win)choices.push(['再挑戰一次',()=>begin(trip.route,sceneLine,trip.scale)]);
  choices.push(['查看環島護照',()=>location.assign('/passport/')]);
  const j=trip.route.joins.find(o=>o.s===trip.s);
  if(j) for(const d of j.dirs){
    const to=transfer(roads,j,d);
    choices.push(['接續 '+nameOf(to.r)+' '+d+'向',()=>connect(to)]);
  }
  choices.push(['回到選線',exit],['反向再開一趟',()=>begin(plan(trip.route.r,trip.route.end,trip.route.start),sceneLine,trip.scale)]);
  menu('抵達'+trip.route.nodes.at(-1).label.split('・')[0],'<p>'+verdict+'</p>'+summary(),choices);
}
async function connect(to) {
  freeze();
  $('sheet').hidden=false;$('sheet').firstElementChild.textContent='轉接至'+nameOf(to.r)+'…';
  try {
    const data=await load(to.r.id);
    if(!active)return;
    total+=trip.s;good+=trip.safe;travelTime+=trip.elapsed;
    const prev=trip;
    dailyRun=null;
    trip=new Drive(to,prev.scale);sceneLine=data;
    trip.speed=Math.min(prev.speed,trip.limit-4);trip.cruise=prev.cruise;
    pending=null;done=false;radarTime=turnUntil=0;
    tell('已轉入'+nameOf(to.r)+' '+to.dir+'向'); resume();
  }catch(e){
    console.error(e);menu('連線中斷','<p>路線尚未下載完成。</p>',[['重試',()=>connect(to)],['回到選線',exit]]);
  }
}
function frame(now) {
  if(!active||paused)return;
  const dt=(now-last)/1000; last=now;
  const keys=controls.sample(dt);
  const cruising=trip.cruise;
  const before=trip.s;
  const events=trip.step(dt,keys,pending?.j.s);
  if(trip.s>before&&!document.hidden){
    window.finesStats?.play(dt);
    window.journey?.drive('freeway',Math.min(dt,.08),(trip.s-before)/trip.scale,trip.speed<=trip.limit);
  }
  if(cruising&&!trip.cruise&&(keys.brake||keys.gas))tell('已解除巡航',1.2);
  for(const ev of events) {
    visited++;
    if(ev.slug)ticket(ev);
    else tell('通過 '+km(ev.m)+'　車速 '+ev.actual+' ／ 限速 '+ev.limit,1.9);
  }
  // Sample wall-clock time separately from the clamped physics step.
  if(dt>0){
    samples++;elapsed+=dt;
    if(elapsed>=2){fps=Math.round(samples/elapsed);elapsed=samples=0;}
  }
  if(!muted){
    sound.inside=camera===1;
    sound.engine(trip.speed/3.6,keys.gas);
    sound.cabin(trip.speed/3.6*(sound.inside?1:.53),timeOfDay==='rain'&&!trip.tunnel?1:0);
  }
  hud();view.draw(trip,sceneLine,dt,camera,timeOfDay,keys.brake);
  if(!drawn){drawn=true;window.finesStats?.ready();}
  if(events.length)captureFrame(canvas);
  if(pending && trip.s>=pending.j.s)return connect(pending.to);
  if(!trip.remaining)return finish();
  frameId=requestAnimationFrame(frame);
}
function begin(course,points,scale){
  trip=new Drive(course,scale);sceneLine=points;
  records=[];total=visited=good=amount=notice=radarTime=travelTime=0;
  active=true;done=false;pending=null;fps=0;
  timeOfDay=$('form').elements.period.value;
  dailyRun=challenge(course,scale,timeOfDay);
  game.dataset.view=$('form').elements.camera.value;
  camera=views.indexOf(game.dataset.view);
  game.hidden=false;
  document.body.classList.add('driving');
  for(const el of document.querySelectorAll('body > main,body > header,body > footer'))el.inert=true;
  resume();
  if(dailyRun)tell('每日挑戰 · 零罰單，遵守速限里程達 90%',3.2);
  $('pause').focus({preventScroll:true});
}
function exit(){
  freeze();restoreConfig();active=false;game.hidden=true;
  document.body.classList.remove('driving');
  for(const el of document.querySelectorAll('body > main,body > header,body > footer,.fw-hud'))el.inert=false;
  $('start').focus({preventScroll:true});
}
$('form').onsubmit=async e=>{
  e.preventDefault();
  if(!preview)return choose();
  window.finesStats?.attempt();
  $('copy').disabled=true;
  $('start').disabled=true;text('start','準備車輛中…');
  try {
    if(!muted)enableSound();
    if(!view)view=(await import('./scene.js')).createView(canvas,saveData());
    begin(preview,line,Number($('scale').value));
  } catch(error) {
    window.finesStats?.fail();
    if(active)exit();
    console.error(error);text('msg','無法載入 3D 畫面，請確認網路與 WebGL 支援再試。');
  }finally{$('copy').disabled=$('start').disabled=false;text('start','開始駕駛　→');}
};
const controls=bindControls({gas:$('gas'),brake:$('brake'),l:$('l'),r:$('r')},()=>active&&!paused,rail);
$('view').onclick=()=>{
  camera=(camera+1)%views.length;
  game.dataset.view=$('form').elements.camera.value=views[camera];
  text('turn',['跟車視角','座艙視角','車頭視角'][camera]);turnUntil=trip.elapsed+1.25;
};
$('cruise').onclick=()=>{
  if(!trip.cruise&&(controls.keys.gas||controls.keys.brake))return tell('請先放開油門與煞車',1.5);
  trip.cruise=!trip.cruise;
  tell(trip.cruise?'巡航跟車 · 踩踏板即可解除':'已解除巡航',1.5);
};
$('pause').onclick=pause;
$('join').onclick=chooseJoin;
window.addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(e.code==='Escape'){if(!paused)pause();else if(!done&&$('sheet').querySelector('button'))resume();return;}
  if(paused)return;
  if(controls.down(e)||e.repeat)return;
  const id={KeyC:'cruise',KeyV:'view',KeyP:'pause'}[e.code];
  if(id){e.preventDefault();$(id).click();}
});
window.addEventListener('keyup',controls.up);
window.addEventListener('blur',pause);
window.addEventListener('pagehide',pause);
matchMedia('(orientation: portrait)').addEventListener('change',()=>{if(active&&!paused)release();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
canvas.addEventListener('webglcontextlost',()=>{if(active)menu('畫面已中斷','<p>請重新載入頁面。</p>',[['重新載入',()=>location.reload()]]);});
