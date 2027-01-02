// No request contains a URL, an identifier, or any content from a player's save.
export function visitor(ms, previous) {
  const day=Math.floor((ms+8*3600000)/86400000);
  const first=Number.isInteger(previous?.first)&&previous.first<=day?previous.first:day;
  const flags={};
  if (previous?.last!==day) {
    flags.unique=1;
    if (day===first) flags.first=1;
    if ([1,7].includes(day-first)) flags['d'+(day-first)]=1;
  }
  return {next:{first,last:day},flags};
}
export function group(path,query){
  const section=path.split('/')[1];
  if(!section)return 'home';
  if(section==='play'&&new URLSearchParams(query).get('mode')==='online')return 'online';
  return /^(play|taipei|ride|freeway|violations|learn|ranking|stats|guides|practice|calculator|cameras|passport)$/.test(section)?section:'other';
}
function mount(){
  const flag='fines.stats.off', dates='fines.visit.v1';
  const blocked=navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true;
  const enabled=()=>{try{return !blocked&&localStorage.getItem(flag)!=='1';}catch{return false;}};
  const toggle=document.querySelector('[data-stats-option]');
  if(toggle){
    const paint=()=>{
      toggle.textContent=blocked?'瀏覽器已停用統計':enabled()?'停止提供彙總統計':'允許提供彙總統計';
      toggle.disabled=blocked;
    };
    toggle.hidden=false;
    toggle.onclick=()=>{
      try{
        if(enabled()){localStorage.setItem(flag,'1');localStorage.removeItem(dates);}
        else localStorage.removeItem(flag);
        paint();
        toggle.nextElementSibling.textContent=enabled()?'已啟用，下個頁面開始統計。':'已停用並清除這台裝置的造訪日期。';
      }catch{toggle.nextElementSibling.textContent='瀏覽器已限制儲存，統計停用中。';}
    };
    paint();
  }
  if(location.hostname!=='fines.sectools.tw'||!enabled())return;
  const page=group(location.pathname,location.search);
  const device=matchMedia('(pointer:coarse)').matches?'mobile':'desktop';
  const endpoint='https://fines-metrics.54sakuramiku.workers.dev/count';
  let pending={views:1}, seconds=0, started=false, ready=false, attempted=false, entry=false, before=0;
  try{
    const visit=visitor(Date.now(),JSON.parse(localStorage.getItem(dates)||'null'));
    localStorage.setItem(dates,JSON.stringify(visit.next));
    Object.assign(pending,visit.flags);
  }catch{}
  if(/^https:\/\/(?:www\.)?google\.(?:com|com\.tw|tw)\//i.test(document.referrer))pending.google=1;
  function flush(){
    if(seconds>=1){pending.active=Math.min(300,Math.floor(seconds));seconds-=pending.active;}
    if(!Object.keys(pending).length)return;
    if(enabled()){
      const data=JSON.stringify({page,device,...pending});
      fetch(endpoint,{method:'POST',body:data,credentials:'omit',keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
    }
    pending={};
  }
  function attempt(){
    if(attempted)return;
    attempted=true;pending.attempt=1;before=performance.now();
  }
  window.finesStats={
    attempt,
    fail(){ if(!ready){attempt();pending.failed=1;flush();} },
    ready(){
      if(ready)return;
      attempt();ready=true;pending.ready=1;
      pending.load=Math.max(0,Math.min(120000,Math.round(performance.now()-before)));
      flush();
    },
    play(dt){
      if(document.hidden||!(dt>0))return;
      if(!started){started=true;pending.start=1;}
      seconds+=Math.min(.25,dt);
      pending.frames=(pending.frames||0)+1;
      if(dt>.04)pending.slow=(pending.slow||0)+1;
      // Persist the first moving second even on short visits or OS tab kills.
      if(pending.start&&seconds>=1)flush();
    },
    finish(){pending.complete=Math.min(100,(pending.complete||0)+1);},
    shared(){pending.share=Math.min(100,(pending.share||0)+1);}
  };
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href]');
    if(!link||entry||link.origin!==location.origin)return;
    const dest=group(link.pathname,link.search);
    if(['play','online','ride','freeway','taipei'].includes(dest)&&dest!==page){
      entry=true;pending.entry=1;flush();
    }
  },true);
  document.addEventListener('fines:practice',()=>window.finesStats.finish());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
  addEventListener('pagehide',flush);
  setTimeout(()=>{if(pending.views)flush();},3500);
  setInterval(flush,90000);
}
if(typeof document!=='undefined')mount();
