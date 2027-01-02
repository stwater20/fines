// Taiwan calendar day and Monday-based weekly reward cycle.
export const dayNumber=(ms=Date.now())=>Math.floor((ms+28800000)/86400000);
export const dateString=day=>new Date(day*86400000).toISOString().slice(0,10);
export const week=day=>Math.floor((day+3)/7);
const courses=[
  ['1',23000,41000,'圓山 → 林口'],
  ['5',14000,30000,'坪林 → 頭城'],
  ['3',383000,391000,'燕巢 → 九如'],
  ['2',0,8000,'機場端 → 機場系統'],
  ['4',0,14000,'清水 → 后豐'],
  ['6',0,17000,'霧峰 → 國姓'],
  ['8',0,9000,'台南端 → 新市'],
  ['10',0,19000,'左營 → 燕巢'],
  ['1h',13000,52000,'汐止 → 機場系統'],
  ['3a',0,5447,'台北端 → 深坑'],
  ['2a',0,2274,'圳頭 → 大園']
];
export function daily(day=dayNumber()){
  const [id,from,to,label]=courses[day%courses.length];
  const period=['day','night','dusk','rain'][day%4];
  const weather=['日間','夜間','黃昏','雨夜'][day%4];
  const date=dateString(day);
  const name={'2a':'國道二甲','3a':'國道三甲','1h':'國道1號高架'}[id]||'國道'+id+'號';
  const href='/freeway/'+id+'/?'+new URLSearchParams({from,to,scale:10,view:'chase',period,daily:date})+'#fw-form';
  return {id,from,to,label,period,date,weather,name,href};
}

