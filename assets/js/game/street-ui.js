import { playerName } from './online-protocol.js';
import { PHRASES, isPlate } from './street-protocol.js';
import { PLACES, lengthTo, bearing } from './street-data.js';
import { journal, judge, evidence } from './casebook.js';
import { bindDrivingPads } from './touch.js';

const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const btn=(op,text,on=false)=>'<button type="button" data-rd="'+op+'"'+(on?' class="rd-hot"':'')+'>'+esc(text)+'</button>';
const grid=items=>'<div class="rd-grid">'+items.join('')+'</div>';
const create=(tag,name,html,parent=document.body)=>{
  const el=document.createElement(tag); el.className=name;el.innerHTML=html;parent.append(el);return el;
};
const short={mart:'進店',station:'進所',market:'夜市',lot:'停車',wash:'洗車',shop:'修車',fuel:'加油',fest:'廟會'};
const plates=['原廠','亮銀','古銅','石墨'];
const row=(b,text)=>'<article><strong>'+esc(b)+'</strong><p>'+esc(text)+'</p></article>';
// The dock and the sheet should offer the same actions for the current vehicle.
function canVisit(s,near,riding) {
  if (!near || !s.atRest || s.guest!=null || s.seat) return false;
  if (near.id==='lot' && riding) return false;
  if (near.id==='fest') return s.foot;
  return !s.foot || !['wash','shop','lot','fuel'].includes(near.id);
}
export function quickAction(s,ctx,peer) {
  if (s.invite) return ['invite','邀請'];
  if (s.seat) return ['leave','下車'];
  if (ctx.officer && !s.foot && s.street && peer && !s.patrol) return ['pull','攔查'];
  if (s.patrol && !s.foot && s.atRest && s.guest==null) return ['exit','下車'];
  const near=s.stop;
  if (canVisit(s,near,ctx.riding)) return ['visit',short[near.id]];
  if (s.park && lengthTo(ctx.player,s.park)<=4.5) return ['exit','上車'];
  if (s.foot && s.street && s.nearestDriver()) return ['ask','搭車'];
  if (!s.foot && s.atRest && s.guest==null) return ['exit','下車'];
  return null;
}
export function makeDesk(s,ctx){
  const {input,ui,player:p,save,car,officer,walking,riding,online,site,commit,state,damage,photo}=ctx;
  const dock=create('nav','rd-dock','<button class="rd-nav" type="button" aria-haspopup="dialog" hidden><i>↑</i><span></span></button>'+
    '<div><button class="rd-main" type="button" aria-haspopup="dialog" title="街頭互動 Z">互動</button><button class="rd-quick" type="button" hidden></button></div>',ui.root);
  const [nav,actions]=dock.children;
  const [hub,quick]=actions.children;
  const report=ui.root.querySelector('.tb[data-tap=KeyR]');
  const footKeys=[];
  for(const [key,label] of [['up','前進'],['down','後退'],['space','快走']]){
    const b=ui.root.querySelector('.tb[data-k='+key+']');
    if(!b)continue;
    const span=b.querySelector('span'), old=span.textContent, aria=b.getAttribute('aria-label');
    footKeys.push(on=>{span.textContent=on?label:old;b.setAttribute('aria-label',on?label:aria);});
  }
  const dialog=create('dialog','rd-sheet','<header><button aria-label="回互動選單">‹</button><h2 id="rd-title"></h2><button aria-label="關閉互動">×</button></header><div class="rd-body"></div><div class="rd-msg" role="status"></div>');
  dialog.setAttribute('aria-labelledby','rd-title');
  const [head,body,message]=dialog.children;
  const [back,title,x]=head.children;
  const indoor=create('div','rd-indoor','<header><b></b><button>離開</button></header><section><div role="status"></div><button></button></section><footer></footer>');
  indoor.hidden=true;
  const [roomTop,roomTools,pad]=indoor.children;
  const [tip,act]=roomTools.children;
  let page,handle,quickOp,refresh=0,paid=false;
  const close=()=>{dialog.close();input.release();};
  x.onclick=close;
  dialog.addEventListener('close',()=>{ input.release();message.textContent='';body.replaceChildren(); });
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
  back.onclick=()=>page==='違規證據'?journal(h):home();
  const tell=text=>{message.textContent=text;};
  function render(name,html,action){
    input.release();page=name;
    title.textContent=name;
    back.hidden=name==='街頭互動'||state.paused||!!s.room;
    body.innerHTML=html;body.scrollTop=0;handle=action;
    message.textContent='';
    if(!dialog.open)dialog.showModal();
    x.focus({preventScroll:true});
  }
  body.addEventListener('click',e=>{
    const b=e.target.closest('button[data-rd]');if(b)handle?.(b.dataset.rd);
  });
  const h={save,btn,body,commit,close,tell,render,esc};
  ui.onEvidence=doc=>evidence(h,doc);
  function settings() {
    const data=save();
    render('車牌與輪圈','<label>虛構車牌<input maxlength="8" id="rd-plate" autocorrect="off" spellcheck="false" placeholder="ABC-1234" value="'+esc(data.plate||'FIN-2026')+'"></label>'+
      '<p>三個英文字母加四位數字。附近的車友看得到，請勿填真實車牌。</p>'+
      (riding?'':'<h3>輪圈</h3>'+grid(plates.map((t,i)=>btn('rim'+i,t,(data.rim||0)===i))))+
      (!officer&&!riding?'<label>晴空小車烤漆<input type="color" id="rd-paint" value="#'+(data.color??0xff4238).toString(16).padStart(6,'0')+'"></label><p>調整烤漆會切回晴空小車，特仕車保留原廠配色。</p>':'')+
      btn('apply','套用外觀',true),op=>{
        if(op.startsWith('rim')){
          body.querySelectorAll('[data-rd^=rim]').forEach(b=>b.classList.toggle('rd-hot',b.dataset.rd===op));
          return;
        }
        const plate=body.querySelector('#rd-plate').value.toUpperCase().replace(/^([A-Z]{3})(\d{4})$/,'$1-$2');
        if(!isPlate(plate))return tell('請使用 ABC-1234 這樣的格式。');
        const paint=body.querySelector('#rd-paint')?.value;
        data.plate=plate;
        if(!riding)data.rim=Number(body.querySelector('[data-rd^=rim].rd-hot')?.dataset.rd.slice(-1)||0);
        if(paint && parseInt(paint.slice(1),16)!==data.color)ctx.repaint(parseInt(paint.slice(1),16));
        s.paint();commit();close();ui.info('已套用車牌 '+plate+' 與外觀設定。');
      });
  }
  function chat(){
    render('快捷對話','<p>傳給方圓 70 公尺內、同地圖的附近車友。</p>'+grid(PHRASES.map((t,i)=>btn('say'+i,t)))+
      btn('mute',save().quiet?'恢復接收對話':'靜音其他車友'),op=>{
        if(op==='mute'){save().quiet=!save().quiet;commit();return chat();}
        if(s.send('say',{n:Number(op.slice(3))}))close();
      });
  }
  function meet(){
    const link=new URL('../play/',location.href);
    link.searchParams.set('mode','online');link.searchParams.set('map',online.map);link.hash='meet='+online.meet;
    render('好友集合','<p>這是公開地圖。持有連結的朋友可在你本次連線期間看到你的遊戲位置與方向。離開地圖後連結失效。</p>'+
      '<input readonly aria-label="集合連結" value="'+esc(link.href)+'">'+grid([btn('copy','複製連結',true),navigator.share?btn('share','分享連結'):'']),async op=>{
        try{
          if(op==='share')await navigator.share({title:'罰單物語 · 來找我',url:link.href});
          else{await navigator.clipboard.writeText(link.href);tell('已複製集合連結。');}
        }catch(e){if(e.name!=='AbortError'){body.querySelector('input').select();tell('請長按選取連結複製。');}}
      });
  }
  function map(){
    const stops=PLACES.map(q=>q.id==='truck'&&ctx.traffic.garbage?{...q,x:ctx.traffic.garbage.x,z:ctx.traffic.garbage.z}:q);
    stops.sort((a,b)=>lengthTo(p,a)-lengthTo(p,b));
    // Offset the two entrances on opposite sides of the same road, keep a 44px target.
    const coords={fuel:[62,66],mart:[35,84],market:[35,65],wash:[64,25],lot:[35,45],shop:[14,25],station:[85,77],fest:[13,77]};
    const markers=stops.filter(q=>coords[q.id]).map(q=>'<button style="left:'+coords[q.id][0]+'%;top:'+coords[q.id][1]+'%;--tone:'+q.hue+'" data-rd="'+q.id+'" aria-label="'+q.name+'">'+q.sign+'</button>').join('');
    render('晴空市地圖','<div class="rd-map">'+markers+'<i style="left:'+Math.max(1,Math.min(99,50+p.x*.23))+'%;top:'+Math.max(1,Math.min(99,50+p.z*.23))+'%"></i></div>'+
      '<p>藍點是你的位置，圖示為入口示意。選個目的地，跟著方位箭頭走，停在入口附近按互動。路口請依號誌行駛。</p>'+
      stops.map(q=>'<button class="rd-place" data-rd="'+q.id+'"><b style="color:'+q.hue+'">'+q.name+'　'+Math.round(lengthTo(q,p))+' m</b><small>'+q.brief+'</small></button>').join(''),
      op=>s.track(stops.find(q=>q.id===op)));
  }
  function home(){
    const near=s.stop;
    const tab=[];
    if(s.invite)tab.push(row(playerName(s.invite.id)+' 申請搭乘','請先停穩，邀請在 15 秒後失效。'),grid([btn('yes','同意搭乘',true),btn('no','婉拒')]));
    if(!walking&&!s.seat)tab.push('<p class="rd-readout">'+(s.park?'步行中 · 距車 '+Math.ceil(lengthTo(p,s.park))+' m':esc(save().plate||'FIN-2026'))+
      (site?'':'　油量 '+Math.ceil(s.fuel)+'%')+(!riding?'　耐久 '+damage.health+'%':'')+'</p>');
    if(s.dest)tab.push(btn('cancel','結束導航 · '+s.dest.name));
    if(canVisit(s,near,riding))tab.push(btn('visit',near.name+' · '+short[near.id],true));
    const actions=[];
    if (s.seat || s.guest!=null)actions.push(btn('leave',s.seat?'離開副駕駛座':'結束共乘',true));
    else if(!walking)actions.push(btn('exit',s.park?(lengthTo(p,s.park)>4.5?'找回我的車':'回到車上'):'停車下車',true));
    if(!site)actions.push(btn('map','晴空市地圖'));
    if(s.street) {
      if(s.foot&&!s.seat)actions.push(btn('ask','申請搭乘'));
      if(officer&&!s.foot)actions.push(btn('pull','鳴笛攔查'));
      actions.push(btn('chat','快捷對話'),btn('meet','好友集合'));
    }
    if(!s.foot)actions.push(btn('gear','車牌與輪圈'),btn('dash',s.dash?'回到車外':'行車紀錄器'));
    if(!s.seat)actions.push(btn('photo','拍照分享'));
    actions.push(btn('week','罰單週報與申訴'),btn('quiz','換你當裁判'));
    tab.push(grid(actions));
    if(s.street)tab.push('<p>行人或下車後可向 7 公尺內的汽車申請搭乘，雙方停穩才能上下車。'+
      (officer?'車內可向紅標玩家鳴笛。下車後靠近停妥的車輛，距離 5 公尺內可開單。':walking?'面向 16 公尺內的紅標車輛，'+(input.touch?'點「檢舉」':'按 R')+'送出模擬檢舉。':'')+'</p>');
    else tab.push('<p>加入多人連線可使用快捷對話、搭便車及好友集合。</p>');
    if(!input.touch)tab.push('<p>Z 互動　X 上下車　Y 對話　J 鳴笛攔查</p>');
    tab.push('<h3>畫質</h3>'+grid([btn('auto','自動',!save().quality||save().quality==='auto'),btn('low','流暢優先',save().quality==='low')]));
    render('街頭互動',tab.join(''),run);
  }
  function run(op){
    switch(op){
      case 'visit':return s.visit(s.stop);
      case 'exit':return s.toggleFoot();
      case 'dash':return s.changeView();
      case 'pull':return s.pull();
      case 'leave':return s.leave();
      case 'ask':return s.ask();
      case 'yes':case 'no':return s.reply(op==='yes');
      case 'chat':return chat();
      case 'meet':return meet();
      case 'gear':if(!s.atRest)return tell('請先停穩再改裝。');return settings();
      case 'map':return map();
      case 'cancel':return s.track(null);
      case 'photo':close();return photo();
      case 'week':return journal(h);
      case 'quiz':return judge(h);
      case 'auto':case 'low':save().quality=op;commit();home();return tell('畫質已更新。');
      default:return home();
    }
  }
  hub.onclick=home;
  // A target may change while a thumb is down. Never fire a replacement action.
  let pressed;
  quick.onpointerdown=()=>{pressed=quickOp+quick.textContent;};
  quick.onclick=e=>{if(quickOp && (!e.detail || pressed===quickOp+quick.textContent))run(quickOp);};
  nav.onclick=home;
  function update(time){
    if(time<refresh)return;refresh=time+140;
    const peer=online?.enforce && (officer || (walking && report)) && !s.seat && ctx.peer();
    report?.classList.toggle('rd-target',!!peer && time>=online.nextAction);
    const mode=quickAction(s,ctx,peer);
    if(quickOp!==mode?.[0]||quick.textContent!==(mode?.[1]||'')){
      quickOp=mode?.[0];quick.textContent=mode?.[1]||'';quick.hidden=!mode;
    }
    const q=s.target;
    const hide=!q && !s.dash && (!!site||walking||s.fuel>=10);
    if(nav.hidden!==hide)nav.hidden=hide;
    if(hide)return;
    let label;
    if(q){
      nav.firstChild.style.transform='rotate('+(-bearing(p,q))+'rad)';
      label=q.name+' '+Math.round(lengthTo(p,q))+' m';
    }else{
      label=s.dash?'前擋 · '+Math.round(p.kmh)+' km/h':'油量偏低 · 找加油站';
    }
    if(nav.lastChild.textContent!==label)nav.lastChild.textContent=label;
    if(nav.firstChild.hidden!==!q)nav.firstChild.hidden=!q;
  }
  let chosen=1;
  function roomTick(){
    const r=s.room;if(!r)return;
    const place=r.place.id;
    let text=place==='lot'?(paid?'繳費完成 · 出場':r.near?'模擬繳費 NT$ 20':'輔助停車'):
      !r.near?'走到櫃台':place==='station'?'值班台':place==='market'?['蚵仔煎','珍珠奶茶','地瓜球'][r.counter]:['飯糰','熱咖啡','礦泉水'][r.counter];
    if(act.textContent!==text)act.textContent=text;
  }
  function counter(){
    const r=s.room;if(!r)return;
    if(r.place.id==='lot'){
      if(paid){s.exit();return;}
      if(!r.near){r.target(1);tip.textContent='正在停入 01 號車位';return;}
      paid=true;save().parking=(save().parking||0)+20;commit();
      tip.textContent='已繳費 · 本機累計 NT$ '+save().parking+'（遊戲模擬）';return;
    }
    if(!r.near){r.target(chosen);tip.textContent='走向櫃台，可左右移動';return;}
    if(r.place.id==='station')return render('派出所值班台',grid([btn('week','查詢與申訴'),btn('quiz','交通判題')]),run);
    const items=save().snacks??=[];
    if(!items.includes(act.textContent))items.push(act.textContent);
    commit();tip.textContent=act.textContent+' · 美食章 '+items.length+' / 6';ctx.sound.tick();
    chosen=(r.counter+1)%3;r.target(chosen);
  }
  act.onclick=counter;roomTop.lastChild.onclick=s.exit;
  function enterRoom(q){
    paid=false;chosen=1;ctx.input.release();
    roomTop.firstChild.textContent=q.name;
    tip.textContent=q.id==='lot'?'停進黃色車格 · 純模擬':'方向鍵移動，靠近櫃台互動';
    indoor.hidden=false;document.body.classList.add('rd-inside');
    pad.replaceChildren();
    for (const [key,text] of [['left','←'],['right','→'],['down','↓'],['up','↑']]){
      const b=create('button','',text,pad);
      b.dataset.k=key;
      b.setAttribute('aria-label',({up:'向前',down:'向後',left:'向左',right:'向右'})[key]);
    }
    input.releaseIndoor=bindDrivingPads(pad,input.keys);
    roomTick();
  }
  return {foot:on=>footKeys.forEach(f=>f(on)),openDialog:dialog,get open(){return dialog.open;},close,home,chat,update,tell,roomTick,counter,indoor:enterRoom,
    outdoor(){input.releaseIndoor?.();input.releaseIndoor=null;indoor.hidden=true;document.body.classList.remove('rd-inside');}};
}
