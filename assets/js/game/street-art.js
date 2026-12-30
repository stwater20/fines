import * as T from 'three';
import { canvasTex, toon } from './toon.js';
import { bakeGroup } from './fleet.js';
import { makePed, makeWalker, animateWalker } from './people.js';
import { makeSkin } from './vehicles.js';
import { PLACES, lengthTo } from './street-data.js';

const steel=0x233143, ivory=0xf6f1d9, amber=0xffbf28;
function block(g,col,x,y,z,w,h,d) {
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),toon(col));
  o.position.set(x,y,z);g.add(o);return o;
}
function label(g,name,hue,x,y,z,w,h,dark='#101926') {
  const map=canvasTex(512,144,(c,width,height)=>{
    c.fillStyle=hue;c.fillRect(0,0,width,height);
    c.fillStyle=dark; c.font='900 90px "Noto Sans TC",sans-serif'; c.textAlign='center';
    c.fillText(name,256,103,463);c.fillRect(15,128,482,4);
  });
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
  o.userData.localSign=true;o.position.set(x,y,z);g.add(o);return o;
}
function lantern(g,x,y,z) {
  const o=new T.Mesh(new T.SphereGeometry(.27,10,7),toon(0xf83d2d));o.scale.y=1.26;o.position.set(x,y,z);g.add(o);
  for (const s of [-1,1]) block(g,amber,x,y+s*.308,z,.24,.09,.24);
  block(g,amber,x,y-.44,z,.034,.24,.034);
}
export function cityStops(scene,world) {
  const groups=[];
  for (const q of PLACES.filter(v=>v.face)) {
    const g=new T.Group(), hue=new T.Color(q.hue).getHex();
    g.position.set(q.x,0,q.z); g.rotation.y=q.face<0?Math.PI:0;
    block(g,steel,0,.28,0,1.6,.18,.72);
    block(g,steel,0,1.94,0,.14,3.5,.16);
    block(g,steel,0,3.55,0,3.37,1.02,.26);
    label(g,q.name,q.hue,0,3.55,.14,3.22,.88);
    for (const s of [-1,1]) block(g,hue,s*1.45,3.02,0,.28,.075,.31);
    if (['fuel','wash','shop','lot'].includes(q.id)){
      block(g,hue,0,1.15,0,1.25,1.75,.7);
      block(g,steel,0,1.52,.36,1.13,.76,.04);
      label(g,q.id==='lot'?'B1  P':q.id==='fuel'?'95   98':q.sign,'#152537',0,1.52,.4,1.04,.55,q.hue);
      for(let i=-1;i<=1;i++)block(g,ivory,i*.31,.95,.38,.19,.12,.07);
      if(q.id==='fuel') {
        block(g,hue,0,4,-.3,7.4,.35,3.8);
        block(g,ivory,0,3.76,-.3,7.2,.14,3.55);
        for (let s of [-1,1]) {
          const hose=new T.CatmullRomCurve3([new T.Vector3(.6*s,.83,0),new T.Vector3(s,.54,0),new T.Vector3(.75*s,1.56,0)]);
          g.add(new T.Mesh(new T.TubeGeometry(hose,16,.054,6),toon(steel)));
        }
      }
    }
    if(q.id==='fest'){
      for(let i=-5;i<=5;i++){
        block(g,steel,i*1.6,4+Math.abs(i)*.11,0,1.7,.045,.045);
        lantern(g,i*1.6,3.62+Math.abs(i)*.11,0);
      }
      for (const i of [-7,-5,5,7]) {
        block(g,amber,i,1.8,0,.045,3.6,.045);
        block(g,0xb93224,i+.28,2.28,0,.54,2.1,.06);
        for(let k=0;k<3;k++) block(g,amber,i+.29,1.79+k*.48,.04,.23,.23,.02).rotation.z=.78;
      }
    }
    bakeGroup(g);
    const ring=new T.Mesh(new T.RingGeometry(1.38,1.55,42),new T.MeshBasicMaterial({color:hue,side:T.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.set(0,.09,4.05);g.add(ring);
    scene.add(g); groups.push([q,g]);
  }
  const festival=PLACES.find(q=>q.id==='fest');
  const parade=Array.from({length:4},(_,i)=>{
    const p=makePed({cloth:[0xbe3025,0xffbf27][i%2],variant:i,player:true});
    const flag=new T.Group();block(flag,amber,.32,1.62,0,.03,2.38,.03);
    block(flag,i%2?amber:0xe14b2c,.32,2.42,-.26,.04,.76,.52);p.add(flag);
    scene.add(p);return p;
  });
  const trap=new T.Group();
  for (let i=-1;i<=1;i++) {
    const leg=block(trap,steel,0,.8,0,.055,1.28,.055);
    leg.rotation.order='YXZ';leg.rotation.y=i*2.094;leg.rotation.x=.35;
    leg.position.set(-.21*Math.sin(leg.rotation.y),.81,-.21*Math.cos(leg.rotation.y));
  }
  block(trap,amber,0,1.6,0,.54,.41,.42);
  block(trap,steel,0,1.6,.22,.44,.31,.03);
  label(trap,'測速','#ffda47',0,2.11,0,1.1,.43);
  block(trap,steel,0,2,0,.04,.5,.04);
  bakeGroup(trap);scene.add(trap);
  const point={x:-110,z:7.4,mobile:true};world.cameras.push(point);
  const spots=[[-110,7.4],[38,-92.6],[-35,192.6],[139,-192.6]];
  return (p,t,dt,calm)=>{
    for (const [q,g] of groups) g.visible=lengthTo(q,p)<120;
    [point.x,point.z]=spots[Math.floor(t/105)%spots.length];
    trap.position.set(point.x,.03,point.z);trap.rotation.y=-1.1;
    trap.visible=lengthTo(point,p)<105;
    parade.forEach((o,i)=>{
      o.visible=lengthTo(p,festival)<65;
      if(!o.visible)return;
      const a=(calm?0:t*.22)+i*.32;
      o.position.set(festival.x+Math.sin(a)*6,.2,festival.z+4+Math.cos(a)*1.45);
      o.rotation.y=Math.atan2(Math.cos(a)*6,-Math.sin(a)*1.45);
      animateWalker(o,calm?0:dt,dt,false,calm);
    });
  };
}

// Small private spaces use the same WebGL context as the street. Only render the active room.
export function buildRoom(place,driver) {
  const lot=place.id==='lot', market=place.id==='market', station=place.id==='station';
  const scene=new T.Scene(), shell=new T.Group(), camera=new T.OrthographicCamera();
  const w=lot?16:10,d=lot?22:11, hue=new T.Color(place.hue).getHex();
  scene.background=new T.Color(lot?0x161d30:market?0x2b1726:0x172231);
  scene.add(new T.HemisphereLight(0xfff9ed,0xa3bddd,2),shell);
  const sun=new T.DirectionalLight(0xffe9ce,2);sun.position.set(-4,6,4);scene.add(sun);
  block(shell,lot?0x4e5865:market?0x836857:0xd6dbd9,0,-.14,0,w,.28,d);
  block(shell,lot?0x86919a:ivory,0,2,-d/2,w,4,.21);
  for(const s of [-1,1]) {
    block(shell,steel,s*w/2,.55,0,.2,1.1,d);
    block(shell,hue,s*w/2,1.1,0,.24,.12,d);
  }
  block(shell,hue,0,1.22,-d/2+.13,w,.31,.08);
  label(shell,lot?'B1   /   01':place.name,place.hue,0,2.97,-d/2+.17,lot?5:4.6,1.24);
  let model;
  const occupied=[];
  if (lot) {
    for(const x of [-6,0,6]){
      for (const s of [-1,1]) block(shell,x?ivory:amber,x+s*1.68,.014,-5,.11,.024,6.7);
      block(shell,x?ivory:amber,x,.016,-8.33,3.41,.02,.13);
      if(x) {
        const car=makeSkin('sakura',x<0?0x655dbd:0x45a7bf);car.position.set(x,0,-5.3); scene.add(car);occupied.push(car);
      }
    }
    for(let j=0;j<3;j++)for(let s of [-1,1])
      block(shell,amber,s*.45,.02,2.7-j*1.15,.18,.026,1.29).rotation.y=s*.86;
    for(const x of [-3,3]) {
      block(shell,0x909eaa,x,1.7,-7,.75,3.4,.75);
      for(let i=0;i<4;i++)block(shell,i%2?steel:amber,x,.25+i*.33,-7,.78,.31,.78);
    }
    block(shell,hue,4,1,5,1.25,2,1.2);label(shell,'繳費','#141927',4,1.62,5.63,1.18,.64,place.hue);
    model=driver;
  } else {
    for(let i=-4;i<=4;i++) {
      block(shell,0x686773,i,.006,0,.012,.01,d);
      block(shell,0x686773,0,.006,i,w,.01,.012);
    }
    for(let i=-1;i<=1;i++) {
      const x=i*3.2;
      block(shell,steel,x,.54,-2.7,2.91,1.08,1.08);
      block(shell,hue,x,1.12,-2.7,3.09,.13,1.23);
      block(shell,ivory,x,.79,-2.14,2.68,.18,.028);
      if(market) {
        block(shell,i===1?amber:0xb53b36,x,2.81,-4.7,3.14,.21,.8);
        label(shell,['蚵仔煎','珍珠奶茶','地瓜球'][i+1],'#912f2b',x,2.51,-4.28,2.3,.6,'#ffdf8e');
        for(const s of [-1,1])lantern(shell,x+s*1.32,2.33,-4.12);
        for(let j=0;j<4;j++)block(shell,amber,x-.9+j*.55,1.29,-2.45,.39,.19,.41);
      } else {
        block(shell,0x172837,x,1.57,-2.68,.85,.63,.16);
        block(shell,0x85cbd3,x,1.58,-2.58,.75,.49,.02);
      }
      const staff=makePed({cloth:station?0x233f68:[0x27a17e,0xffcb3e,0xdb7545][i+1],variant:i+2,officer:station});
      staff.position.set(x,0,-3.67);scene.add(staff);occupied.push(staff);
    }
    for (const s of [-1,1]) {
      for(const z of [0,3.1]){
        block(shell,steel,s*3.84,.42,z,1.94,.84,1.9);
        if(station) {block(shell,0x407e9c,s*3.84,1.17,z-.75,2,.85,.25);continue;}
        for(let j=0;j<3;j++) {
          block(shell,ivory,s*3.84,.91+.42*j,z,2,.065,1.98);
          for(let i=0;i<6;i++) block(shell,[0xd85842,0x549bb3,0xfabb39,0x56ab8d][(i+j)%4],s*3.84+(i-2.5)*.29,1.1+.42*j,z+.66,.23,.31,.36);
        }
      }
    }
    model=makeWalker(false);
  }
  bakeGroup(shell);
  const actor=new T.Group();scene.add(actor);
  const original=model.parent, position=model.position.clone(), rotation=model.rotation.clone();
  model.position.set(0,0,0); model.rotation.set(0,0,0);actor.add(model);
  actor.position.z=lot?6:3.8;actor.rotation.y=Math.PI;
  const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x131826,transparent:true,opacity:.33}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.055;shadow.scale.set(lot?1.4:.52,lot?2.5:.43,1);actor.add(shadow);
  let auto=false,index=1;
  return {
    target(i){ auto=true; index=i; },
    get near(){return lot?Math.abs(actor.position.x)<.63 && Math.abs(actor.position.z+5)<.95 && Math.abs(Math.cos(actor.rotation.y))>.95:actor.position.z<-.46;},
    get counter(){return Math.max(0,Math.min(2,Math.round(actor.position.x/2)+1));},
    frame(renderer,dt,k) {
      const p=actor.position;
      let dx=+k.right-+k.left,dz=+k.down-+k.up;
      if(dx||dz)auto=false;
      let step=dt*(lot?4.8:3.5);
      if(auto) {
        const x=lot?0:(index-1)*2, z=lot?-5:-1.18;
        dx=Math.max(-1,Math.min(1,(x-p.x)*3));dz=Math.max(-1,Math.min(1,(z-p.z)*3));
      }
      if(lot) {
        if (auto) {
          p.x+=dx*step; p.z+=dz*step; actor.rotation.y=Math.PI;
        } else {
          actor.rotation.y-=dx*dt*1.45;
          p.x-=Math.sin(actor.rotation.y)*step*dz;
          p.z-=Math.cos(actor.rotation.y)*step*dz;
        }
        p.x=T.MathUtils.clamp(p.x,p.z<-1?-1: -2.15,p.z<-1?1:2.15);p.z=T.MathUtils.clamp(p.z,-6,8);
        for (const wheel of model.userData.wheels||[]) wheel.rotation.x+=dz*step/.44;
      } else {
        if(dx||dz) actor.rotation.y=Math.atan2(dx,dz);
        p.x=T.MathUtils.clamp(p.x+dx*step,-2.55,2.55);p.z=T.MathUtils.clamp(p.z+dz*step,-1.56,4.7);
        animateWalker(model,Math.hypot(dx,dz)*step,dt,false,false);
      }
      const aspect=innerWidth/innerHeight, h=Math.max(lot?24:12.8,(w+1.3)/aspect)/2;
      Object.assign(camera,{left:-h*aspect,right:h*aspect,top:h,bottom:-h,near:.1,far:100});
      camera.position.set(0,lot?24:15,lot?13:14); camera.lookAt(0,.6,0); camera.updateProjectionMatrix();
      renderer.setRenderTarget(null); renderer.render(scene,camera);
    },
    close(){
      if(original){original.add(model);model.position.copy(position);model.rotation.copy(rotation);}
      shadow.geometry.dispose();shadow.material.dispose();
      scene.traverse(o=>{
        if(o.geometry?.type==='BufferGeometry') o.geometry.dispose();
        if(o.material?.map && o.parent===shell){o.material.map.dispose();o.material.dispose();}
      });
    }
  };
}
