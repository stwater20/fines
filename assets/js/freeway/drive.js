// Chainage is integer metres in the source. Only gameplay space is compressed.
export const nameOf = r => r.id==='1h' ? '國道1號高架' : '國道'+r.number+(r.id.endsWith('a')?'':'號');
export const km = m => String(Math.round(m)/1000)+'K';
export const distance = m => m>=1000 ? (m/1000).toFixed(1)+' km' : Math.max(0,Math.ceil(m))+' m';
export const guidanceDistance = m => distance(Math.ceil(m/10)*10);
export const views=['chase','cabin','front'];
export const conditions=['day','dusk','night','rain'];

// Shared URLs only carry route choices. Ignore a pair of points if either
// one no longer resolves to a facility after a data refresh.
export function decodeJourney(query){
  const p=new URLSearchParams(query);
  const valid=key=>/^\d+$/.test(p.get(key));
  const section=valid('from')&&valid('to')?[Number(p.get('from')),Number(p.get('to'))]:null;
  return {
    section,scale:p.get('scale')==='1'?1:10,
    view:views.includes(p.get('view'))?p.get('view'):'chase',
    period:conditions.includes(p.get('period'))?p.get('period'):'day'
  };
}
export function journeyLink(base,course,scale,view,period) {
  const link=new URL('../'+course.r.id+'/',base);
  link.search=new URLSearchParams({from:course.start,to:course.end,scale,view,period});
  link.hash='fw-form';
  return link.href;
}
export const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));

// Facility boards are labelled by whole kilometres. The surveyed end of
// the route can lie on either side of the terminal sign number.
export function places(r) {
  const stops=[];
  for(const [number,label] of r.stops) {
    const last=stops.at(-1);
    if(last?.number===number) { last.label+='・'+label; continue; }
    stops.push({number,label,m:number*1000});
  }
  stops[0].m=r.first;
  stops.at(-1).m=r.last;
  return stops;
}
export function limitAt(r,dir,m) {
  const override=r.special.find(([d,a,b])=>d===dir && m>=a && m<b);
  if(override) return override[3];
  let v=r.limits[0][1];
  for(const [start,speed] of r.limits) if(m>=start) v=speed;
  return v;
}
export const boreAt=(r,d,m)=>r.tunnels.find(([dir,from,to])=>d===dir && from<=m && m<to);
export function plan(r,start,end) {
  if(!Number.isFinite(start)||!Number.isFinite(end)||start===end ||
     Math.min(start,end)<r.first || Math.max(start,end)>r.last) throw Error('請選擇兩個不同的地點');
  const sign=Math.sign(end-start),dir=r.dirs[sign>0?0:1],length=Math.abs(end-start);
  const along=m=>(m-start)*sign;
  const at=s=>start+s*sign;
  const sort=rows=>rows.filter(x=>x.s>=0 && x.s<=length).sort((a,b)=>a.s-b.s);
  const stops=places(r);
  const cameras=sort(r.cameras.filter(c=>c[0]===dir).map(([,m,limit,id])=>({s:along(m),m,limit,id})));
  const nodes=sort(stops.map(p=>({...p,s:along(p.m)})));
  const joins=sort(r.links.filter(l=>l[1].includes(dir)).map(([k,,road,to,dirs,label])=>({
    s:along(stops.find(p=>p.number===k).m),road,to,dirs,label
  }))).filter(j=>j.s>0);
  const changes=[...new Set([...r.limits.map(x=>x[0]),...r.special.filter(a=>a[0]===dir).flatMap(x=>x.slice(1,3))])];
  const limits=sort(changes.map(m=>({s:along(m),limit:limitAt(r,dir,m+sign)}))).filter(c=>c.s>0 && c.s<length);
  return {r,dir,start,end,length,sign,at,along,cameras,nodes,joins,limits,
    limit:s=>limitAt(r,dir,at(s)), tunnel:s=>boreAt(r,dir,at(s))};
}
export function transfer(roads,j,dir) {
  const r=roads[j.road],start=places(r).find(p=>p.number===j.to).m;
  if(!j.dirs.includes(dir))throw Error('無此轉向');
  return plan(r,start,dir===r.dirs[0]?r.last:r.first);
}

