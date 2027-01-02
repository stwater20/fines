// Chainage is integer metres in the source. Only gameplay space is compressed.
export const nameOf = r => r.id==='1h' ? '國道1號高架' : '國道'+r.number+(r.id.endsWith('a')?'':'號');
export const km = m => String(Math.round(m)/1000)+'K';
export const distance = m => m>=1000 ? (m/1000).toFixed(1)+' km' : Math.max(0,Math.ceil(m))+' m';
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
export class Drive {
  constructor(route,scale=10) {
    this.route=route; this.scale=scale; this.s=0; this.speed=0; this.index=0;
    this.lanes=route.r.section.lanes;
    this.lane=Math.floor(this.lanes/2);
    this.x=laneX(this.lane,this.lanes);
    this.turn=0; this.nudge=0; this.nudgeTime=0; this.signal=0; this.cruise=false; this.follow=false;
    this.elapsed=0;this.blocked=0;this.guard=0;this.safe=0;
    this.cars=Array.from({length:4*this.lanes},(_,i)=>{
      const lane=i%this.lanes,row=Math.floor(i/this.lanes);
      return {lane,z:61+[0,92,41,66][lane]+row*108,
        pace:.995-.135*lane/(this.lanes-1),color:i,
        truck:lane===this.lanes-1 && (row===0 || row===3)};
    });
  }
  get limit(){return this.route.limit(this.s);}
  get tunnel(){return this.route.tunnel(this.s);}
  get remaining(){return this.route.length-this.s;}
  get position(){return this.route.at(this.s);}
  get next(){return this.route.nodes.find(n=>n.s>this.s+1);}
  get join(){return this.route.joins.find(j=>j.s>this.s);}
  get nextLimit(){return this.route.limits.find(l=>l.s>this.s);}
  neighbour(delta) {
    return this.cars.find(c=>c.lane===this.lane+delta &&
      c.z>-(c.truck?30:23) && c.z<(c.truck?39:30));
  }
  change(delta) {
    if(delta!==-1&&delta!==1)return;
    const lane=this.lane+delta;
    this.nudge=delta;this.nudgeTime=.26;
    const soon=this.s+this.scale*this.speed/3.6*.92;
    if(this.tunnel || this.route.tunnel(soon))return '隧道雙白線 · 限車道內微調';
    if(lane<0||lane>=this.lanes)return '已到'+(delta<0?'最內':'最外')+'側 · 車道內微調';
    if(Math.abs(laneX(this.lane,this.lanes)-this.x)>1.65 && delta===this.turn)
      return '換道中，請稍候';
    const near=this.neighbour(delta);
    if(near)return (delta<0?'左':'右')+(near.z<0?'後':'前')+'有車 · 暫緩換道';
    this.lane=lane; this.signal=1.55; this.turn=delta;
    this.nudgeTime=0;this.nudge=0;
  }
  step(dt,keys,stopAt=this.route.length) {
    dt=clamp(dt,0,.08);
    if(!dt || this.s>=stopAt)return [];
    this.elapsed+=dt;
    this.signal=Math.max(0,this.signal-dt);
    this.guard=Math.max(0,this.guard-dt);
    this.nudgeTime=Math.max(0,this.nudgeTime-dt);
    const held=Number(!!keys.r)-Number(!!keys.l);
    // Held or short taps can still steer within a marked lane, even where
    // crossing the line is disallowed. Re-centre when the player lets go.
    const steer=held || (this.nudgeTime>0?this.nudge:0);
    const target=laneX(this.lane,this.lanes)+steer*.53;
    const step=(target-this.x)*(1-Math.exp(-6*dt));
    this.x+=clamp(step,-5.4*dt,5.4*dt);
    // Keep the departure lane clear while a player is learning the controls.
    if(this.s===0 && this.speed===0 && !this.cruise && !keys.gas)return [];
    const old=this.speed,oldS=this.s;
    if(keys.brake||keys.gas)this.cruise=false;
    let acceleration=keys.brake?-8:keys.gas?4.5-old*.015:-.48-old*.004;
    if(this.cruise) {
      let target=this.limit-4;
      const change=this.nextLimit;
      if(change && (change.s-this.s)/this.scale < old*old/66+15)target=Math.min(target,change.limit-4);
      acceleration=clamp((target-old)/2,-5,3.8);
    }
    let lead;
    for(const c of this.cars) {
      if(c.z<=0 || (lead && c.z>=lead.z))continue;
      if(c.lane===this.lane || Math.abs(laneX(c.lane,this.lanes)-this.x)<2.35)lead=c;
    }
    this.follow=false;
    if(lead) {
      const gap=Math.max(8,old*.58), safe=lead.pace*this.limit+(lead.z-gap)*1.1;
      if(this.cruise && safe<old+3) {
        acceleration=Math.min(acceleration,clamp((safe-old)/2,-6,3));
        this.follow=true;
      }
      if(lead.z<gap*.68 && old>lead.pace*this.limit) {
        acceleration=Math.min(acceleration,-7);this.guard=1;
      }
    }
    this.speed=clamp(old+acceleration*dt*3.6,0,168);
    let advance=Math.min((old+this.speed)*dt/7.2,(stopAt-oldS)/this.scale);
    const cap=this.limit;
    // Brake assistance has a hard clearance even on a long frame at top speed.
    if(lead) {
      const clearance=lead.z+lead.pace*cap/3.6*dt-(lead.truck?10:7);
      if(advance>clearance) {
        advance=Math.max(0,clearance);
        this.speed=Math.min(this.speed,lead.pace*cap);
        this.guard=1;
      }
    }
    for(const c of this.cars) {
      const next=c.z+c.pace*cap/3.6*dt-advance;
      // Queue behind a stopped driver outside the chase camera, without
      // stacking all the following vehicles at the same position.
      const behind=c.z<0 && Math.abs(laneX(c.lane,this.lanes)-this.x)<2.35;
      c.next=behind?Math.min(-32,next):next;
    }
    for(const c of this.cars) {
      if(c.z<0) {
        for(const ahead of this.cars) {
          if(ahead.lane===c.lane && ahead.z>c.z)c.next=Math.min(c.next,ahead.z-14);
        }
      }
    }
    for(const c of this.cars) {
      c.z=c.next;
      if(c.z< -75)c.z+=560;
      if(c.z>485)c.z-=560;
    }
    this.s=Math.min(stopAt,oldS+advance*this.scale);
    if(this.s>stopAt-1e-6)this.s=stopAt;
    if(Math.round(this.speed)<=this.limit)this.safe+=this.s-oldS;
    return inspect(this,oldS,this.s,old,this.speed);
  }
}
