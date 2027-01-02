import * as T from 'three';
import { makeSkin, setIndicators, TAIL } from '../game/vehicles.js';
import { trim } from '../game/trim.js';
import { sedan, fastback } from '../game/models.js';
import { Fleet, rgb } from '../game/fleet.js';
import { ENV } from '../game/env.js';
import { touchSize, TouchBudget } from '../game/quality.js';
import { surroundings, batch, contact, glints } from './scenery.js';
import { pavement, skyLight, THEMES } from './surface.js';
import { signs } from './signs.js';
import { clamp, point, LANE, laneX } from './drive.js';

// A moving window. Retain the measured heading changes and grade but soften
// their projection at 10x so a 100 m bend doesn't become a 10 m hairpin.
function alignment(line, route, scale) {
  const angle=m=>{
    m=clamp(m,line[0][0],line.at(-1)[0]);
    const [x,y]=point(line,m-110), [xx,yy]=point(line,m+110);
    return Math.atan2((xx-x)*.914,y-yy);
  };
  const frame=[];
  return trip=>{
    const m=trip.position, a=angle(m), sign=route.sign, z0=point(line,m)[2];
    trip.heading=a+(sign<0?Math.PI:0);
    let x=0, z=0;
    for(let i=-6;i<=86;i++) {
      const dist=i*5, u=m+dist*scale*sign;
      const delta=angle(u)-a;
      const yaw=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)) / Math.sqrt(scale),-.83,.83);
      const height=point(line,u)[2], y=z0==null||height==null?0:(height-z0)/scale;
      if(i>0){x+=Math.sin(yaw)*5;z+=Math.cos(yaw)*5;}
      frame[i+6]={x,y,z:i>0?z:dist,yaw:i>0?yaw:0};
    }
    return d=>{
      const t=clamp(d/5+6,0,91.999), k=Math.floor(t), f=t-k;
      const p=frame[k], q=frame[k+1];
      return {x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f,z:p.z+(q.z-p.z)*f,yaw:p.yaw+(q.yaw-p.yaw)*f};
    };
  };
}

