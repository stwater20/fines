import * as T from 'three';
import { makeSkin, setIndicators } from '../game/vehicles.js';
import { trim } from '../game/trim.js';
import { sedan, fastback } from '../game/models.js';
import { Fleet, rgb } from '../game/fleet.js';
import { ENV } from '../game/env.js';
import { touchSize, TouchBudget } from '../game/quality.js';
import { clamp, point, km, nameOf } from './drive.js';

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

function batch(scene,geo,max,lit=true) {
  const mat=lit ? new T.MeshLambertMaterial({flatShading:true}) : new T.MeshBasicMaterial();
  const mesh=new T.InstancedMesh(geo,mat,max);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  const dummy=new T.Object3D(), color=new T.Color();
  scene.add(mesh);
  mesh.count=0;
  return {
    add(p,x,y,w,h,d,c,roll=0) {
      const i=mesh.count++;
      dummy.position.set(p.x+Math.cos(p.yaw)*x,p.y+y,-p.z+Math.sin(p.yaw)*x);
      dummy.rotation.set(0,-p.yaw,roll,'YXZ');
      dummy.scale.set(w,h,d);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,color.set(c));
    },
    begin(){mesh.count=0;},
    end(){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
  };
}
function backdrop(scene) {
  const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=750;
  const ctx=canvas.getContext('2d'), sky=ctx.createLinearGradient(0,0,0,450);
  sky.addColorStop(0,'#398fd8');sky.addColorStop(.66,'#a1d4f1');sky.addColorStop(1,'#fbead3');
  ctx.fillStyle=sky;ctx.fillRect(0,0,1400,750);
  for(let i=0;i<14;i++) {
    ctx.fillStyle='#ffffff85';
    ctx.beginPath();
    for(let j=0;j<10;j++) {
      const x=((i*371)%1630)-120+j*23, y=98+(i*173)%194;
      ctx.moveTo(x,y);ctx.ellipse(x,y,52,9+Math.abs(Math.sin(j*.57+i))*20,0,0,7);
    }
    ctx.fill();
  }
  for(let i=0;i<4;i++){
    ctx.fillStyle=['#8db4cc','#7199b1','#537f8f','#49766e'][i];
    ctx.beginPath();ctx.moveTo(0,750);
    for(let x=0;x<=1400;x+=6)ctx.lineTo(x,320+i*30+39*Math.sin(.008*x+i*4)+14*Math.sin(x*.035+i)+6*Math.cos(x*.096));
    ctx.lineTo(1400,750);ctx.fill();
  }
  scene.background=new T.CanvasTexture(canvas);
  scene.background.colorSpace=T.SRGBColorSpace;
}
function panel(scene,w,h) {
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=192;
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));
  scene.add(mesh);
  const g=canvas.getContext('2d');
  let key='';
  return function show(p,x,y,text,sub,green=true) {
    mesh.visible=!!p;
    if(!p)return;
    mesh.position.set(p.x+Math.cos(p.yaw)*x,p.y+y,-p.z+Math.sin(p.yaw)*x);
    mesh.rotation.y=-p.yaw;
    if(key===text+sub)return;
    key=text+sub;
    g.fillStyle=green?'#03623e':'#17559a';g.fillRect(0,0,640,192);
    g.lineWidth=5;g.strokeStyle='#fff';g.strokeRect(7,7,626,178);
    g.fillStyle='white';g.textAlign='center';
    g.font='900 79px sans-serif';g.fillText(text,320,94,575);
    g.font='700 49px sans-serif';g.fillText(sub,320,158,570);
    tex.needsUpdate=true;
  };
}

