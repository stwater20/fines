import * as T from 'three';
import { makeSkin, setIndicators, TAIL } from '../game/vehicles.js';
import { trim } from '../game/trim.js';
import { rearView } from './rearview.js';
import { tunnelKit } from './tunnel.js';
import { createTraffic } from './traffic.js';
import { createCabin } from './cabin.js';
import { weather, wetView } from './weather.js';
import { ENV } from '../game/env.js';
import { touchSize, TouchBudget } from '../game/quality.js';
import { surroundings, batch, contact, glints } from './scenery.js';
import { pavement, skyLight, THEMES } from './surface.js';
import { signs } from './signs.js';
import { clamp, point, LANE } from './drive.js';

// A moving window. Retain the measured heading changes and grade but soften
// their projection at 10x so a 100 m bend doesn't become a 10 m hairpin.
function alignment(line, route, scale) {
  const angle=m=>{
    m=clamp(m,line[0][0],line.at(-1)[0]);
    const [x,y]=point(line,m-110), [xx,yy]=point(line,m+110);
    return Math.atan2((xx-x)*.914,y-yy);
  };
  const frame=Array.from({length:107},()=>({}));
  return (trip,rear)=>{
    const m=trip.position, a=angle(m), sign=route.sign, z0=point(line,m)[2];
    trip.heading=a+(sign<0?Math.PI:0);
    let x=0, z=0;
    // Integrate both ways from the car so a curve in the mirror lines up.
    for(let k=0;k<=(rear?106:92);k++) {
      const i=k<=86?k:86-k;
      if(i===-1)x=z=0;
      const dist=i*5, u=m+dist*scale*sign;
      const delta=angle(u)-a;
      const yaw=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)) / Math.sqrt(scale),-.83,.83);
      const height=point(line,u)[2], y=z0==null||height==null?0:(height-z0)/scale;
      if(i){x+=Math.sin(yaw)*Math.sign(dist)*5;z+=Math.cos(yaw)*Math.sign(dist)*5;}
      const f=frame[i+20];
      f.x=x;f.y=y;f.z=z;f.yaw=yaw;
    }
    return d=>{
      const t=clamp(d/5+20,rear?0:14,105.999), k=Math.floor(t), f=t-k;
      const p=frame[k], q=frame[k+1];
      return {x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f,z:p.z+(q.z-p.z)*f,yaw:p.yaw+(q.yaw-p.yaw)*f};
    };
  };
}

