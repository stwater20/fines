import * as T from 'three';
import { rng } from '../game/kit.js';
import { ENV } from '../game/env.js';
import { LANE } from './drive.js';

// Reuse a handful of textured batches for the entire journey.
export function batch(scene,geo,max,mat=new T.MeshLambertMaterial()) {
  const mesh=new T.InstancedMesh(geo,mat,max);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  const dummy=new T.Object3D(), color=new T.Color();
  scene.add(mesh);
  mesh.count=0;
  return {
    add(p,x,y,w,h,d,c,roll=0,spin=0,pitch=0) {
      if(mesh.count>=max)return;
      const i=mesh.count++;
      dummy.position.set(p.x+Math.cos(p.yaw)*x,p.y+y,-p.z+Math.sin(p.yaw)*x);
      dummy.rotation.set(pitch,-p.yaw+spin,roll,'YXZ');
      dummy.scale.set(w,h,d);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,color.set(c));
    },
    beam(a,b,width,c){
      if(mesh.count>=max)return;
      const i=mesh.count++;
      dummy.position.lerpVectors(a,b,.5);
      dummy.quaternion.setFromUnitVectors(dummy.up,new T.Vector3().subVectors(b,a).normalize());
      dummy.scale.set(width,a.distanceTo(b),width);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.set(c));
    },
    begin(){mesh.count=0;},
    end(){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)return;
      for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
        a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;
      }
    }
  };
}
function texture(size,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  draw(canvas.getContext('2d'),size);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=2;return tex;
}
function facade() {
  const r=rng(128);
  const map=texture(512,g=>{
    g.fillStyle='#e1dace';g.fillRect(0,0,512,512);
    for(let y=0;y<512;y+=42) {
      g.fillStyle='#635f61';g.fillRect(0,y,512,3);
      g.fillStyle='#b3b3b2';g.fillRect(0,y+3,512,5);
      for(let x=0;x<512;x+=64) {
        const i=r();
        g.fillStyle='#f5f4e8';g.fillRect(x+8,y+9,49,26);
        g.fillStyle=i<.28?'#394558':i<.58?'#728999':'#4a6175';
        g.fillRect(x+9,y+10,47,24);
        g.fillStyle='#283741a8';g.fillRect(x+9,y+10,47,6);
        if(i>.77){g.fillStyle='#b3ae9f';g.fillRect(x+10,y+11,22,18);}
        g.fillStyle='#d3d7d8';g.fillRect(x+31,y+10,2,24);
        if(r()<.54){
          g.fillStyle='#6b757c';g.fillRect(x+5,y+27,54,11);
          g.fillStyle='#eceded';g.fillRect(x+6,y+28,52,2);
          for(let j=7;j<58;j+=6)g.fillRect(x+j,y+29,1,7);
        }
        if(r()<.25) {
          g.fillStyle='#e5e3db';g.fillRect(x+48,y+25,15,12);
          g.fillStyle='#646667';g.beginPath();g.arc(x+56,y+31,4,0,7);g.fill();
        }
      }
    }
  });
  const mat=new T.MeshLambertMaterial({map});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uNight=ENV.night;
    shader.fragmentShader='uniform float uNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 cell=floor(vMapUv*vec2(8.,12.19));
      vec2 f=fract(vMapUv*vec2(8.,12.19));
      float light=fract(sin(dot(cell,vec2(12.31,97.13)))*1233.8);
      if(light>.69 && f.y>.28 && f.y<.74 && f.x>.16 && f.x<.85)
        outgoingLight+=vec3(1.,.64,.27)*uNight*light;
      #include <opaque_fragment>`);
  };
  return mat;
}
function canopy() {
  const r=rng(331);
  const map=texture(384,g=>{
    for(let i=0;i<69;i++){
      const a=i*2.4,rad=Math.sqrt(r()),x=192+Math.cos(a)*139*rad,y=141+Math.sin(a)*96*rad;
      g.strokeStyle='#433a32';g.lineWidth=r.range(3,8);g.beginPath();g.moveTo(192,313);
      g.quadraticCurveTo(192,253,x,y);g.stroke();
    }
    for(let j=0;j<102;j++){
      const a=j*2.4,t=Math.sqrt(r()),x=192+Math.cos(a)*142*t,y=143+Math.sin(a)*96*t;
      const b=r.range(.59,1.1)*(1.22-y*.0024);
      for(let i=0;i<83;i++){
        const q=i*2.4,rad=Math.sqrt(r())*41;
        const h=Math.floor(b*r.range(49,153));
        g.fillStyle='rgb('+Math.floor(h*.58)+','+h+','+Math.floor(h*.43)+')';
        g.beginPath();g.ellipse(x+Math.cos(q)*rad,y+Math.sin(q)*rad*.83,r.range(3,11),r.range(2,7),q,0,7);g.fill();
      }
    }
  });
  return new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide});
}
export function glints(scene) {
  const map=texture(64,g=>{
    const ball=g.createRadialGradient(32,32,0,32,32,32);
    for(const [p,c] of [[0,'#fff'],[.11,'#ffffffea'],[.24,'#ffffff60'],[.52,'#ffffff1f'],[1,'#ffffff00']])ball.addColorStop(p,c);
    g.fillStyle=ball;g.fillRect(0,0,64,64);
  });
  return batch(scene,new T.PlaneGeometry(1,1),150,new T.MeshBasicMaterial({
    map,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:.88
  }));
}
export function contact(scene) {
  const map=texture(128,(g,n)=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'#080a12ee');grad.addColorStop(.6,'#11121ae6');grad.addColorStop(1,'#0b102000');
    g.fillStyle=grad;g.fillRect(0,0,n,n);
  });
  const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  return batch(scene,plane,72,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
}

