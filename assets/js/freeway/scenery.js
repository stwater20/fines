import * as T from 'three';
import { rng } from '../game/kit.js';
import { architecture } from './architecture.js';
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
function canopy() {
  const r=rng(331);
  const map=texture(384,g=>{
    g.strokeStyle='#493c32';g.lineWidth=11;g.beginPath();g.moveTo(192,376);g.lineTo(192,278);g.stroke();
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
function palms(scene) {
  const r=rng(208);
  const map=texture(384,g=>{
    // Two slender trunks and articulated, drooping fronds.
    for(const [cx,cy,lean] of [[259,137,-16],[151,84,22]]){
      for(let y=376;y>cy;y-=4){
        const x=cx+lean*Math.pow((y-cy)/(376-cy),1.54);
        g.fillStyle=y<cy+45?'#758149':'#927e63';g.fillRect(x-5,y,10,5);
        g.fillStyle='#493b35';g.fillRect(x-5,y,4,5);g.fillRect(x-5,y,10,1);
      }
      for(let j=0;j<20;j++){
        const angle=j*2.4,dx=Math.cos(angle)*r.range(85,131),dy=Math.sin(angle)*r.range(36,61);
        const lift=r.range(100,205);
        g.strokeStyle=r.pick(['#39492f','#4c642f','#567337','#758348','#2f512e']);
        g.beginPath();
        for(let i=0;i<28;i++){
          const u=i/27,x=cx+dx*u,y=cy+dy*u-lift*u*(1-u*.99);
          if(!i)g.moveTo(x,y);
          g.lineTo(x,y);
          const length=Math.sin(u*Math.PI)*r.range(13,39);
          g.lineTo(x+length*dx*.004,y+length);
          g.moveTo(x,y);
        }
        g.lineWidth=2.5;g.stroke();
      }
    }
  });
  return batch(scene,new T.PlaneGeometry(),64,new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide}));
}
function forest(scene){
  const r=rng(513);
  const map=texture(256,g=>{
    g.fillStyle='#afb9af';g.fillRect(0,0,256,256);
    for(let i=0;i<2500;i++){
      const x=r()*256,y=r()*256,s=r.range(1,7);
      g.fillStyle=r.pick(['#36424544','#88928166','#eff7d478','#ffffff90']);
      g.beginPath();g.ellipse(x,y,s,s*.78,r(),0,7);g.fill();
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(4,2);
  const geo=new T.SphereGeometry(.5,12,8),v=geo.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),z=v.getZ(i),y=v.getY(i);
    const f=.99+.094*Math.sin(x*14+z*6)+.09*Math.sin(z*17-y*9);
    v.setXYZ(i,x*f,y*f,z*f);
  }
  geo.computeVertexNormals();
  return batch(scene,geo,112,new T.MeshLambertMaterial({map}));
}
function glazing(scene){
  const map=texture(128,g=>{
    const tint=g.createLinearGradient(0,0,0,128);
    tint.addColorStop(0,'#a7c8d8');tint.addColorStop(1,'#547788');
    g.fillStyle=tint;g.fillRect(0,0,128,128);
    g.fillStyle='#ffffff78';
    for(let y=10;y<128;y+=8)g.fillRect(0,y,128,1);
  });
  return batch(scene,new T.PlaneGeometry(),96,new T.MeshLambertMaterial({
    map,transparent:true,opacity:.55,depthWrite:false
  }));
}
// A stitched cross-section follows both ends of each road sample. The land
// no longer exposes square ends on grades, and the weathering stays put.
function landscape(scene){
  const r=rng(233);
  const map=texture(256,g=>{
    g.fillStyle='#dfe3dc';g.fillRect(0,0,256,256);
    for(let i=0;i<4800;i++){
      g.fillStyle=i%2?'#373e2d48':'#ffffff6e';
      g.fillRect(r()*256,r()*256,r.range(1,6),r.range(1,5));
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const geo=new T.BufferGeometry(),cols=14,rows=44,indices=[];
  const attr=(name,n,dynamic=true)=>{
    const a=new T.BufferAttribute(new Float32Array(cols*rows*n),n);
    if(dynamic)a.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);return a;
  };
  const vertex=attr('position',3),color=attr('color',3),uv=attr('uv',2),normal=attr('normal',3,false);
  for(let i=0;i<cols*rows;i++){
    normal.setXYZ(i,0,1,0);
    if(i%cols!==cols-1&&i<cols*(rows-1))indices.push(i,i+1,i+cols,i+1,i+cols+1,i+cols);
  }
  geo.setIndex(indices);
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide}));
  mesh.frustumCulled=false;scene.add(mesh);
  const offsets=[-.2,2,5,13,31,64,125],tint=new T.Color();
  return (trip,pos,start,count,w,base,shade)=>{
    const {route,scale}=trip,id=route.r.id;
    for(let i=0;i<=count;i++){
      const k=start+i-.5,m=route.at(k*10*scale),p=pos(k*10-trip.s/scale);
      const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw);
      const river=riverAt(id,m);
      const hill=district(id,m)==='hill'&&!route.tunnel(k*10*scale);
      for(let j=0;j<cols;j++){
        const left=j<7,t=left?6-j:j-7;
        const x=left?-3*w-5.5-offsets[t]:w+3+offsets[t];
        const n=.5+.32*Math.sin(k*.32+j*1.43)+.18*Math.cos(k*.84);
        const ridge=hill&&t>1?(t===2?1.2+n:t===3?3+n*5:t===4?5+n*9:9+n*21):0;
        const y=river?-17:base+(t===0?1.35:t<2?.31:-.25)+ridge;
        const index=i*cols+j;
        vertex.setXYZ(index,p.x+cos*x,p.y+y,-p.z+sin*x);
        tint.setHex(river?0x627e84:t===0?0x4e503c:ridge>0?0x5c7d53:shade).multiplyScalar(.7+n*.55);
        color.setXYZ(index,tint.r,tint.g,tint.b);
        uv.setXY(index,x/22,k*.5);
      }
    }
    geo.setDrawRange(0,count*(cols-1)*6);
    vertex.needsUpdate=color.needsUpdate=uv.needsUpdate=true;
  };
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
const riverAt=(id,m)=>id==='3'&&m>=385800&&m<=386860;
const foliage=[0xc9daac,0xbed2bc,0xb4c298,0xffffff];
const fieldColors=[0x8fae56,0xbbbe68,0x92a24e,0xc3a454,0x7e9b53];
export function surroundings(scene,box,flat,batches,beam) {
  const trees=batch(scene,new T.PlaneGeometry(),380,canopy());
  const hill=forest(scene),ground=landscape(scene),screens=glazing(scene),grove=palms(scene);
  const drum=batch(scene,new T.CylinderGeometry(.5,.5,1,10),120);
  batches.push(trees,hill,drum,screens,grove);
  const streets=architecture(scene,batch,batches,texture,drum,flat);
  function tree(p,x,height,size,seed,near) {
    const tint=foliage[Math.floor(seed*3.99)];
    if(near)box(p,x,height+size*.24,.27,size*.5,.29,0x554338);
    trees.add(p,x,height+.46*size,size*(.78+seed*.43),size,1,tint,0,p.yaw*.78+seed*.27);
    if(near)trees.add(p,x,height+.46*size,size*.95,size,1,0xc3d998,0,1.42);
  }
  function warehouses(p,x,side,base,j,harbour,night,near) {
    const shed=x+side*25,roof=j%2?0x387c86:0x53778c;
    box(p,shed,base+4,21,8,26,0xa3b0bc);
    for(const sign of [-1,1]){
      box(p,shed+sign*5.35,base+8.78,11.2,.37,27.1,roof,-sign*.14);
      box(p,shed+sign*8.56,base+3.15,3.17,5.91,26.1,0x68767e);
    }
    box(p,shed,base+6.1,13.41,1.58,26.1,0x34495c);
    box(p,shed,base+2.25,9.65,4.5,26.13,0x4b5661);
    if(near){
      for(let i=0;i<8;i++)box(p,shed,base+i*.49+.51,9.78,.068,26.18,0x686f75);
      box(p,shed,base+4.72,11.57,.16,28.12,roof);
      box(p,shed-side*10.6,base+5.9,.27,1.58,24.5,0x354e61);
    }
    if(harbour){
      for(let f=0;f<3;f++){
        const cx=x+side*(5.1+f*2.6);
        const height=1+Math.abs(j+f)%3;
        for(let layer=0;layer<height;layer++){
          const y=base+1.37+layer*2.64;
          box(p,cx,y,2.45,2.58,11.84,[0xa84434,0x216c77,0xcc8e37,0x5e6872][Math.abs(j+f+layer)%4]);
          if(near)for(const sign of [-1,1])box(p,cx+sign*.64,y,.061,2.49,11.94,0xa69e8d);
        }
      }
      if(j%18===0){
        const crane=shed+side*29;
        for(const sign of [-1,1]){
          box(p,crane+sign*7.3,base+16,1.8,33,2.65,0xc05f37,-sign*.17);
          box(p,crane+sign*3,base+37,1.7,15,2.65,0xc95935,sign*.33);
        }
        box(p,crane+side*10,base+32,56,2.1,3.64,0xe18142);
        box(p,crane-side*12,base+30,5,3.32,5.47,0xcabda2);
        if(night)flat(p,crane,base+44,.45,.64,.45,0xff4c3c);
      }
    }else if(j%27===0){
      const tower=shed+side*25;
      drum.add(p,tower,base+13,5.43,26,5.43,0xc7c8c3);
      drum.add(p,tower,base+26,10.25,3.4,10.25,0x506879);
      drum.add(p,tower,base+24.5,11.11,.63,11.11,0xc4c3bc);
      drum.add(p,tower,base+27.84,11.77,.76,11.77,0xe0dace);
      box(p,tower,base+31,.27,6,.27,0x6f737b);
      if(night)flat(p,tower,base+34.2,.39,.44,.39,0xff3828);
    }
  }
  // A compact architectural model, projected onto the nearest 100 m post.
  function yuanshan(p,side,night) {
    const x=side*53;
    // Scale the whole footprint along with the roof to clear the viaduct.
    const part=(p,dx,y,width,height,depth,color,roll=0)=>box(p,x+(dx-x)*.52,y*.42-1,width*.52,height*.42,depth*.52,color,roll);
    const along=dz=>({x:p.x-Math.sin(p.yaw)*dz*.52,y:p.y,z:p.z-Math.cos(p.yaw)*dz*.52,yaw:p.yaw});
    hill.add(p,x,-8,53,19,55,0x456e46);
    for(let j=0;j<7;j++)tree(p,x-14+j*4.5,-1,4.8+Math.sin(j*6.9)*1.9,j/7,false);
    part(p,x,6.1,25,8.3,46,0xd5b68a);
    part(p,x,19,22,19.6,42,0x492829);
    // The long arcade faces the highway. Set the vermilion columns and
    // stepped brackets in front of the recessed loggias on both elevations.
    for(let j=-7;j<=7;j++){
      const bay=along(j*3);
      for(const flip of [-1,1]){
        const col=x+flip*11.53;
        part(bay,col,19.87,.67,18.88,.64,0xcc351f);
        part(bay,col,27.81,1.01,.47,1.12,0xe79a38);
        part(bay,col,28.24,1.68,.43,1.95,0xa53823);
        if(j%2===0)part(bay,x+flip*13.2,6.26,.84,8.31,.84,0xb42b18);
      }
    }
    for(let j=-7;j<=7;j++){
      const dx=j*1.43;
      part(p,x+dx,19.7,.41,19.5,42.77,0xc2321a);
    }
    for(let row=0;row<10;row++){
      const y=10.8+row*1.92;
      part(p,x,y,23.67,.28,43.19,0xf4c98a);
      part(p,x,y+.3,23.21,.26,42.87,0xb53526);
      part(p,x,y+1.65,22.89,.22,42.72,0x7d221d);
      if(night)flat(p,x,(y+.92)*.42-1,11.51,.29,21.91,row%3===0?0xf2ad47:0xac6331);
    }
    part(p,x,28.66,27.38,.78,47.26,0x8f271c);
    part(p,x,28.97,29.31,.34,48.19,0xffbe45);
    part(p,x,10.16,34.27,.47,51.29,0x832519);
    for(let j=0;j<7;j++){
      part(p,x,29.1+j*.42,28-j*2.5,.48,47.8-j*2.52,0xec9d2e);
      part(p,x,10.45+j*.25,34-j*1.9,.32,51-j*1.6,0xe89629);
    }
    part(p,x,32.13,4,.5,33.5,0xffbb48);
    part(p,x,32.52,1.11,.73,35.55,0xd5771d);
    for(const flip of [-1,1]){
      const ridgeEnd=along(flip*17.5);
      part(ridgeEnd,x,33.08,1.18,1.7,1.01,0xfbb23c);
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
        // Stay heads belong inside the centre mast, which only starts at
        // .657 of its height. Seat the lower end in the median cap.
        beam(at(tower,median,height*(.66+j*.022)),at(anchor,median,.93),scale===10?.13:.21,0xefeee5);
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
    const start=Math.floor((s-28)/10),count=low?31:43,base=elevated?-14:-2;
    ground(trip,pos,start,count,w,base,theme.ground);
    // A low, continuous river bed closes the horizon beyond the near banks.
    if(road==='3' && Math.abs(trip.position-386300)<scale*440+600)
      box(pos(0),0,-19,820,1,820,0x548992);
    for(let k=start;k<start+count;k++) {
      const z=k*10-s,p=pos(z),m=route.at(k*10*scale);
      if(route.tunnel(k*10*scale))continue;
      const seed=Math.abs(Math.sin((k+Math.round(route.start/100))*71.77+.31));
      const zone=district(road,m);
      const city=zone==='city', urban=city||zone==='town',port=zone==='port';
      const high=road==='1'&&m>=13000&&m<=71000;
      const hotel=(high||elevated) && Math.abs(m-23900)<Math.max(130,scale*119);
      if(riverAt(road,m)){
        box(p,median,-15,250,.6,11,0x609caa);
        for(let j=0;j<4;j++)box(p,median+(j-1.5)*43+seed*9,-14.63,13+seed*18,.12,.31,0x9ac0c2);
        continue;
      }
      // High and low decks on the northern trunk.
      if(high||elevated){
        const off=median+route.sign*(2*w+11.4);
        const y=elevated?-10:9.6;
        const pitch=Math.atan((pos(z+5).y-pos(z-5).y)/10);
        const deck=(x,dy,width,height,c)=>box(p,off+x,y+dy,width,height,11,c,0,0,pitch);
        deck(0,0,10.7,.82,0xababaa);
        deck(0,-.98,7.5,1.27,0x6a7378);
        for(const dx of [-5.15,5.15])deck(dx,.96,.46,1.11,0xb9bbb9);
        deck(-route.sign*5.42,.01,.19,.37,0x778891);
        deck(-route.sign*4.58,-.49,.27,.29,0x434d54);
        if(k%4===0){
          box(p,off,(y+base)/2-1,2.21,y-base+1.4,2.17,0x9e9e98);
          box(p,off,y-1.9,8.9,1.1,2.48,0x878b8b);
          if(high){
            for(const flip of [-1,1])
              box(p,off+flip*1.87,y-3.12,.85,3.6,2.12,0x8c8d89,-flip*.98);
            box(p,off-route.sign*1.21,(y+base)/2-1,.22,y-base-1.5,.24,0x5a6266);
            box(p,off,base+.41,3.58,2.1,3.64,0x7f807b);
            if(z<130)for(let f=1;f<5;f++)box(p,off,base+f*1.53,2.24,.048,2.19,0x787d7b);
          }
          box(p,off+4.95,y+4,.11,7,.13,0x576067);
          box(p,off+4.21,y+7.45,1.51,.13,.25,0x505762);
          if(theme.night)flat(p,off+4.21,y+7.34,1.31,.09,.22,0xffd99a);
        }
      }
      // A crossing structure at selected urban nodes, no false extra exits.
      if(urban&&!hotel&&k%34===22){
        if(crossing===-100)crossing=z;
        // Clear both the parallel deck and its lamps in the north.
        const y=high?19.7:9.3;
        box(p,median,y,92,.85,9.2,0x969797);
        box(p,median,y+.99,92,1.14,9.12,0xb9b8b1);
        box(p,median,y+1.71,92,.13,9.32,0x64737c);
        box(p,median,y-.86,92,1.07,7.84,0x636e72);
        box(p,median,y-.22,92,.19,9.31,0x62747a);
        box(p,median,y-1.41,92,.22,8.25,0x535e64);
        if(z<(low?146:232))for(let j=-8;j<=8;j++){
          box(p,median+j*5.37,y+.95,.085,1.18,9.17,0x777b7a);
          box(p,median+j*5.37,y+1.55,.12,.48,9.22,0x63717a);
        }
        for(const side of [-1,1]){
          const column=median+side*(w*2+(high&&side===route.sign?19:6));
          box(p,column,(base+y)/2-1,2.75,y-base,4.1,0x959692);
          box(p,column,y-1.91,4.07,1.09,8.29,0x757d7e);
          box(p,column,y-2.66,3.34,.59,6.24,0x838888);
          box(p,column,base+.41,3.63,1.77,4.93,0x7c827e);
        }
      }
      for(const side of [-1,1]){
        const edge=side>0?w+3:-3*w-5.5;
        const j=k+side*14, v=Math.abs(Math.sin(j*17.76));
        const x=edge+side*4.4;
        if(hotel && side===route.sign) {
          if(j%3===0)tree(p,x+side*8,base,6+v*3,v,z<100);
          if(j%5===0)hill.add(p,side*(79+v*8),base-4,54,39+seed*23,84,0x496954);
          if(j%2===0)tree(p,side*64,base,12+v*5,seed,false);
          continue;
        }
        if(zone==='hill'){
          if(j%2===0)hill.add(p,edge+side*(33+v*8),base-6,50,29+18*v,48,k%4?0x4e7755:0x698458);
          if(j%5===0)hill.add(p,edge+side*82,base-6,84,56+seed*36,92,0x4f6958);
          tree(p,edge+side*(15+v*5),base+4,11+seed*8,seed,false);
          tree(p,x+side*(1+v*4),base+.4,7+v*6,v,z<100);
          if(j%2===0)tree(p,edge+side*3,base,4+seed*2,v,false);
          if(v>.61)tree(p,edge+side*24,base+9,10+v*4,seed,false);
        }else if(zone==='field'){
          // Narrow flooded channels, alternating ripening plots and raised paths.
          const plot=fieldColors[Math.abs(Math.floor(j/3))%fieldColors.length];
          box(p,edge+side*4.6,base+.17,2.1,.29,10.25,0x76a0a7);
          box(p,edge+side*6,base+.27,.68,.52,10.18,0x807452);
          box(p,edge+side*19,base+.12,25,.63,9.81,plot);
          box(p,edge+side*48,base+.11,30,.71,9.75,fieldColors[Math.abs(Math.floor((j+6)/4))%5]);
          if(!low&&z<112)for(let f=0;f<6;f++)
            box(p,edge+side*(7+f*2.21),base+.465,.15,.14,9.81,0x637445);
          if(j%5===0)tree(p,x,base,9+seed*3,seed,z<100);
          if(j%3===0){
            tree(p,x+side*34,base,8+v*7,v,false);
            tree(p,x+side*40,base,6+seed*6,seed,false);
          }
          if((road==='1'&&m>190000 || road==='3'||road==='8'||road==='10')&&j%3!==0){
            const h=11+seed*6;
            grove.add(p,x+side*(14+v*4),base+.47*h,h*.84,h,1,0xe2ebd1,0,p.yaw*.73);
          }
          if(j%8===0){
            const home=x+side*26;
            box(p,home,base+3,9,6,7,0xd5c3ad);
            for(const f of [-1,1]){
              box(p,home+f*2.36,base+6.44,5.12,.33,7.91,j%16?0x397782:0xa25b43,-f*.21);
              for(let floor=0;floor<2;floor++)box(p,home+f*2.32,base+1.98+floor*2.97,2.71,1.46,7.04,0x455362);
            }
            box(p,home-side*5.6,base+1.7,2.5,3.4,7,0x9f9681);
            drum.add(p,home-side*5.6,base+4.45,1.62,2.1,1.62,0xb1bfc1);
          }
          if(j%6===0){
            box(p,x+side*7,base+5,.18,11,.18,0x7e7a6f);
            box(p,x+side*7,base+9,3,.12,.14,0x817e78);
            const next=(k+6)*10*scale,end=route.at(next);
            const wire=z<(low?105:195)&&district(road,end)==='field'&&!riverAt(road,end)&&!route.tunnel(next);
            for(const f of [-1,1]){
              const dx=x+side*7+f*1.12;
              drum.add(p,dx,base+9.22,.22,.42,.22,0x61737a);
              if(wire){
                const node=(frame,h)=>new T.Vector3(frame.x+Math.cos(frame.yaw)*dx,frame.y+base+h,-frame.z+Math.sin(frame.yaw)*dx);
                const mid=node(pos(z+30),8.08);
                beam(node(p,9.36),mid,.049,0x454746);
                beam(mid,node(pos(z+60),9.36),.049,0x454746);
              }
            }
          }
        }else {
          if(j%3===0||(!city&&j%2===0))tree(p,x+side*(high&&side===route.sign?7.7:1.8),base,7+4*v,seed,z<90);
          if(port){
            if(j%3===0)warehouses(p,x,side,base,j,road==='4',theme.night,z<(low?92:160));
          }else {
            streets(p,edge,side,base,Math.round(m/(10*scale)),z,city,low,theme.night,route.sign);
            // Glazed noise screens along some urban stretches.
            if(city && !elevated && Math.floor((j+9)/14)%3===1) {
              screens.add(p,edge,2.04,10.26,3.07,1,0xffffff,0,-side*Math.PI/2);
              box(p,edge,.56,.24,.33,10.35,0x6c7881);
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