export function createView(canvas,save) {
  const coarse=matchMedia('(pointer:coarse)').matches||innerWidth<800;
  const renderer=new T.WebGLRenderer({canvas,antialias:!coarse&&save.quality!=='low',powerPreference:'high-performance'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(52,1,.16,500);
  scene.fog=new T.Fog(0xc5dde4,67,380);
  const light=new T.HemisphereLight(0xfffaff,0xa0acbb,1.8),sun=new T.DirectionalLight(0xffe3bb,2.04);
  cam.layers.enable(1);
  sun.target.position.z=-20;
  scene.add(light,sun,sun.target);
  const shadows=!coarse&&save.quality!=='low';
  renderer.shadowMap.enabled=sun.castShadow=shadows;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-39,right:39,top:39,bottom:-39,near:1,far:255});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00035;sun.shadow.normalBias=.034;
  const hero=makeSkin('sakura',save.color??0xff4438);
  trim(hero,save);scene.add(hero);
  const block=batch(scene,new T.BoxGeometry(),3400);
  const flat=batch(scene,new T.BoxGeometry(),810,new T.MeshBasicMaterial());
  const shadow=contact(scene),glow=glints(scene);
  const rubber=batch(scene,new T.CylinderGeometry(.5,.5,1,12),84);
  const batches=[block,flat,shadow,rubber,glow];
  const box=block.add,lit=flat.add;
  const sky=skyLight(scene),road=pavement(scene),boards=signs(scene);
  const tunnel=tunnelKit(scene,batch,batches);
  const surround=surroundings(scene,box,lit,batches,block.beam);
  const drawTraffic=createTraffic(scene,shadow,glow), rain=weather(scene),mirror=wetView(renderer,scene);
  // Instanced road furniture, trees, buildings and the player cast onto
  // the same near-field depth map. Limit its cost on touch devices.
  if(shadows)scene.traverse(obj=>{
    if(obj.isInstancedMesh&&obj.material.isMeshLambertMaterial){
      obj.castShadow=obj.receiveShadow=true;
    }
  });
  const governor=new TouchBudget();
  let low=false,cabin,backGlass,cover=0,brakeDive=0,manual=save.quality==='low';
  let signature='',curve,route,scale,camX=0,yaw=0;
  function size(dt) {
    const tier=manual?0:coarse||canvas.clientWidth<800?governor.frame(dt*1000):1;
    low=tier===0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(signature===w+'/'+h+'/'+tier||!h)return;
    signature=w+'/'+h+'/'+tier;
    const dpr=coarse||w<800||!tier?touchSize(w,h,tier?1.15:.86):Math.min(1.5,Math.sqrt(2100000/(w*h)));
    renderer.setPixelRatio(Math.min(devicePixelRatio,dpr));
    renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.fov=cam.aspect<.76?68:52;cam.updateProjectionMatrix();
  }

  const tint=new T.Color();
  function draw(trip,line,dt,camera,period='day',braking=false) {
    const bonnet=camera!==0, driver=camera===1;
    size(dt);dt=clamp(dt,.001,.08);
    if(trip.route!==route||scale!==trip.scale) {
      route=trip.route;scale=trip.scale;curve=alignment(line,route,scale);cover=trip.tunnel?1:0;brakeDive=0;camX=trip.x;yaw=0;
    }
    const rear=driver&&!low&&canvas.clientWidth>=980&&canvas.clientHeight>=540;
    if(canvas.parentElement.classList.contains('has-mirror')!==rear)canvas.parentElement.classList.toggle('has-mirror',rear);
    const pos=curve(trip,rear),s=trip.s/scale,inside=trip.tunnel,theme=THEMES[period],w=trip.lanes*LANE/2;
    sky(period,trip.heading);
    cover+=((inside?1:0)-cover)*(1-Math.exp(-dt*6));
    const mix=(a,b)=>a+(b-a)*cover;
    scene.fog.color.set(theme.fog).lerp(tint.set(0x454f5a),cover);
    scene.fog.far=mix(theme.rain?230:low?260:390,205);scene.fog.near=mix(theme.rain?26:85,55);
    light.color.set(theme.ambient).lerp(tint.set(0xc8d9f4),cover);
    light.intensity=mix(theme.fill,1.34);
    sun.color.set(theme.sun).lerp(tint.set(0xcad5e9),cover);
    const azimuth=(period==='dusk'?4.26:5.45)-trip.heading;
    sun.position.set(88*Math.sin(azimuth),period==='dusk'?34:81,-20-88*Math.cos(azimuth));
    sun.intensity=mix(theme.key,.64);
    const cast=shadows&&!low&&theme.night<.6&&cover<.99;
    renderer.shadowMap.needsUpdate=cast;
    // A frozen shadow map must never stay on moving objects at night.
    if(!cast)sun.shadow.matrix.makeTranslation(10000,0,0);
    ENV.night.value=mix(theme.night,.82);ENV.time.value=trip.elapsed;
    ENV.wet.value=theme.rain?1-cover:0;
    ENV.sheen.value.set(theme.sky[1]).lerp(tint.set(0x7a878e),cover);
    for(const b of batches)b.begin();
    const mid=-w-1.35;
    const start=Math.floor((s-26)/5);
    for(let i=start-(rear?12:0);i<start+(inside&&low?52:low?64:85);i++){
      const d=i*5-s,p=pos(d),bore=route.tunnel(i*5*scale);
      const pitch=Math.atan((pos(d+2.5).y-pos(d-2.5).y)/5);
      const beam=(x,y,width,h,c,len=5.38)=>box(p,x,y,width,h,len,c,0,0,pitch);
      beam(mid,.49,.64,1.13,0xb3b5af);
      beam(mid,.9,.68,.16,0xc1c4bf);
      if(bore){
        tunnel(p,w,i,d,low);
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
    road(trip,pos,theme,braking,crossing,cast,rear);
    boards(trip,pos,box,lit);
    drawTraffic(trip,pos,theme,low,rain(trip,pos,low,ENV.wet.value),rear);
    const x=trip.x;
    const grade=Math.atan((pos(3).y-pos(-3).y)/6);
    const approach=1-Math.exp(-10*dt);
    yaw+=(trip.yaw-yaw)*(1-Math.exp(-22*dt));
    const lean=yaw*Math.min(trip.speed/95,1);
    hero.visible=!bonnet;hero.position.set(x,.035,0);
    hero.rotation.set(-grade,Math.PI-yaw,-lean*.2,'YXZ');
    for(const wheel of hero.userData.wheels||[]){
      wheel.rotation.x+=trip.speed/3.6*dt/(hero.userData.wheelRadius||.4);
      if(wheel.position.z>0)wheel.rotation.y=-trip.wheel*.32/(1+trip.speed*.022);
    }
    TAIL.color.setRGB(braking||trip.guard?3.8:1.35,.028,.016);
    setIndicators(hero,trip.signal>0&&trip.turn<0,trip.signal>0&&trip.turn>0,trip.elapsed%.66<.33);
    if(!bonnet)shadow.add(pos(0),x,.051,3.32,1,6.85,0xffffff,0,-yaw,grade);
    for(const b of batches)b.end();
    const tight=cam.aspect<.76;
    camX+=(x-camX)*(1-Math.exp(-4.7*dt));
    const velocity=clamp(trip.speed/150,0,1);
    const back=(tight?8.15:8.38)+velocity*.48;
    const fov=(tight?67:driver?62:51)+velocity*4;
    if(Math.abs(cam.fov-fov)>.03){cam.fov=fov;cam.updateProjectionMatrix();}
    brakeDive+=((braking&&trip.speed>2?.09:0)-brakeDive)*approach;
    cam.position.set(bonnet?x-(driver?.28:0):camX*.91,bonnet?(driver?1.27:1.07)-brakeDive:(tight?3.14:2.41)-back*grade,bonnet?(driver?.12:-1.88):back);
    const look=pos(27);
    cam.lookAt(look.x*.63+x*(bonnet?1:.8)+yaw*(bonnet?15:3),look.y+(driver?.32:bonnet?.24:tight?-1.51:cam.aspect>1.49?-.83:-.32)-brakeDive*4,-27);
    cam.rotateZ(lean*(driver?.11:.058));
    mirror(cam,grade,!low&&ENV.wet.value>.05);
    renderer.render(scene,cam);
    if(driver)(cabin??=createCabin(renderer,save)).draw(trip,dt,trip.wheel,ENV.night.value,cam.aspect,braking,ENV.wet.value);
    if(rear)(backGlass??=rearView(renderer,scene))(trip,grade,canvas);
  }
  return {draw,get manual(){return manual;},toggleQuality(){manual=!manual;},get low(){return low;}};
}
