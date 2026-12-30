import { PHRASES, BOARD_RANGE, MEET, CALL_LIFE, gap, speedOK, parked, validGear } from '../assets/js/game/street-protocol.js';
import { validPose, withinReach } from '../assets/js/game/online-protocol.js';
import { canAct } from './enforcement.js';

function send(p, op, data={}) {
  if (!p?.street) return;
  try { p.ws.send(JSON.stringify({type:'street',op,...data})); } catch { /* handled by socket close */ }
}
function withId(map,p,id) {
  for (const q of map.players.values()) if (p!==q && p.taipei===q.taipei && q.id===id && q.street) return q;
}
export function profile(p) {
  return {park:p.park || null, host:p.host ?? null, guest:p.guest ?? null,
    plate:p.plate, rim:p.rim, officer:!!p.officer, street:!!p.street};
}
function announce(map,p) {
  map.save(p);
  for (const q of p.viewers) send(q,'meta',{id:p.id,...profile(p)});
}
function notice(p,text) { send(p,'note',{text}); }
export function signIn(p,msg) {
  p.street=msg.street===true;
  if (!p.street) return;
  if (validGear(msg)) { p.plate=msg.plate; p.rim=msg.rim; }
  if (validPose(msg.park) && p.role!=='walk') p.park=msg.park;
  if (typeof msg.meet==='string' && MEET.test(msg.meet)) p.meet=msg.meet;
}
function vehicle(p) {
  return p?.street && p.state && !parked(p) && p.host==null && !(p.role==='car' && (p.state[3]&16));
}
function canBoard(d,q,now) {
  return vehicle(d) && d.role==='car' && d.guest==null && q?.state && parked(q) && q.host==null &&
    q.visible.has(d) && d.visible.has(q) && gap(d.state,q.state)<=BOARD_RANGE &&
    speedOK(d,now) && now-d.poseAt<35000 && now-q.poseAt<35000;
}
export function unpair(map,p) {
  if (p.host==null && p.guest==null) return;
  const partner=withId(map,p,p.host ?? p.guest);
  for (const q of [p,partner]) if (q) {
    delete q.host; delete q.guest;
    send(q,'end');
    announce(map,q);
  }
}
// The connection, not a reusable public number, owns each expiring seat request.
export function depart(map,p) {
  unpair(map,p);
  for (const q of map.players.values()) {
    if (q.taipei!==p.taipei) continue;
    if (q.ask?.id===p.id) { delete q.ask; map.save(q); }
    if (q.track && q.track===p.meet) { delete q.track; send(q,'lost'); map.save(q); }
  }
}
export function moveStreet(map,p,now) {
  if (!p.street) return;
  if (p.guest!=null) {
    const guest=withId(map,p,p.guest);
    if (!guest || guest.host!==p.id || !vehicle(p)) unpair(map,p);
    else {
      guest.state=[p.state[0],p.state[1],p.state[2],0,0,0,0,0];
      guest.poseAt=now;
      map.save(guest);
    }
  }
  if (p.meet && now-(p.beaconAt||0)>1500) {
    p.beaconAt=now;
    for (const q of map.players.values()) if (q.track===p.meet && q.taipei===p.taipei) beacon(q,p);
  }
}
function beacon(q,p) { send(q,'point',{id:p.id,x:Math.round(p.state[0]),z:Math.round(p.state[1])}); }

export function streetMessage(map,p,m,now) {
  if (!map.nextScan) map.scan(now);
  const q=withId(map,p,m.id);
  if (m.op==='locate') {
    if (!m.code) { delete p.track; return; }
    for (const v of map.players.values()) if (p!==v && v.state && v.taipei===p.taipei && v.meet && v.meet===m.code) {
      p.track=v.meet; beacon(p,v); return;
    }
    return send(p,'lost');
  }
  if (m.op==='gear' && validGear(m)) {
    p.plate=m.plate; p.rim=m.rim; announce(map,p); return;
  }
  if (!p.state) return notice(p,'連線準備中，請稍後再試。');
  if (m.op==='say' && Number.isInteger(m.n) && PHRASES[m.n]) {
    if (now-(p.chatAt||0)<2400) return notice(p,'稍後再傳下一句。');
    p.chatAt=now;
    for (const v of p.viewers) if (gap(p.state,v.state)<=70) send(v,'said',{id:p.id,n:m.n});
    return send(p,'said',{id:p.id,n:m.n});
  }
  if (m.op==='foot' && p.role!=='walk' && p.host==null && p.guest==null) {
    if (m.out && vehicle(p)) p.park=p.state.slice();
    else if (!m.out && p.park) delete p.park;
    else return;
    announce(map,p); return;
  }
  if (m.op==='leave') {
    const d=p.host!=null ? q : p;
    if (!d || (d!==p && d.id!==p.host) || !speedOK(d,now)) return notice(p,'請等車停穩再下車。');
    unpair(map,p); return;
  }
  if (m.op==='ask') {
    if (!canBoard(q,p,now)) return notice(p,'請讓車停穩，走到 7 公尺內再邀請。');
    if (now-(p.askAt||0)<4000 || q.ask?.until>now) return notice(p,'已有邀請，請稍候。');
    p.askAt=now;
    q.ask={id:p.id,until:now+15000};
    map.save(q);
    send(q,'ask',{id:p.id});
    return notice(p,'已送出搭乘邀請，等待駕駛同意。');
  }
  if (m.op==='reply' && p.ask && p.ask.id===m.id) {
    const ask=p.ask; delete p.ask;
    if (!m.yes) return notice(q,'駕駛婉拒了邀請。');
    if (ask.until<=now || !canBoard(p,q,now)) return notice(p,'邀請已失效，請雙方靠近並停妥。');
    p.guest=q.id; q.host=p.id;
    moveStreet(map,p,now);
    announce(map,q); announce(map,p);
    send(q,'ride',{host:p.id}); send(p,'ride',{guest:q.id}); return;
  }
  if (m.op==='pull') {
    const event=q?.cases?.find(e=>e.key===m.key && e.until>now);
    if (!event || !p.officer || !canAct(p) || !vehicle(p) || !vehicle(q) || !p.visible.has(q) ||
        !withinReach(false,p.state,q.state) || now-q.poseAt>35000 ||
        now-(p.callAt||0)<5000 || now-(q.calledAt||0)<CALL_LIFE)
      return notice(p,'請靠近尚未攔查的紅標車友。');
    p.callAt=q.calledAt=now;
    const ms=Math.min(CALL_LIFE,event.until-now);
    p.pulling=m.key;
    map.save(q);
    send(q,'yield',{id:p.id,key:m.key,ms});
    send(p,'patrol',{id:q.id,key:m.key,ms:event.until-now});
    for (const viewer of p.viewers) if (gap(p.state,viewer.state)<65) send(viewer,'siren',{id:p.id});
    return;
  }
  notice(p,'狀態已改變，請再試一次。');
}