const paint=[0xc7e4e8,0xeca747,0x1762a1,0xedece6,0xc15449,0x7d8793,0x92afc2];
export function createView(canvas,save) {
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.2,455);
  backdrop(scene);
  scene.fog=new T.Fog(0xc5dde4,67,380);
  const light=new T.HemisphereLight(0xfffaff,0xaebbd2,1.8),sun=new T.DirectionalLight(0xffe3bb,2.04);
  sun.position.set(-65,94,50);scene.add(light,sun);
  const hero=makeSkin('sakura',save.color??0xff4438);
  trim(hero,save);scene.add(hero);
  const sedans=new Fleet(scene,{...sedan(),width:1},14);
  const fast=new Fleet(scene,{...fastback(),width:1},10);
  const block=batch(scene,new T.BoxGeometry(),2000);
  const flat=batch(scene,new T.BoxGeometry(),1800,false);
  const leaf=batch(scene,new T.IcosahedronGeometry(.5),320);
  const shadow=batch(scene,new T.CylinderGeometry(.5,.5,1,12),24,false);
  const batches=[block,flat,leaf,shadow];
  const guide=panel(scene,9,2.7), marker=panel(scene,2.65,.8), portal=panel(scene,6,1.8);
  const coarse=matchMedia('(pointer:coarse)').matches||innerWidth<800;
  const governor=new TouchBudget();
  let signature='',curve,route,scale,prevX=0;
  function size(dt) {
    const tier=save.quality==='low'?0:coarse?governor.frame(dt*1000):1;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(signature===w+'/'+h+'/'+tier||!h)return;
    signature=w+'/'+h+'/'+tier;
    const dpr=coarse||!tier?touchSize(w,h,tier?1.08:.82):Math.min(1.5,Math.sqrt(2100000/(w*h)));
    renderer.setPixelRatio(Math.min(devicePixelRatio,dpr));
    renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.fov=cam.aspect<.76?71:57;cam.updateProjectionMatrix();
  }
  const at=(p,x)=>[p.x+Math.cos(p.yaw)*x,p.y,-p.z+Math.sin(p.yaw)*x];
  function draw(trip,line,dt,bonnet) {
    size(dt);
    if(trip.route!==route||scale!==trip.scale) {
      route=trip.route;scale=trip.scale;curve=alignment(line,route,scale);prevX=trip.x;
    }
    const pos=curve(trip),s=trip.s/scale;
    const inside=trip.tunnel;
    scene.fog.color.set(inside?0x39404a:0xc5dde4);
    scene.fog.far=inside?168:380;scene.fog.near=inside?38:67;
    light.intensity=inside?.9:1.8;sun.intensity=inside?.45:2.04;
    ENV.night.value=inside?.75:0;
    for(const b of batches)b.begin();
    const box=block.add, paintBox=flat.add;
    // Overlap the curved deck and cover the tiny wedges between panels.
    for(let i=-5;i<80;i++){
      const d=i*5-s%5,p=pos(d),inBore=route.tunnel(trip.s+d*scale);
      paintBox(p,0,-.18,11,.3,5.64,inBore?0x41444c:0x545966);
      paintBox(p,-3.74,.002,.16,.018,5.16,0xffd456);
      paintBox(p,3.74,.002,.17,.018,5.16,0xfff8ed);
      for(const x of [-4.73,5.12]){
        box(p,x,.49,.45,1,5.42,inBore?0x777f82:0xb4b5b5);
        box(p,x,1.05,.48,.2,5.41,0xe0dcd1);
      }
      if(inBore) {
        for(const side of [-1,1]) {
          box(p,side*5.45,3.6,.45,7.5,5.7,0x7e898f);
          box(p,side*4.81,6.45,.32,3.4,5.7,0x4b505a,side*.61);
          paintBox(p,side*5.2,1.56,.18,.27,5.7,0xffba36);
          paintBox(p,side*5.2,2,.18,.45,5.7,0xe5e9db);
        }
        box(p,0,7.65,9.1,.5,5.72,0x323544);
      } else {
        if(route.r.id!=='1h')paintBox(p,0,-1.5,66,.24,9,0x77945d);
        paintBox(p,-10.3,-.22,10.6,.31,5.8,0x5a5c63);
      }
    }
    const start=Math.floor((s-24)/10);
    for(let k=start;k<start+40;k++){
      const d=k*10-s,p=pos(d), tunnel=route.tunnel(k*10*scale);
      paintBox(p,0,.01,.16,.022,tunnel?10.3:4.3,0xf7f3db);
      paintBox(p,-4.485,.82,.065,.16,.32,0xffbd3c);
      paintBox(p,4.86,.82,.065,.16,.32,0xfffbe6);
      if(tunnel) {
        for(const side of [-1,1]) {
          box(p,side*5.19,3.83,.2,3.2,.3,0x606970);
          paintBox(p,side*5.04,2.8,.12,.22,.38,0xfff3b2);
        }
        for(const x of [-3.3,3.3]){
          paintBox(p,x,6.99,.36,.15,5.4,0xfffbe7);
          paintBox(p,x,6.8,.59,.03,5.4,0xffdc8a);
        }
        if(k%5===0) {
          paintBox(p,5.11,1.7,.24,1.15,.82,0xb84833);
          paintBox(p,5,2.7,.21,.22,.32,0xff7747);
        }
        continue;
      }
      paintBox(p,-10.3,.005,.16,.01,4,0xfffbf2);
      if(k%3===0) {
        box(p,5.5,4,.16,8,.16,0x8a939d);
        box(p,4.54,8,.17,2.2,.16,0x8a939d,1.34);
        box(p,3.12,8.2,1.2,.25,.47,0x424650);
      }
      for(const side of [-1,1]){
        const seed=Math.abs(Math.sin(k*.821+side*37)),x=side*(side>0?9:18);
        if(route.r.id!=='1h'){
          box(p,x,1,.5,4,.5,0x70523c);
          leaf.add(p,x,3+seed,6,6+4*seed,6,k%3?0x468456:0x7ea74a);
          leaf.add(p,x+side*5,1,12,7,13,0x577f46);
        }
        const urban=route.r.id==='1h'||(route.r.id==='1' && (trip.position<35000||trip.position>350000));
        if(urban||seed<.32){
          const y=6+seed*26;
          box(p,x+side*19,y/2-5,11,y+10,9,k%2?0xadc1cb:0xd5cbbc);
          for(let n=1;n<y;n+=3)box(p,x+side*19,n,11.15,1.4,9.2,0x557389);
        } else leaf.add(p,x+side*58,-3,86,23+seed*44,44,0x588566);
      }
    }
    // Portal anchored to the directional entrance, including reverse journeys.
    portal(null);
    let nearest=240;
    for(const [dir,from,to,label] of route.r.tunnels) {
      if(dir!==route.dir)continue;
      const d=(route.along(route.sign>0?from:to)-trip.s)/scale;
      if(d< -16||d>240)continue;
      const p=pos(d);
      for(const side of [-1,1]) {
        leaf.add(p,side*20,3,29,39,24,0x487447);
        box(p,side*13.5,5,15,12,4.6,0x627d55);
        box(p,side*6.39,3.8,2.2,7.8,5,0xbabaae);
        for(let n=0;n<6;n++)paintBox(p,side*5.94,.4+n*.59,1.05,.59,5.12,n%2?0x252934:0xffc63d);
      }
      leaf.add(p,0,18,53,22,18,0x3e6849);
      box(p,0,11,27,6,4.5,0x456b49);
      box(p,0,8.6,15,2.4,5,0xd5d4cc);
      if(d>0 && d<nearest) {
        nearest=d;
        portal(pos(d-2.65),0,8.62,label+'隧道',route.dir+'向    '+((to-from)/1000).toFixed(2)+' km',false);
      }
    }
    // Draw one overhead facility board in the forward window.
    const next=trip.next, range=next?(next.s-trip.s)/scale:Infinity;
    if(range<240 && range>1) {
      const p=pos(range);
      guide(p,0,5.35,next.label.split('・')[0].replace('交流道',''),nameOf(route.r)+'   '+route.dir+'向   '+next.number+'K');
      for(const x of [-4.62,4.85])box(p,x,3.1,.16,6.3,.23,0xcbcfd0);
      box(p,0,6.5,9.7,.16,.24,0xd7ddd9);
    } else guide(null);
    const spacing=Math.max(100,100*scale),m=(Math.floor(trip.position/spacing*route.sign)+1)*route.sign*spacing;
    const a=(m-trip.position)*route.sign/scale;
    if(m>=route.r.first && m<=route.r.last) {
      const p=pos(a);marker(p,4.13,2.15,km(m),route.dir+'向',false);
      box(p,4.4,1.2,.1,1.9,.1,0xe2e1d2);
    }else marker(null);
    for(const c of route.cameras) {
      const d=(c.s-trip.s)/scale;
      if(d< -14 || d>210)continue;
      const p=pos(d);
      box(p,4.39,1.65,.14,3.3,.15,0x8a969a);
      box(p,4.39,3.11,.76,1.08,.76,0xffb334);
      paintBox(p,4.39,3.19,.53,.47,.79,0x1c2932);
      paintBox(p,4.39,3.2,.22,.22,.81,0x5d8aa2);
    }
    fast.begin();sedans.begin();
    const vehicle=(p,x,h,index)=>{
      const [xx,y,z]=at(p,x), fleet=index%3?sedans:fast;
      fleet.put(xx,y,z,h,{c1:rgb(paint[index%paint.length]),lamp:inside?[1.8,.76,0,0]:[.88,.57,0,0]});
      shadow.add(p,x,.014,2.4,.012,4.9,0x30343b);
    };
    for(const c of trip.cars) if(c.z>=-9&&c.z<230) {
      const p=pos(c.z);vehicle(p,c.lane*3.6-1.8,Math.PI-p.yaw,c.color);
    }
    for(let i=0;i<5;i++) {
      const d=270-((s+trip.elapsed*23+i*61)%294);
      if(d<0||route.tunnel(trip.s+d*scale))continue;
      const p=pos(d);vehicle(p,-7.5-i%2*3.6,-p.yaw,i+3);
    }
    fast.end();sedans.end();
    const x=trip.x;
    hero.visible=!bonnet;
    hero.position.set(x,.025,0);
    const steer=clamp((x-prevX)/Math.max(dt,.001)*.017,-.092,.092);
    hero.rotation.set(0,Math.PI-steer,-steer*.36,'YXZ');prevX=x;
    for(const w of hero.userData.wheels||[])w.rotation.x+=trip.speed/3.6*dt/.39;
    setIndicators(hero,trip.signal>0&&!trip.lane,trip.signal>0&&trip.lane,trip.elapsed%.66<.33);
    if(!bonnet)shadow.add(pos(0),x,.019,2.68,.02,5.28,0x292e38);
    for(const b of batches)b.end();
    const tight=cam.aspect<.76;
    cam.position.set(bonnet?x:x*.82,bonnet?1.49:tight?3.55:3.15,bonnet?-.78:tight?8.3:7.5);
    const look=pos(21);
    cam.lookAt(look.x*.58+x*.65,look.y+(bonnet?.43:tight?-1:cam.aspect>1.5?-.55:.28),-21);
    renderer.render(scene,cam);
  }
  return {draw};
}
