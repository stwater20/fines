const book=window.journey;
const $=name=>document.getElementById('pp-'+name);
const fmt=n=>n.toLocaleString('zh-TW');
const now=()=>book.dayNumber();
const currentYear=()=>book.dateString(now()).slice(0,4);
const data=book.data, xp=book.points(data), level=Math.floor(xp/100)+1;
const count=Object.keys(data.stamps).length;
const style=data.last?book.personality(data.last):null;
try{
  localStorage.setItem('fines.passport.test','1');
  localStorage.removeItem('fines.passport.test');
}catch{$('limited').hidden=false;}
$('rank').textContent='Lv. '+level;
$('xp').textContent=fmt(xp)+' 分 · 距下一級 '+(100-xp%100)+' 分';
$('meter').value=xp%100;
$('meter').setAttribute('aria-label','本級積分');
$('total').textContent=count+' / '+document.querySelectorAll('[data-stamp]').length;
for(const el of document.querySelectorAll('[data-stamp]')){
  const day=data.stamps[el.dataset.stamp];
  if(Number.isInteger(day)){
    el.classList.add('signed');
    el.querySelector('em').textContent=book.dateString(day);
  }
}
function today(){
  const day=now(), route=book.daily(day);
  $('date').textContent='今日國道挑戰　/　'+route.date;
  $('status').textContent=data.days[day]?'今日已通關 · 遵守速限最佳里程占比 '+data.days[day]+'%':'抵達終點才計分，台灣時間午夜換題。';
  const [paint,color]=book.weekly(day);
  document.querySelector('.pp-paint i').style.backgroundColor='#'+color.toString(16).padStart(6,'0');
  $('color').textContent='本週限定車漆 · '+paint;
  const unlocked=book.colors().includes(color);
  $('unlock').textContent=unlocked?'已收藏。在晴空市的選單打開車庫，選晴空小車的新增色票。':'本週通過一次每日挑戰，就能永久收藏在晴空小車的色票裡。';
  $('invited').replaceChildren();
}
today();
document.addEventListener('fines:day',today);
addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
$('invite').onclick=async()=>{
  const link=new URL(book.daily().href,location.origin).href;
  try{
    await navigator.clipboard.writeText(link);
    $('invited').textContent='已複製今日路段，貼給朋友就能挑戰同一組路線與天候。';
    window.finesStats?.shared();
  }catch{
    const field=document.createElement('input');field.readOnly=true;field.value=link;
    field.setAttribute('aria-label','好友挑戰連結');
    $('invited').replaceChildren('請手動複製這個連結',field);
    field.select();
  }
};
const elapsed=Math.floor(data.sample.seconds||0);
$('profile').value=elapsed;
$('profile').setAttribute('aria-label','本輪已行駛秒數');
$('sample').textContent='本輪 '+elapsed+' / 180 秒　還需 '+(180-elapsed)+' 秒';
if(style){
  $('type').textContent=style[0];
  $('explain').textContent='上輪 180 秒有 '+Math.floor(data.last.safe/180*100+1e-7)+'% 的時間未超速。'+style[1];
}
if(elapsed||style)$('go').textContent='繼續駕駛分析 →';
const years=()=>[...new Set([currentYear(),...Object.keys(data.years),...Object.keys(data.days).map(n=>book.dateString(+n).slice(0,4))])].sort().reverse();
for(const year of years())$('year').add(new Option(year,year));
function figures(){
  const year=$('year').value;
  const y=data.years[year]||{};
  const km=m=>((m||0)/1000).toFixed(2)+' km';
  const seconds=Math.floor(y.seconds||0);
  const wins=Object.keys(data.days).filter(d=>book.dateString(+d).startsWith(year)).length;
  return [
    ['行駛里程',km(y.metres)],['行駛時間',Math.floor(seconds/60)+' 分 '+seconds%60+' 秒'],
    ['未超速里程',km(y.safe)],['每日挑戰通關',wins+' 天'],
    ['模擬罰單',(y.count||0)+' 張'],['模擬金額','NT$ '+fmt(y.amount||0)]
  ];
}
function report(){
  $('annual').replaceChildren();
  for(const [label,value] of figures()){
    const box=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;
    box.append(dt,dd);$('annual').append(box);
  }
}
report();
$('year').onchange=report;
document.addEventListener('fines:day',()=>{
  const year=currentYear();
  if(![...$('year').options].some(o=>o.value===year)){
    $('year').add(new Option(year,year),0);
    $('year').value=year;
    report();
  }
});
$('reset').onclick=()=>{
  if(!confirm('清除本機環島護照、年度統計、駕駛人格、挑戰、集章與解鎖色票？原遊戲存檔不受影響，清除後無法復原。'))return;
  try{book.clear();location.reload();}catch{$('limited').hidden=false;}
};
function artwork(){
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d');
  const ink='#141522',acid='#ffdf37',white='#fffdf7';
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  function type(str,x,y,size,color=white,width=900){
    ctx.fillStyle=color;ctx.font='900 '+size+'px "Noto Sans TC","PingFang TC",sans-serif';
    ctx.fillText(str,x,y,width);
  }
  rect(0,0,1080,1350,ink);
  ctx.save();ctx.transform(1,0,-.35,1,0,0);
  for(let x=760;x<1700;x+=66)rect(x,0,35,470,'#23273e');
  ctx.restore();
  rect(70,74,122,9,acid);
  type('罰單物語   /   FINES',70,155,46,acid);
  type($('year').value+'　駕駛報告',70,233,42);
  type(style?.[0]||'環島集章中',65,378,120);
  type('Lv. '+level+'     /     '+count+' 枚印章',70,453,43,acid);
  rect(70,516,940,552,white);
  figures().forEach(([label,value],i)=>{
    const x=117+460*(i%2),y=594+174*Math.floor(i/2);
    type(label,x,y,32,'#44516e');
    type(value,x,y+75,53,ink,394);
  });
  rect(70,1118,940,7,acid);
  type('罰單留在遊戲裡，現實上路請守法。',70,1215,45,white);
  type('fines.sectools.tw     /     本機遊戲紀錄',70,1280,32,acid);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG')),'image/png'));
}
async function send(share){
  $('sent').textContent='';
  try{
    const png=await artwork(), filename='fines-'+$('year').value+'.png';
    if(share){
      await navigator.share({files:[new File([png],filename,{type:'image/png'})],title:'罰單物語 · 我的駕駛報告'});
      $('sent').textContent='已交給分享工具。';
    }else{
      const url=URL.createObjectURL(png);
      const link=document.createElement('a');link.href=url;link.download=filename;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      $('sent').textContent='已產生 PNG 圖片，請查看下載項目。';
    }
    window.finesStats?.shared();
  }catch(e){
    if(e.name!=='AbortError')$('sent').textContent=share?'此瀏覽器不支援圖片分享，請先下載成績卡。':'圖片產生失敗，請重新載入後再試。';
  }
}
$('download').onclick=()=>send(false);
if(navigator.share&&navigator.canShare?.({files:[new File([''],'card.png',{type:'image/png'})]})){
  $('share').hidden=false;$('share').onclick=()=>send(true);
}
