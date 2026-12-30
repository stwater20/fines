// Locations sit beside the grid roads in 晴空市. Approach along the road or sidewalk.
export const PLACES = [
  {id:'mart',name:'晴空便利商店',x:-55,z:108,face:-1,hue:'#44dfb6',sign:'24H',brief:'走進店裡補給，挑一份點心'},
  {id:'market',name:'星燈夜市',x:-48,z:92,face:1,hue:'#ff9756',sign:'夜市',brief:'進入市集，逛攤位收集美食章'},
  {id:'station',name:'晴空派出所',x:150,z:109,face:-1,hue:'#84c7ff',sign:'警',brief:'到值班台查詢罰單或挑戰交通判題'},
  {id:'fuel',name:'海風加油站',x:47,z:92,face:1,hue:'#ffcf4f',sign:'油',brief:'補滿油量，油量低時車輛會降速'},
  {id:'wash',name:'泡泡洗車場',x:55,z:-108,face:1,hue:'#67e5ff',sign:'洗',brief:'沖掉車身的路塵，恢復烤漆光澤'},
  {id:'shop',name:'復興修車廠',x:-145,z:-92,face:-1,hue:'#ffa373',sign:'修',brief:'修復車輛耐久，檢查輪圈'},
  {id:'lot',name:'中正地下停車場',x:-61,z:8,face:-1,hue:'#80adff',sign:'P',brief:'開進 B1，停入黃框，模擬繳費出場'},
  {id:'fest',name:'晴空宮廟會',x:-166,z:109,face:-1,hue:'#ff8555',sign:'祭',brief:'看燈籠、巡行隊伍與街邊旗幟'},
  {id:'truck',name:'垃圾車路線',x:-136,z:96,hue:'#ffcd3f',sign:'清',brief:'跟著清潔車，看它沿街收運'},
];
export const lengthTo=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function bearing(p,d) {
  const h=Math.atan2(d.x-p.x,d.z-p.z)-p.h;
  return Math.atan2(Math.sin(h), Math.cos(h));
}
export function nearestStop(p) {
  const d = PLACES.filter(q=>q.face && lengthTo(p,q)<10.8).sort((a,b)=>lengthTo(p,a)-lengthTo(p,b))[0];
  return d || null;
}
export function dayKey(time=Date.now()) {
  const d=new Date(time);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function logTicket(s,today,doc) {
  const history=s.week ??= {};
  const list=history[today] ??= {};
  const row=list[doc.slug] ??= [0,0];
  row[0]++; row[1]+=doc.charge;
  for (const k of Object.keys(history).sort().slice(0,-7)) delete history[k];
  s.files=[doc,...(s.files||[])].slice(0,8);
}
export function weekly(s,time=Date.now()) {
  const days=[], totals=new Map();
  let count=0,cost=0;
  for(let i=6;i>=0;i--){
    const d=new Date(time); d.setDate(d.getDate()-i);
    const date=dayKey(d);
    let n=0,amount=0;
    for (const [slug,[num,cash]] of Object.entries(s.week?.[date]||{})) {
      n+=num; amount+=cash;
      totals.set(slug,(totals.get(slug)||0)+num);
    }
    days.push({date,n,amount});
    count+=n; cost+=amount;
  }
  return {days,count,cost,top:[...totals].sort((a,b)=>b[1]-a[1]).slice(0,3)};
}
// A simulation review can only use facts captured by the game. Never retouch the public score.
export function review(doc,fine,reason) {
  const f=doc.facts;
  if (reason==='amount') return doc.charge>=fine[0] && doc.charge<=fine[1] && doc.charge%100===0
    ? '金額在遊戲設定的範圍內，維持原判。' : '金額與遊戲設定不符，建議回報。';
  if (reason==='duplicate') return doc.duplicate ? '有相同的事件代碼，建議回報。' : '最近八張罰單中沒有相同事件代碼。相同違規可能在不同時間再次發生。';
  if (Number.isFinite(f?.excess) && !f.low) return f.excess>0 ? '偵測時高於遊戲速限 '+Math.round(f.excess)+' km/h，紀錄支持原判。' : '偵測數據不足，無法確認。';
  const key=({'seatbelt':'belt','scooter-helmet':'helmet','phone-while-driving':'phone','scooter-phone':'phone','no-headlights':'lights'})[doc.slug];
  const minimum={belt:10,phone:3,lights:5,helmet:5};
  if (key && !(f?.kmh>minimum[key])) return '當時的車速紀錄不足以確認違規。';
  if (key && typeof f?.[key]==='boolean') return f[key]===(key==='phone') ? '當時的裝備或操作紀錄符合違規條件，維持原判。' : '當時的裝備紀錄有疑義，建議回報。';
  return '單張畫面無法還原完整經過，證據不足。請比對情境與遊戲判定說明。';
}
export const QUIZ = [
  ['紅燈亮起後，A 車越過停止線直行穿越路口。B 車在停止線後等候。','A','red-light','stop'],
  ['綠燈亮起，A 車停讓正在穿越的行人。B 車沒停，從行人面前駛過。','B','pedestrian-yield','cross'],
  ['A 車在人行道上行駛。B 車停在白線停車格內。','A','sidewalk-driving','walk'],
  ['限速 50 的路段，A 車保持 45，B 車持續以 70 行駛。','B','speeding','fast'],
  ['A 車右轉前未打方向燈。B 車打了右方向燈再右轉。','A','no-turn-signal','turn'],
  ['A 車停在停車格。B 車長時間停在紅線上。','B','red-curb-parking','curb'],
];