export const paints=[
  ['北海岸藍',0x2367dd],['玉山晨霧',0x7299a4],['日月潭綠',0x04ae96],['台南夕照',0xef6236],
  ['花東稻穗',0xe9af36],['合歡山紫',0x825bee],['鹿港胭脂',0xcc335d],['蘭嶼晴空',0x00c5f2]
];
export const weekly=day=>paints[week(day)%paints.length];
export function matches(route,course,scale,period){
  return course && route.id===course.r.id && route.from===course.start && route.to===course.end &&
    scale===10 && period===route.period;
}
export const passed=(safe,metres,count)=>metres>0&&count===0&&safe>=.9*metres;
export const blank=()=>({stamps:{},days:{},years:{},solved:{},sample:{},last:null,city:0,taipei:0});
export const key='fines.passport.v1';
export function read(storage){
  try{
    const data=JSON.parse(storage.getItem(key));
    if(data&&['stamps','days','years','solved','sample'].every(k=>data[k]&&typeof data[k]==='object'&&!Array.isArray(data[k])))
      return {...blank(),...data};
  }catch{}
  return blank();
}
export function points(data){
  const metres=Object.values(data.years).reduce((acc,y)=>acc+(y.safe||0),0);
  return Math.floor(metres/100)+20*Object.keys(data.stamps).length+50*Object.keys(data.days).length+5*Object.keys(data.solved).length;
}
export function personality(sample){
  const {safe,metres}=sample, pct=Math.floor(safe/180*100+1e-7);
  if(pct<80)return ['節奏探索家','提早鬆油門，試著把速度穩在速限內。'];
  if(pct<95)return ['街道觀察家','遇到速限變換前就開始減速，留點調整空間。'];
  if(sample.freeway>=90)return ['國道領航員','擅長長途穩速，下一站試試山區隧道。'];
  if(sample.ride>=90)return ['夜路巡航家','喜歡在夜色裡穩定前進，也記得留好車距。'];
  if(metres<1500)return ['慢遊收藏家','偏愛從容的步調，適合穿梭巷口與商圈。'];
  return ['穩速旅行家','擅長控制車速，可以試試不同天候的每日路段。'];
}
export function record(data,day,kind,seconds,metres,safe){
  const year=dateString(day).slice(0,4);
  const y=data.years[year]??={};
  y.seconds=(y.seconds||0)+seconds;
  y.metres=(y.metres||0)+metres;
  if(safe)y.safe=(y.safe||0)+metres;
  if(kind==='city'||kind==='taipei'){
    data[kind]=(data[kind]||0)+metres;
    if(data[kind]>=100)data.stamps[kind]??=day;
  }
  const s=data.sample, take=Math.min(seconds,180-(s.seconds||0));
  s.seconds=(s.seconds||0)+take;
  s.metres=(s.metres||0)+metres*take/seconds;
  s.safe=(s.safe||0)+(safe?take:0);
  s[kind]=(s[kind]||0)+take;
  if(s.seconds>=180){
    data.last=s;
    data.sample={};
    if(seconds>take) {
      const extra=seconds-take;
      data.sample={seconds:extra,metres:metres*extra/seconds,safe:safe?extra:0,[kind]:extra};
    }
    return true;
  }
  return false;
}
// Batch seconds and distance into small deltas. Re-read before each flush so
// separate pages don't overwrite exams, stamps or other finished sessions.
export function tracker(storage,now=Date.now,onResult=()=>{}){
  let data=read(storage),available=true;
  let delta=[],pending=0;
  const day=()=>dayNumber(now());
  function flush(mutate){
    if(!delta.length&&!mutate)return;
    if(available)data=read(storage);
    let completed=false;
    for(const [d,k,s,m,safe] of delta)if(record(data,d,k,s,m,safe))completed=true;
    delta=[];pending=0;
    if(mutate)mutate(data,day());
    try{storage.setItem(key,JSON.stringify(data));}catch{available=false;}
    if(completed)onResult(personality(data.last)[0]);
  }
  function drive(kind,dt,metres,safe){
    if(!(dt>0&&metres>0)||dt>.35||!Number.isFinite(metres))return;
    const prev=delta.at(-1), d=day();
    if(prev&&prev[0]===d&&prev[1]===kind&&prev[4]===safe){
      prev[2]+=dt;prev[3]+=metres;
    }else delta.push([d,kind,dt,metres,safe]);
    pending+=dt;
    if(pending>=10||(data.sample.seconds||0)+pending>=180)flush();
  }
  return {
    drive,flush:()=>flush(),get seconds(){return (data.sample.seconds||0)+pending;},get data(){return data;},get available(){return available;},
    stamp:id=>flush((b,d)=>{b.stamps[id]??=d;}),
    ticket:amount=>flush((b,d)=>{
      const y=b.years[dateString(d).slice(0,4)]??={};
      y.count=(y.count||0)+1;y.amount=(y.amount||0)+(Number(amount)||0);
    }),
    solve:id=>flush((b,d)=>{b.solved[id]??=d;}),
    clear(){storage.removeItem(key);data=blank();delta=[];pending=0;},
    finish(id,qualified,score){
      flush((b,d)=>{
        b.stamps['road-'+id]??=d;
        if(qualified===dateString(d))b.days[d]=Math.max(b.days[d]||0,score);
      });
    },
    colors(){
      return [...new Set(Object.keys(data.days).map(d=>weekly(Number(d))[1]))];
    }
  };
}
function refresh(){
  const route=daily();
  const show=(sel,str)=>document.querySelectorAll(sel).forEach(el=>el.textContent=str);
  show('[data-course]',route.name+'　'+route.label);
  show('[data-forecast]',route.weather+' · 縮程 ×10 · 零罰單且遵守速限里程達 90%');
  document.querySelectorAll('[data-daily]').forEach(el=>el.href=route.href);
}
function mount(){
  let storage;
  try{storage=localStorage;}catch{}
  const book=tracker(storage,Date.now,name=>document.dispatchEvent(new CustomEvent('fines:style',{detail:name})));
  window.journey=Object.assign(book,{daily,matches,passed,dayNumber,week,weekly,points,personality,dateString,paints});
  document.addEventListener('fines:practice',e=>{
    if(e.detail?.passed&&/^[a-z0-9-]{1,50}$/.test(e.detail.id))book.solve(e.detail.id);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)book.flush();});
  addEventListener('pagehide',book.flush);
  refresh();
  const progress=document.querySelector('[data-progress]');
  if(progress&&points(book.data))progress.textContent='Lv. '+(1+Math.floor(points(book.data)/100))+' · 已集 '+Object.keys(book.data.stamps).length+' 枚章';
  if(document.querySelector('[data-daily]')){
    let current=dayNumber();
    const check=()=>{if(current!==dayNumber()){current=dayNumber();refresh();document.dispatchEvent(new Event('fines:day'));}};
    setInterval(check,15000);
    addEventListener('pageshow',check);
    document.addEventListener('visibilitychange',check);
  }
}
if(typeof document!=='undefined')mount();