// Biomes are art direction. Anchors are kilometres on the selected road;
// they do not assert exact building or bridge coordinates.
const zones={
  1:[[0,'hill'],[10,'city'],[37,'hill'],[42,'city'],[71,'field'],[87,'city'],[104,'hill'],[151,'field'],[160,'city'],[190,'field'],[256,'town'],[276,'field'],[303,'town'],[339,'city']],
  '1h':[[13,'city'],[38,'hill'],[43,'town']],
  2:[[0,'port'],[6,'city'],[15,'hill']], '2a':[[0,'port']],
  3:[[0,'hill'],[12,'city'],[46,'hill'],[163,'town'],[199,'hill'],[292,'field'],[314,'hill'],[382,'field']],
  '3a':[[0,'city'],[3,'hill']],4:[[0,'port'],[7,'town'],[17,'hill']],
  5:[[0,'hill'],[29,'field'],[36,'town'],[42,'field']],6:[[0,'field'],[5,'hill']],
  8:[[0,'town'],[4,'field'],[12,'hill']],10:[[0,'city'],[11,'town'],[17,'field'],[25,'hill']]
};
function district(id,m) {
  const list=zones[id];
  for(let i=list.length-1;i>=0;i--)if(m>=list[i][0]*1000)return list[i][1];
  return list[0][1];
}
const wallColors=[0xf8f6ed,0xb89e8d,0xf4ceae,0xd4dce2,0xc6a189,0x92adbf];
const foliage=[0xc9daac,0xbed2bc,0xb4c298,0xffffff];
export function surroundings(scene,box,flat,batches,beam) {
  const towers=batch(scene,new T.BoxGeometry(),135,facade());
  const trees=batch(scene,new T.PlaneGeometry(),330,canopy());
  const hill=batch(scene,new T.IcosahedronGeometry(.5,1),112);
  const drum=batch(scene,new T.CylinderGeometry(.5,.5,1,10),100);
  batches.push(towers,trees,hill,drum);
  function tree(p,x,height,size,seed,near) {
    const tint=foliage[Math.floor(seed*3.99)];
    if(near)box(p,x,height+size*.24,.27,size*.5,.29,0x554338);
    trees.add(p,x,height+.46*size,size*1.06,size,1,tint,0,p.yaw*.78+seed*.27);
    if(near)trees.add(p,x,height+.46*size,size*.95,size,1,0xc3d998,0,1.42);
  }
  function apartments(p,x,base,h,seed,k) {
    const w=9+seed*10,tint=wallColors[Math.abs(k)%6];
    towers.add(p,x,base+h*.5,w,h,13.4,tint);
    box(p,x,base+h,w+.06,.45,13.6,0x9b9994);
    box(p,x-1,base+h+1.4,5,2.85,5,0xbab9ab);
    if(k%3===0){
      drum.add(p,x+2,base+h+1.5,1.65,2.6,1.65,0xb8c2ca);
      box(p,x-2,base+h+4.1,.065,3.6,.065,0x5d5c5e);
    }
    if(k%4===1)flat(p,x,base+h+.34,w+.1,.13,13.61,0xffb478);
  }
  // A compact architectural model, projected onto the nearest 100 m post.
  function yuanshan(p,side,night) {
    const x=side*53;
    // Scale the whole footprint along with the roof to clear the viaduct.
    const part=(p,dx,y,width,height,depth,color,roll=0)=>box(p,x+(dx-x)*.52,y*.42-1,width*.52,height*.42,depth*.52,color,roll);
    hill.add(p,x,-5,53,13,55,0x456e46);
    part(p,x,8,26,11,48,0xdbc19c);
    part(p,x,19,22,19.6,42,0x9c3325);
    for(let j=-7;j<=7;j++){
      const dx=j*1.43;
      part(p,x+dx,19.7,.45,19.5,42.65,0xc2321a);
    }
    for(let row=0;row<10;row++){
      const y=10.8+row*1.92;
      part(p,x,y,22.4,.28,42.35,0xeab982);
      for(const flip of [-1,1]){
        if(row%2)part(p,x+flip*11.24,y+.82,.05,1.16,41.9,0x63332d);
        if(night)flat(p,x+flip*5.9,(y+.16)*.42-1,.06,.09,21.78,0xffbd5d);
      }
    }
    for(let j=0;j<7;j++){
      part(p,x,29.1+j*.42,28-j*2.5,.48,47.8-j*2.52,0xec9d2e);
      part(p,x,10.45+j*.25,34-j*1.9,.32,51-j*1.6,0xe89629);
    }
    part(p,x,32.13,4,.5,33.5,0xffbb48);
    for(const flip of [-1,1]){
      for(let j=0;j<4;j++){
        part(p,x+flip*(12+j),29.34+j*.23,1.45,.43,46.94+j*.23,0xeaa13b,flip*.27);
      }
    }
  }
  function kaoping(trip,pos,median) {
    const scale=trip.scale,route=trip.route;
    const z=m=>(route.along(m)-trip.s)/scale;
    const tower=z(386218);
    if(tower< -360/scale-25||tower>395)return;
    const height=scale===10?32:119, foot=scale===10?25:18;
    const at=(d,x,y)=>{
      const p=pos(d);
      return new T.Vector3(p.x+Math.cos(p.yaw)*x,p.y+y,-p.z+Math.sin(p.yaw)*x);
    };
    const p=pos(tower);
    if(tower>=-25){
      for(const side of [-1,1]){
        beam(at(tower,median+side*foot,-9),at(tower,median+side*.65,height*.71),1.72,0xe8e5dd);
        beam(at(tower,median+side*foot,-9.3),at(tower,median+side*foot,-3),2.78,0xd0d2cb);
      }
      box(p,median,height*.832,3.3,height*.35,2.86,0xe5e5de);
      flat(p,median,height*1.01,.41,.36,.41,0xff4b3a);
      for(const end of [386038,386554])for(let j=1;j<=15;j++){
        const anchor=tower+(z(end)-tower)*j/15;
        if(anchor<=-25 || anchor>423)continue;
        beam(at(tower,median,height*(.47+j*.034)),at(anchor,median,1.54),scale===10?.13:.21,0xefeee5);
      }
    }
  }
  return (trip,pos,theme,low)=>{
    const {route,scale}=trip,road=route.r.id;
    const s=trip.s/scale,w=trip.lanes*LANE/2,median=-w-1.35;
    const elevated=road==='1h';
    if(road==='1'||elevated){
      const d=(route.along(23900)-trip.s)/scale;
      if(d>=-30&&d<=394)yuanshan(pos(d),route.sign,theme.night);
    }
    if(road==='3')kaoping(trip,pos,median);
    let crossing=-100;
    const start=Math.floor((s-28)/10);
    // A low, continuous river bed closes the horizon beyond the near banks.
    if(road==='3' && Math.abs(trip.position-386300)<scale*440+600)
      box(pos(0),0,-19,820,1,820,0x548992);
    for(let k=start;k<start+(low?31:43);k++) {
      const z=k*10-s,p=pos(z),m=route.at(k*10*scale);
      if(route.tunnel(k*10*scale))continue;
      const seed=Math.abs(Math.sin((k+Math.round(route.start/100))*71.77+.31));
      const zone=district(road,m);
      const city=zone==='city', urban=city||zone==='town',port=zone==='port';
      const high=road==='1'&&m>=13000&&m<=71000;
      const hotel=(high||elevated) && Math.abs(m-23900)<Math.max(130,scale*119);
      const base=elevated?-14:-2;
      if(road==='3'&&m>=385800&&m<=386860){
        box(p,median,-15,250,.6,11,0x609caa);
        for(let j=0;j<4;j++)box(p,median+(j-1.5)*43+seed*9,-14.63,13+seed*18,.12,.31,0x9ac0c2);
        continue;
      }
      box(p,median,base-11.45,142,23,15,theme.ground);
      // High and low decks on the northern trunk.
      if(high||elevated){
        const off=median+route.sign*(w+13);
        const y=elevated?-10:9.6;
        box(p,off,y,10.7,1.34,11,0x979a9b);
        box(p,off,y-.85,7.5,1.1,10.9,0x7d8386);
        for(const dx of [-5.15,5.15])box(p,off+dx,y+1.09,.46,.99,10.94,0xb9bbb9);
        if(k%4===0){
          box(p,off,(y+base)/2-1,1.94,y-base+1,2.17,0x979693);
          box(p,off,y-1.6,8.9,1.46,2.3,0x8a8f8f);
          box(p,off+4.95,y+4,.11,7,.13,0x576067);
          box(p,off+4.21,y+7.45,1.51,.13,.25,0x505762);
        }
      }
      // A crossing structure at selected urban nodes, no false extra exits.
      if(urban&&!hotel&&k%34===22){
        if(crossing===-100)crossing=z;
        box(p,median,8.9,88,1.15,9,0x838386);
        box(p,median,9.91,88,.95,9.1,0xb0b3af);
        for(const side of [-1,1]){
          box(p,median+side*(w*2+5),3,2,11,4,0x94928c);
          box(p,median+side*24,4.2,2,11,4,0x898b88);
        }
      }
      for(const side of [-1,1]){
        const edge=side>0?w+3:-3*w-5.5;
        const j=k+side*14, v=Math.abs(Math.sin(j*17.76));
        const x=edge+side*4.4;
        if(hotel && side===route.sign) {
          if(j%3===0)tree(p,x+side*6,base,7+v*4,v,z<100);
          continue;
        }
        if(zone==='hill'){
          hill.add(p,edge+side*29,base-7,52,28+17*v,32,k%2?0x406649:0x53714e);
          tree(p,edge+side*13,base+3,13+seed*7,seed,false);
          tree(p,x+side*2,base,9+v*6,v,z<110);
        }else if(zone==='field'){
          box(p,edge+side*17,base+.26,34,.37,9.65,j%5?0x8aab4e:0xc7b15d);
          if(j%5===0)tree(p,x,base,9+seed*3,seed,z<100);
          if(j%8===0){
            box(p,x+side*26,base+3,9,6,7,0xe1d9cb);
            box(p,x+side*26,base+6.2,9.4,.5,7.6,0x3e828c);
          }
          if(j%6===0){
            box(p,x+side*7,base+5,.18,11,.18,0x7e7a6f);
            box(p,x+side*7,base+9,3,.12,.14,0x817e78);
          }
        }else {
          if(j%3===0||(!city&&j%2===0))tree(p,x+side*1.8,base,8+4*v,seed,z<90);
          if(port){
            if(j%3===0){
              box(p,x+side*23,base+4,21,8,28,0xa3b0bc);
              box(p,x+side*23,base+8.1,21.2,.44,28.2,0x29818d);
              for(let f=0;f<4;f++)box(pos(z-9+f*6),x+side*12.4,base+3,.25,5.8,3.85,0x465a6a);
            }
          }else {
            if(j%2===0&&v>.11)apartments(p,x+side*(18+seed*8),base,(city?13:10)+v*(city?23:14),v,j);
            if(j%3===1&&(!low||z<165))apartments(p,x+side*52,base,(city?20:9)+seed*(city?37:16),seed,k);
            // Glazed noise screens along some urban stretches.
            if(city && !elevated && Math.floor((j+9)/14)%3===1) {
              box(p,edge,1.97,.17,3.3,10.3,0x849eaa);
              for(const h of [1.5,2.5,3.52])box(p,edge,h,.24,.076,10.35,0x485762);
              for(const shift of [-2.48,2.48])box(pos(z+shift),edge,1.87,.29,3.78,.14,0x49525e);
            }
          }
        }
      }
    }
    for(const [dir,a,b] of route.r.tunnels){
      if(dir!==route.dir)continue;
      const z=(route.along(route.sign>0?a:b)-trip.s)/scale;
      if(z< -20 || z>260)continue;
      const p=pos(z);
      hill.add(p,0,18,58,16,18,0x375a45);
      for(let j=0;j<17;j++)tree(p,(j-8)*4,12+Math.cos((j-8)*.18)*9,8+Math.sin(j*78)*5,j/18,false);
      for(const side of [-1,1]){
        hill.add(p,side*(w+20),8,34,31,20,0x426644);
        for(let j=0;j<6;j++)tree(p,side*(j*4+2),11.45,7+Math.abs(Math.sin(j))*5,j/6,false);
      }
    }
    return crossing;
  };
}
