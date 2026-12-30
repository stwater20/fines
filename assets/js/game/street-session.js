import { makeWalker } from './people.js';
import { playerName, pose } from './online-protocol.js';
import { PHRASES, BOARD_RANGE, MEET, CALL_LIFE } from './street-protocol.js';
import { lengthTo, nearestStop } from './street-data.js';
import { buildRoom, cityStops } from './street-art.js';
import { dust, trim } from './trim.js';
import { makeDesk } from './street-ui.js';

const now=()=>performance.now();
const stationary=p=>p.speed<.38 && Math.abs(p.vf)<.38;
const freeze=p=>Object.assign(p,{speed:0,kmh:0,vx:0,vz:0,vf:0,vl:0,phone:false,steer:0});
export function streetSession(ctx) {
  const {player:p,online,convoy,world,scene,car,save,ui,officer,walking,riding,site,input,damage,sound,state,commit,calm}=ctx;
  const s={park:null,host:null,guest:null,invite:null,dest:null,room:null,call:null,siren:0,dash:false,gearKey:'',walkModel:null,
    get foot(){return !!this.park||walking;},
    get seat(){return this.host!=null;},
    get busy(){return !!this.room || this.seat;},
    get fuel(){return save().fuel??100;},
    get stop(){return !site && !this.seat && nearestStop(p);},
    get street(){return online?.street && online.status==='live';},
    get atRest(){return stationary(p);},
    get target(){
      const v=this.dest;
      if (v?.id==='truck' && ctx.traffic.garbage) return {...v,x:ctx.traffic.garbage.x,z:ctx.traffic.garbage.z};
      return v;
    },
    get inStop(){return !!this.call && now()<this.call.until && state.pending.some(t=>t.key===this.call.key&&!t.enforced);},
    rig:()=>s.park?s.walkModel:car(),
  };
  const city=!site && cityStops(scene,world);
  const driver=()=>convoy?.vehicles.get(s.host);
  function say(msg) { if(s.sheet?.open) s.sheet.tell(msg); else ui.info(msg); }
  const send=(op,msg)=>online?.event(op,msg) || (say('需要新版多人連線，請確認連線狀態。'),false);
  function place(pose) {
    const [x,z,h]=pose;
    Object.assign(p,{x,z,h});
    freeze(p);
  }
  function resetView(){
    ctx.exterior();
    state.camMode=0; s.dash=false; input.release();
  }
  function stepOut(sign) {
    const h=p.h, n=riding?1.2:1.85;
    for(const dir of [sign,-sign]) {
      const q={x:p.x+dir*Math.cos(h)*n,z:p.z-dir*Math.sin(h)*n,r:.38};
      ctx.resolve(q);
      if(lengthTo(p,q)>n-.23 && lengthTo(p,q)<n+.48) {p.x=q.x;p.z=q.z;return;}
    }
    p.x-=Math.sin(h)*3.2;p.z-=Math.cos(h)*3.2;
  }
  function able() {
    if (!stationary(p) || damage.wrecked) {say('請先將車停穩。');return false;}
    if (state.pending.length||ctx.blocked()) {say('請先完成攔查或離開隧道。');return false;}
    if (s.guest!=null) {say('請先讓乘客下車。');return false;}
    return true;
  }
  s.toggleFoot=()=>{
    if(s.busy||walking)return;
    if (s.park) {
      if(lengthTo(p,s.park)>4.5){s.dest={...s.park,name:'我的車',id:'mine'};s.sheet.close();say('已標出停車位置。回到車旁再上車。');return;}
      if (s.street && !send('foot',{out:false}))return;
      resetView();
      Object.assign(p,s.park);freeze(p);s.park=null;
      if(online) online.park=undefined;
      s.walkModel.visible=false;
      if(s.dest?.id==='mine')s.dest=null;
    } else {
      if(!able())return;
      resetView();
      const parkedPose=pose(p,save().skin,save().color,car());
      if(s.street){
        if(!online.send(parkedPose)||!send('foot',{out:true}))return;
      }
      if(online) online.park=parkedPose;
      s.park={x:p.x,z:p.z,h:p.h,width:p.width,half:p.half,r:p.r,belt:false,helmet:false};
      freeze(p);
      Object.assign(p,{width:.38,half:.38,r:.38,lights:false,sigL:false,sigR:false});
      stepOut(-1);
      if(!s.walkModel) {s.walkModel=makeWalker(officer);scene.add(s.walkModel);}
      s.walkModel.position.set(p.x,0,p.z);s.walkModel.visible=true;
    }
    document.body.classList.toggle('rd-foot',!!s.park);
    s.sheet.foot(!!s.park);
    s.sheet.close();say(s.park?'已停車，走回車旁可上車。':'已上車，記得做好安全防護。');
  };
  s.send=send;
  s.pull=()=>{
    const v=ctx.peer();
    if(!v||s.foot||!officer) return say('請在警車內靠近紅標車友，距離需在 40 公尺內。');
    if(send('pull',{id:v.peer.id,key:v.mark.key}))s.sheet.close();
  };
  s.nearestDriver=()=>{
    let best=null,d=BOARD_RANGE;
    if(!s.foot || s.seat)return null;
    for (const v of convoy?.vehicles.values()||[]) {
      if(v.peer.role!=='car' || v.walk || !v.peer.street || v.peer.host!=null || v.peer.guest!=null || v.wrecked)continue;
      const k=lengthTo(p,v);if(k<=d){best=v;d=k;}
    }
    return best;
  };
  s.ask=()=>{
    const v=s.nearestDriver();
    if(!v)return say('步行到停妥的汽車 7 公尺內即可申請搭乘。');
    if(send('ask',{id:v.peer.id}))s.sheet.close();
  };
  s.reply=yes=>{
    if (!s.invite||s.invite.until<now())return say('邀請已過期。');
    if(yes && !able())return;
    send('reply',{id:s.invite.id,yes});s.invite=null;s.sheet.close();
  };
  function leaveSeat(){
    if(s.seat) {
      const d=driver();
      if(d) {p.x=d.x;p.z=d.z;p.h=d.h;}
      stepOut(-1);freeze(p);
      s.rig().visible=true;
      document.body.classList.remove('rd-seat');
      resetView();
    }
    if(online)online.host=null;
    s.host=s.guest=null;
  }
  s.leave=()=>{if(send('leave',{id:s.host??s.guest}))s.sheet.close();};
  s.track=dest=>{
    if(s.dest?.friend && !dest?.friend && s.street)send('locate',{code:''});
    s.dest=dest;
    s.sheet.close();
    if(dest)say('跟著方位箭頭前往'+dest.name+'。');
  };
  s.paint=()=>{
    const gear={plate:save().plate||'FIN-2026',rim:save().rim||0};
    if(!walking)trim(car(),gear,save().skin);
    if(online) {
      online.gear=gear;
      if(s.street)send('gear',gear);
    }
  };
  s.changeView=()=>{
    if(s.foot)return;
    s.dash=!s.dash;ctx.exterior();state.camMode=0;
    s.sheet.close();
    say(s.dash?'行車紀錄器 · 前擋視角':'已回到車外視角。');
  };
  s.driveView=camera=>{
    const v=driver();
    if(!s.dash&&!s.seat)return false;
    const vH=v?.h??p.h,x=v?.x??p.x,z=v?.z??p.z,dx=Math.sin(vH),dz=Math.cos(vH);
    const side=s.seat?-.46:0,f=s.seat?.08:.76;
    const y=riding&&!s.seat?1.48:1.34;
    camera.position.set(x+dx*f+dz*side,y,z+dz*f-dx*side);
    camera.lookAt(camera.position.x+dx*16,y-.54,camera.position.z+dz*16);
    camera.fov=76;camera.updateProjectionMatrix();
    if(v)v.body.visible=false;
    return true;
  };
  s.follow=()=>{
    const d=driver();
    if(!d)return;
    p.x=d.x;p.z=d.z;p.h=d.h;p.kmh=Math.round(Math.hypot(d.vx||0,d.vz||0)*3.6);
    ui.setSpeed(p.kmh,ctx.zoneAt(p.x,p.z));
  };
  function receive(m) {
    const who=playerName(m.id);
    switch(m.op){
      case 'ask':
        s.invite={id:m.id,until:now()+15000};say(who+' 想搭車，點「邀請」回覆。');break;
      case 'ride':
        if (m.host!=null) {
          resetView();s.host=online.host=m.host;s.rig().visible=false;
          document.body.classList.add('rd-seat');s.sheet.close();say('已上車，停穩時可以下車。');
        } else {s.guest=m.guest; say(playerName(m.guest)+' 坐進了副駕駛座。');}
        break;
      case 'disconnect':
        s.invite=null; s.call=null; s.patrol=null;
        if(s.dest?.friend)s.dest=null;
        leaveSeat();s.gearKey='';break;
      case 'end': leaveSeat();say('共乘結束。');break;
      case 'note':say(m.text);break;
      case 'said':if(!save().quiet || m.id===online.id) say(who+'　「'+PHRASES[m.n]+'」');break;
      case 'yield':
        s.call={id:m.id,key:m.key,until:now()+Math.min(CALL_LIFE,m.ms??CALL_LIFE)};
        if(!ctx.tunnel()) say('警察 '+who+' 廣播　請在安全處靠邊停車。');
        break;
      case 'patrol':
        s.patrol={id:m.id,key:m.key,until:now()+(m.ms??CALL_LIFE)};
        s.siren=now()+4600;
        say('已廣播。停車後下車，靠近 '+who+' 按開單。');break;
      case 'siren': {
        const v=online.peers.get(m.id);if(v)v.sirenUntil=now()+4600;
        s.siren=now()+3200;break;
      }
      case 'point':s.dest={id:'meet',name:who,friend:true,x:m.x,z:m.z};break;
      case 'lost':s.dest=null;say('集合已結束，請好友重新分享連結。');break;
    }
  }
  if (online) online.onStreet=receive;
  s.visit=q=>{
    if (!q||site||s.busy||!able()) return;
    if (q.id==='fest') {
      if(!s.foot)return say('下車步行，跟著旗隊逛廟會。');
      save().festival=true;commit();s.sheet.close();say('晴空宮巡禮完成，已蓋廟會章！');return;
    }
    if(['wash','shop','fuel','lot'].includes(q.id)&&s.foot)return say('請先上車再使用車輛服務。');
    if (q.id==='lot'&&riding)return say('這座地下停車場為汽車車位。');
    if(q.id==='fuel'||q.id==='wash'||q.id==='shop'){
      if(q.id==='fuel')save().fuel=100;
      if(q.id==='wash'){save().grime=0;dust(car(),0);}
      if(q.id==='shop'){damage.health=100;ctx.repairGauge();}
      commit();sound.tick();s.sheet.close();say(({fuel:'加油完成 · 油量 100%',wash:'洗車完成 · 車身已清潔',shop:'修復完成 · 耐久 100%'})[q.id]);
    } else {
      if(!s.foot && q.id!=='lot') { s.toggleFoot();if(!s.foot)return; }
      s.sheet.close();resetView();freeze(p);sound.engine(0,false); sound.siren(false);
      s.room=buildRoom(q,car());s.room.place=q;
      s.sheet.indoor(q);
    }
    if(s.dest?.id===q.id)s.dest=null;
  };
  s.exit=()=>{
    s.room?.close();s.room=null;input.release();s.sheet.outdoor();sound.tick();
  };
  s.consume=meters=>{
    if(meters<=0)return;
    if(!site)save().fuel=Math.max(0,s.fuel-meters/180);
    save().grime=Math.min(100,(save().grime||0)+meters/22);
    if(!riding)dust(car(),save().grime);
  };
  s.tick=(time,dt)=>{
    if(s.invite && s.invite.until<time)s.invite=null;
    if(s.patrol && (s.patrol.until<time||!online.peers.get(s.patrol.id)?.marks?.some(m=>m.key===s.patrol.key)))s.patrol=null;
    if(s.street && !s.gearKey) {
      s.gearKey='sent';
      s.paint();
      const code=location.hash.slice(6);
      if(location.hash.startsWith('#meet=')&&MEET.test(code)) send('locate',{code});
    }
    if(s.siren>time)sound.siren(true,30);
    else if(s.siren){s.siren=0;sound.siren(false);}
    if(s.seat) {const d=driver();if(d)d.body.visible=false;}
    if(s.dash&&!state.garageCam)car().visible=false;
    else if(!walking && !s.room)car().visible=true;
    if (s.park && officer) ctx.lights(car(),world.time,calm.matches);
    if(s.park&&lengthTo(p,s.park)<180) ctx.parkShadow(s.park);
    if(city)city(p,world.time,dt,calm.matches);
    s.sheet.update(time);
  };
  s.sheet=makeDesk(s,ctx);
  return s;
}