// Interpolate the speed at the surveyed marker, not at the end of a long frame.
// Use the same discrete speed as the instrument. A stop/resume cannot reissue it.
export function inspect(trip,oldS,s,oldSpeed,speed) {
  const events=[];
  if(s<=oldS) return events;
  while(trip.index<trip.route.cameras.length) {
    const cam=trip.route.cameras[trip.index];
    if(cam.s>s)break;
    trip.index++;
    const actual=Math.round(oldSpeed+(speed-oldSpeed)*clamp((cam.s-oldS)/(s-oldS),0,1));
    const excess=actual-cam.limit;
    const slug=excess>40?'severe-speeding':excess>0?'highway-speed':null;
    events.push({...cam,actual,slug});
  }
  return events;
}

export function point(line,m) {
  let a=0,b=line.length-1;
  while(b-a>1) {
    const i=(a+b)>>1;
    if(line[i][0]<=m)a=i;else b=i;
  }
  const p=line[a],q=line[b],t=clamp((m-p[0])/(q[0]-p[0]),0,1);
  return [p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t,
    p[3]==null || q[3]==null ? null : p[3]+(q[3]-p[3])*t];
}

export const LANE=3.65;
export const laneX=(lane,count)=>(lane-(count-1)/2)*LANE;
// Width of the combined half-bodies, including mirrors and a small margin.
const SIDE_GAP=2.35;
// Distances in the rolling traffic window are always in driving metres.
// Recycle outside the chase camera and fog, never inside the playable gap.
const LOOP=672, REAR=-162, FRONT=LOOP+REAR;
const byDistance=(a,b)=>b.z-a.z;
const stoppingDistance=closing=>closing*closing/12+closing*.45;
function traffic(count,startLane,cap,opposite) {
  const vehicles=[];
  for(let lane=0;lane<count;lane++) {
    const outer=lane===count-1;
    const first=lane===startLane?(count===2?161:106):[43,72,65,52][lane];
    const distances=opposite?[16,91,185,244,352].map(d=>(d+lane*47)%448):
      [-117+lane*9,first,first+74+(lane%2)*17,first+182,first+247,first+336];
    for(const [row,z] of distances.entries()) {
      const truck=outer&&(row===1||row===4);
      const pace=.993-.132*lane/(count-1)+(opposite?0:[-.012,.002,-.006,-.022,.006,-.015][row]);
      vehicles.push({lane,z,truck,pace,speed:pace*cap,color:lane*7+row*3+(opposite?5:1)});
    }
  }
  return vehicles.sort(byDistance);
}