const paint=[0xececea,0x78828d,0x163d67,0xb0b6b6,0xbe4036,0x474c55,0xffffef,0x36606d,0xf2ab32];
export function createView(canvas,save) {
  const coarse=matchMedia('(pointer:coarse)').matches||innerWidth<800;
  const renderer=new T.WebGLRenderer({canvas,antialias:!coarse&&save.quality!=='low',powerPreference:'high-performance'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(52,1,.16,500);
  scene.fog=new T.Fog(0xc5dde4,67,380);
  const light=new T.HemisphereLight(0xfffaff,0xa0acbb,1.8),sun=new T.DirectionalLight(0xffe3bb,2.04);
  sun.position.set(-65,94,50);scene.add(light,sun);
  const hero=makeSkin('sakura',save.color??0xff4438);
  trim(hero,save);scene.add(hero);
  const sedans=new Fleet(scene,{...sedan(),width:1},26);
  const fast=new Fleet(scene,{...fastback(),width:1},16);
  const block=batch(scene,new T.BoxGeometry(),2700);
  const flat=batch(scene,new T.BoxGeometry(),810,new T.MeshBasicMaterial());
  const shadow=contact(scene),glow=glints(scene);
  const rubber=batch(scene,new T.CylinderGeometry(.5,.5,1,12),84);
  const batches=[block,flat,shadow,rubber,glow];
  const box=block.add,lit=flat.add;
  const sky=skyLight(scene),road=pavement(scene),boards=signs(scene);
  const surround=surroundings(scene,box,lit,batches,block.beam);
  const governor=new TouchBudget();
  let low=false;
  let signature='',curve,route,scale,prevX=0,camX=0,steer=0;
  function size(dt) {
    const tier=save.quality==='low'?0:coarse?governor.frame(dt*1000):1;
    low=tier===0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(signature===w+'/'+h+'/'+tier||!h)return;
    signature=w+'/'+h+'/'+tier;
    const dpr=coarse||!tier?touchSize(w,h,tier?1.15:.86):Math.min(1.5,Math.sqrt(2100000/(w*h)));
    renderer.setPixelRatio(Math.min(devicePixelRatio,dpr));
    renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.fov=cam.aspect<.76?68:52;cam.updateProjectionMatrix();
  }

  // Cab, rear doors and wheels stay rigid on a bend.
  function freight(p,x,dir,index) {
    const at=dz=>({...p,x:p.x+Math.sin(p.yaw)*dir*dz,z:p.z+Math.cos(p.yaw)*dir*dz});
    const cab=paint[index%paint.length];
    box(at(2.86),x,1.59,2.27,2.1,1.94,cab);
    box(at(3),x,2.04,2.29,.84,1.78,0x243445);
    box(at(2.74),x,2.77,2.23,.42,1.72,cab);
    box(at(3.88),x,.97,1.81,.49,.08,0x30393e);
    box(at(-.11),x,.77,2.22,.56,7.9,0x2b3036);
    box(at(-1.12),x,2.25,2.46,2.62,5.86,0xe0e2e2);
    box(at(-1.12),x,1.33,2.48,.23,5.91,index%2?0x218990:0x375d8c);
    for(const side of [-1,1]) {
      for(const dz of [2.67,-1.91,-2.98]){
        rubber.add(at(dz),x+side*1.05,.47,.95,.33,.95,0x25292f,Math.PI/2);
        rubber.add(at(dz),x+side*1.22,.47,.53,.054,.53,0x90969a,Math.PI/2);
      }
      box(at(-4.11),x+side*.46,2.25,.05,2.54,.067,0x515860);
      box(at(-4.1),x+side*1.17,2.21,.08,2.61,.075,0x898b8a);
      box(at(-4.13),x+side*.59,1.02,1.17,.08,.055,0xc8452a);
      lit(at(-4.14),x+side*.91,.79,.37,.17,.09,0xff3f21);
      lit(at(3.93),x+side*.86,1.05,.36,.25,.07,0xfffada);
    }
    lit(at(-4.13),x,.68,.5,.19,.04,0xe0dbcc);
  }

  function draw(trip,line,dt,bonnet,period='day',braking=false) {
    size(dt);dt=clamp(dt,.001,.08);
    if(trip.route!==route||scale!==trip.scale) {
      route=trip.route;scale=trip.scale;curve=alignment(line,route,scale);prevX=camX=trip.x;steer=0;
    }
    const pos=curve(trip),s=trip.s/scale,inside=trip.tunnel,theme=THEMES[period],w=trip.lanes*LANE/2;
    sky(period,trip.heading);
    scene.fog.color.set(inside?0x4a5057:theme.fog);
    scene.fog.far=inside?205:low?260:390;scene.fog.near=inside?55:85;
    light.color.set(inside?0xc8d9f4:theme.ambient);
    light.intensity=inside?1.34:theme.fill;
    sun.color.set(inside?0xcad5e9:theme.sun);
    sun.position.y=period==='dusk'?31:94;sun.intensity=inside?.64:theme.key;
    ENV.night.value=inside?.82:theme.night;ENV.time.value=trip.elapsed;
    ENV.sheen.value.set(inside?0x7a878e:theme.sky[1]);
    for(const b of batches)b.begin();
    const mid=-w-1.35;
    const start=Math.floor((s-26)/5);
    for(let i=start;i<start+(inside&&low?52:low?64:85);i++){
      const d=i*5-s,p=pos(d),bore=route.tunnel(i*5*scale);
      const pitch=Math.atan((pos(d+2.5).y-pos(d-2.5).y)/5);
      const beam=(x,y,width,h,c,len=5.38)=>box(p,x,y,width,h,len,c,0,0,pitch);
      beam(mid,.49,.64,1.13,0xb3b5af);
      beam(mid,.9,.68,.16,0xc1c4bf);
      if(bore){
        const sideW=w+1.84;
        for(const dir of [-1,1]){
          const x=sideW*dir;
          beam(x,2.09,.54,4.45,0x899293,5.86);
          beam(x-dir*.21,1.45,.31,1.22,0xd6d9cc,5.64);
          beam(x-dir*.25,2.01,.31,.17,0xf1b52c);
          beam(x-dir*.23,2.19,.3,.094,0x37645c);
          box(p,x-dir*.63,5.25,.66,3,5.94,0x6a757f,dir*.53);
          box(p,x-dir*2.1,6.92,.72,2.71,5.94,0x4a5260,dir*1.1);
          beam(dir*(w-.56),6.31,.45,.2,0x212932);
          lit(p,dir*(w-.56),6.15,.26,.12,i%2===0?4.56:2.1,0xfff7d2,0,0,pitch);
          if(i%2===0){
            glow.add(p,dir*(w-.56),6.01,1.62,1.55,1,0xffd287);
            box(p,x-dir*.29,3.13,.13,1.85,.26,0x5b6567);
            lit(p,x-dir*.39,1.17,.13,.13,.34,0xffb02d);
          }
        }
        beam(0,7.38,2*w-.96,.58,0x353d49,5.84);
        beam(w+1.27,.46,.74,1.19,0x8f938f);
        if(i%12===0){
          box(p,w+1.41,1.96,.31,1.87,1.34,0xba3c23);
          lit(p,w+1.33,3.15,.24,.31,1.09,0x43f2ab);
          for(const dx of [-.69,.69]) {
            rubber.add(p,dx,6.57,1.05,3.35,1.05,0x9da9ac,0,0,Math.PI/2);
            rubber.add(p,dx,6.57,.81,3.38,.81,0x212b30,0,0,Math.PI/2);
          }
        }
      }else{
        // Steel W-beam outside, concrete and green anti-glare blades in the median.
        const x=w+2.29;
        for(const side of [x,-3*w-4.95]){
          beam(side,.63,.21,.29,0xa3acaf,5.6);
          beam(side,.83,.22,.09,0xb8bfbe,5.6);
          box(p,side,-.13,.17,1.87,.17,0x646e77);
        }
        if(d<(low?68:155))for(let j=-2;j<=2;j++)box(pos(d+j),mid,1.39,.25,.91,.18,0x1e6249);
        else beam(mid,1.39,.23,.9,0x347856);
        if(i%8===0){
          for(const x of [mid,w+2.56]){
            box(p,x,4.69,.135,9.8,.15,0x65737a);
            for(const dir of x===mid?[-1,1]:[-1]){
              box(p,x+dir*.48,10.01,.105,1.46,.12,0x656f75,-dir*.79);
              box(p,x+dir*1.65,10.55,1.55,.105,.12,0x646f73);
              box(p,x+dir*2.56,10.47,1.21,.2,.42,0x404a4f);
              if(theme.night){
                lit(p,x+dir*2.56,10.34,1.13,.102,.38,0xffe6b6);
                glow.add(pos(d-.32),x+dir*2.56,10.28,theme.night*3,theme.night*2.6,1,0xffdda0);
              }
            }
          }
        }
        if(i%2===0)lit(p,x-.17,.83,.1,.16,.22,0xfffee3);
      }
      if(i%2===0)lit(p,mid+.338,.74,.077,.14,.21,0xffb32d);
    }
    const crossing=surround(trip,pos,theme,low);
    road(trip,pos,theme,braking,crossing);
    boards(trip,pos,box,lit);
    fast.begin();sedans.begin();
    const vehicle=(d,x,dir,index,truck)=>{
      const p=pos(d);
      const pitch=Math.atan((pos(d+2).y-pos(d-2).y)*.25);
      const lights=theme.night||route.tunnel(trip.s+d*scale);
      if(truck)freight(p,x,dir,index);
      else{
        const fleet=index%3?sedans:fast;
        const y=dir>0?Math.PI-p.yaw:-p.yaw;
        fleet.put(p.x+Math.cos(p.yaw)*x,p.y,-p.z+Math.sin(p.yaw)*x,y,
          {c1:rgb(paint[index%paint.length]),lamp:lights?[2.7,1.18,0,0]:[.58,.35,0,0],pitch:-pitch*dir});
      }
      if(lights||dir<0)for(const side of [-1,1]){
        const spot=pos(d-(truck?4.23:2.36));
        const size=(dir>0?.78:lights?1.44:.65)+Math.max(0,d)*.008;
        glow.add(spot,x+side*(truck?.91:.76),truck?(dir>0?.8:1.05):.78,size,size*.8,1,dir>0?0xe32c15:0xfff5d3);
      }
      shadow.add(p,x,.055,truck?3.88:3.18,1,truck?11:6.51,0xffffff,0,0,pitch);
    };
    for(const c of trip.cars)if(c.z>=-8&&c.z<(low?155:300))vehicle(c.z,laneX(c.lane,trip.lanes),1,c.color,c.truck);
    for(let i=0;i<(low?7:11);i++){
      const d=334-((s+trip.elapsed*23+(i*151)%370)%370);
      if(d< -4||d>(low?150:320)||route.tunnel(trip.s+d*scale))continue;
      vehicle(d,2*mid-laneX(i%trip.lanes,trip.lanes),-1,i+3,i===trip.lanes-1||i===trip.lanes*2-1);
    }
    fast.end();sedans.end();
    const x=trip.x;
    const grade=Math.atan((pos(3).y-pos(-3).y)/6);
    const approach=1-Math.exp(-10*dt);
    steer+=(clamp((x-prevX)/dt*.031,-.148,.148)-steer)*approach;
    hero.visible=!bonnet;hero.position.set(x,.035,0);
    hero.rotation.set(-grade,Math.PI-steer,-steer*.32,'YXZ');prevX=x;
    for(const wheel of hero.userData.wheels||[])wheel.rotation.x+=trip.speed/3.6*dt/(hero.userData.wheelRadius||.4);
    TAIL.color.setRGB(braking||trip.guard?3.8:1.35,.028,.016);
    setIndicators(hero,trip.signal>0&&trip.turn<0,trip.signal>0&&trip.turn>0,trip.elapsed%.66<.33);
    if(!bonnet)shadow.add(pos(0),x,.051,3.32,1,6.85,0xffffff,0,0,grade);
    for(const b of batches)b.end();
    const tight=cam.aspect<.76;
    camX+=(x-camX)*(1-Math.exp(-4.7*dt));
    const back=tight?8.85:9.67;
    cam.position.set(bonnet?x:camX*.91,bonnet?1.43:(tight?3.19:2.52)-back*grade,bonnet?-.66:back);
    const look=pos(27);
    cam.lookAt(look.x*.63+x*.73+steer*(bonnet?11:3),look.y+(bonnet?.48:tight?-1.51:cam.aspect>1.49?-.72:-.24),-27);
    renderer.render(scene,cam);
  }
  return {draw};
}