export class Drive {
  constructor(route,scale=10) {
    this.route=route; this.scale=scale; this.s=0; this.speed=0; this.index=0;
    this.lanes=route.r.section.lanes;
    this.x=laneX(Math.floor(this.lanes/2),this.lanes);
    this.wheel=0;this.yaw=0;this.turn=0;this.signal=0;
    this.cruise=false;this.follow=false;
    this.elapsed=0;this.guard=0;this.safe=0;
    this.caution='';this.cautionUntil=0;
    this.cars=traffic(this.lanes,this.lane,this.limit,false);
    this.oncoming=traffic(this.lanes,this.lane,this.limit,true);
    this.ahead=Array(this.lanes);
    this.tail=Array(this.lanes);
  }
  get limit(){return this.route.limit(this.s);}
  // The HUD reads the nearest lane. It never supplies a steering target.
  get lane(){return clamp(Math.floor(this.x/LANE+this.lanes/2),0,this.lanes-1);}
  get tunnel(){return this.route.tunnel(this.s);}
  get remaining(){return this.route.length-this.s;}
  get position(){return this.route.at(this.s);}
  get next(){return this.route.nodes.find(n=>n.s>this.s+1);}
  get join(){return this.route.joins.find(j=>j.s>this.s);}
  get nextLimit(){return this.route.limits.find(l=>l.s>this.s);}
  neighbour(delta) {
    return this.cars.find(c=>{
      if(c.lane!==this.lane+delta)return false;
      const closing=Math.max(0,(this.speed-(c.speed??c.pace*this.limit))*(c.z<0?-1:1)/3.6);
      const room=c.z<0?closing*1.12:Math.max(closing*1.12,stoppingDistance(closing));
      return Math.abs(c.z)<(c.truck?19:14)+room;
    });
  }
  warn(message,seconds){
    this.caution=message;
    this.cautionUntil=this.elapsed+seconds;
  }
  releaseSteering(){
    this.wheel=this.yaw=this.signal=this.turn=0;
  }
  steer(dt,keys){
    // Integrate wheel travel over the frame, so short taps behave the same
    // on a 30 Hz phone and a 120 Hz screen. Only the wheel self-centres.
    const input=Number(keys.r??0)-Number(keys.l??0);
    const tau=input===0 ? .065 : input*this.wheel<0 ? .075 : .145;
    const before=this.wheel;
    this.wheel+=(input-before)*(1-Math.exp(-dt/tau));
    const mean=input+(before-this.wheel)*tau/dt;
    if(!input&&Math.abs(this.wheel)<.001)this.wheel=0;
    const speed=this.speed/3.6;
    if(!speed){this.yaw=0;return 1;}
    // Local road coordinates in metres. Reduce angle as speed rises. Split
    // motion between the lateral and longitudinal axes, even in 10x mode.
    const gain=6.6/Math.hypot(speed,16.8)*Math.min(1,speed/3);
    this.yaw=Math.asin(this.wheel*gain);
    const dx=mean*gain*speed*dt;
    const w=this.lanes*LANE/2;
    if(!dx&&this.x<=w-.22)return 1;
    const dir=Math.sign(dx),prevLane=this.lane;
    if(input*dir>0&&Math.abs(this.wheel)>.2){
      this.turn=dir;this.signal=1.1;
    }
    // The concrete median and the right-hand barrier bound the playable
    // surface. Narrow the outer shoulder approaching a tunnel portal.
    const inside=this.tunnel;
    let shoulder=inside ? 0 : .65;
    if(!inside&&this.x+dx>w-.22){
      for(const [direction,a,b] of this.route.r.tunnels){
        if(direction!==this.route.dir)continue;
        const ahead=(this.route.along(this.route.sign>0?a:b)-this.s)/this.scale;
        if(ahead>=0)shoulder=Math.min(shoulder,Math.max(0,(ahead-5)/22));
      }
    }
    let next=clamp(this.x+dx,-w+.24,w-.22+shoulder);
    const edge=next!==this.x+dx;
    const motion=Math.sign(next-this.x);
    let blocked;
    // Stop at the actual side of a neighbouring vehicle, without blocking
    // the entire lane or queuing a lane change for when the gap opens.
    for(const car of this.cars){
      const center=laneX(car.lane,this.lanes);
      if((center-this.x)*motion<SIDE_GAP || (center-next)*motion>=SIDE_GAP+.001)continue;
      const closing=Math.max(0,(this.speed-(car.speed??car.pace*this.limit))*Math.sign(car.z)/3.6);
      const buffer=(car.truck?10:7)+(car.z<0?3:0)+closing*.45;
      if(Math.abs(car.z)>=buffer)continue;
      blocked=car;
      next=this.x+motion*Math.max(0,(center-this.x)*motion-SIDE_GAP-.001);
      if(this.speed>32&&Math.abs(car.speed-this.speed)<9)car.yield=5;
      break;
    }
    const lateral=(next-this.x)/(speed*dt);
    this.x=next;
    if(blocked||edge){
      // Contact consumes steering momentum. A car pulling away after release
      // must not let an old turn carry the driver sideways.
      this.yaw=this.wheel=0;
      if(input*dir>0){
        const side=dir<0?'左':'右';
        this.warn(blocked?side+'側有車 · 注意間距':side+'側護欄',.55);
      }
    }else if(inside&&this.lane!==prevLane){
      this.warn('跨越隧道雙白線 · 請保持車道',2);
    }
    // The front corners reach the barrier before the centre of the car.
    const room=Math.min(next+w-.11,w+shoulder-next-.1);
    this.yaw=clamp(this.yaw,-room/2.4,room/2.4);
    return Math.sqrt(Math.max(0,1-lateral*lateral));
  }
  occupied(lane) {
    return Math.abs(laneX(lane,this.lanes)-this.x)<SIDE_GAP;
  }
  // Each lane stays ordered except when a car is recycled. Track its leader
  // across the loop seam too, so even a long queue never respawns on itself.
  moveCars(dt,cap) {
    let lead;
    this.ahead.fill(null);
    for(const c of this.cars)this.tail[c.lane]=c;
    for(const c of this.cars) {
      const front=this.ahead[c.lane], next=front||this.tail[c.lane];
      const gap=next.z-c.z+(front?0:LOOP);
      const driver=this.occupied(c.lane);
      const following=driver && c.z<0 && (!front||front.z>0);
      const old=c.speed??c.pace*cap;
      const space=following?-c.z:gap;
      const speed=following?this.speed:(next.speed??next.pace*cap);
      const buffer=following?(c.truck?13:10):9+(c.truck?2:0)+(next.truck?2:0);
      let target=Math.min(c.pace*cap,speed+(space-buffer-old*.33)*1.45);
      if(c.yield>0) {
        c.yield-=dt;
        if(!driver&&this.speed>32)target=Math.min(target,this.speed-24);
      }
      c.speed=Math.max(0,old+clamp(target-old,-15*dt,7*dt));
      c.brake=old-c.speed>dt*2;
      c.next=c.z+(old+c.speed)*dt/7.2;
      if(!front)c.next=Math.min(c.next,next.z+LOOP-buffer);
      if(driver && c.z>0 && (!lead||c.z-(c.truck?3:0)<lead.z-(lead.truck?3:0)))lead=c;
      this.ahead[c.lane]=c;
    }
    return lead;
  }
  finishCars(advance) {
    let wrap=false;
    this.ahead.fill(null);
    for(const c of this.cars) {
      const front=this.ahead[c.lane];
      if(front)c.next=Math.min(c.next,front.next-9-(c.truck?2:0)-(front.truck?2:0));
      if(c.z<0&&this.occupied(c.lane))c.next=Math.min(c.next,advance-(c.truck?13:10));
      c.z=c.next-advance;
      if(c.z<REAR) { c.z+=LOOP;wrap=true; }
      if(c.z>FRONT) { c.z-=LOOP;wrap=true; }
      this.ahead[c.lane]=c;
    }
    if(wrap)this.cars.sort(byDistance);
  }
  passOncoming(dt,cap,advance) {
    for(const c of this.oncoming) {
      c.speed+=clamp(c.pace*cap-c.speed,-15*dt,7*dt);
      c.z-=advance+c.speed*dt/3.6;
      if(c.z< -20)c.z+=448;
    }
  }
  step(dt,keys,stopAt=this.route.length) {
    dt=clamp(dt,0,.08);
    if(!dt || this.s>=stopAt)return [];
    this.elapsed+=dt;
    this.signal=Math.max(0,this.signal-dt);
    this.guard=Math.max(0,this.guard-dt);
    if(this.elapsed>=this.cautionUntil)this.caution='';
    const forward=this.steer(dt,keys);
    // Keep the departure lane clear while a player is learning the controls.
    const cap=this.limit;
    if(this.s===0 && this.speed===0 && !this.cruise && !keys.gas) {
      this.passOncoming(dt,cap,0);
      return [];
    }
    const old=this.speed,oldS=this.s;
    if(keys.brake||keys.gas)this.cruise=false;
    let acceleration=keys.brake?-8:keys.gas?4.5-old*.015:-.48-old*.004;
    if(this.cruise) {
      let target=this.limit-4;
      const change=this.nextLimit;
      if(change && (change.s-this.s)/this.scale < old*old/66+15)target=Math.min(target,change.limit-4);
      acceleration=clamp((target-old)/2,-5,3.8);
    }
    const lead=this.moveCars(dt,cap);
    this.follow=false;
    if(lead) {
      const gap=Math.max(9,old*.53)+(lead.truck?3:0), safe=lead.speed+(lead.z-gap)*1.1;
      if(this.cruise && safe<old+3) {
        acceleration=Math.min(acceleration,clamp((safe-old)/2,-6,3));
        this.follow=true;
      }
      const closing=Math.max(0,(old-lead.speed)/3.6);
      const stopping=stoppingDistance(closing)+(lead.truck?14:11);
      if(lead.z<stopping&&closing>0) {
        acceleration=Math.min(acceleration,-7);this.guard=1;
      } else if(keys.gas&&!keys.brake&&lead.z<gap) {
        // Holding the throttle behind a slower vehicle shouldn't repeatedly
        // surge forward and trigger the emergency brake.
        acceleration=Math.min(acceleration,clamp((lead.speed-old+(lead.z-gap*.67)*1.6)/2,-6,3));
      }
    }
    this.speed=clamp(old+acceleration*dt*3.6,0,168);
    let advance=Math.min((old+this.speed)*dt/7.2*forward,(stopAt-oldS)/this.scale);
    // Brake assistance has a hard clearance even on a long frame at top speed.
    if(lead) {
      const clearance=lead.next-(lead.truck?10:7);
      if(advance>clearance) {
        advance=Math.max(0,clearance);
        this.speed=Math.min(this.speed,lead.speed);
        this.guard=1;
      }
    }
    this.finishCars(advance);
    this.passOncoming(dt,cap,advance);
    this.s=Math.min(stopAt,oldS+advance*this.scale);
    if(this.s>stopAt-1e-6)this.s=stopAt;
    if(Math.round(this.speed)<=this.limit)this.safe+=this.s-oldS;
    return inspect(this,oldS,this.s,old,this.speed);
  }
}
