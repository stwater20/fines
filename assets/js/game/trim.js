import * as T from 'three';
import { canvasTex } from './toon.js';
import { isPlate } from './street-protocol.js';

const alloys=[null,'#e7edf3','#edb458','#383e50'];
const designs=[];
function hub(k) {
  return designs[k]??=new T.MeshBasicMaterial({transparent:true,map:canvasTex(128,128,c=>{
    const arc=(r,col)=>{c.fillStyle=col;c.beginPath();c.arc(0,0,r,0,7);c.fill();};
    c.translate(64,64); arc(63,'#c4c9cb'); arc(59,alloys[k]); arc(52,'#161c28'); arc(41,'#626875'); arc(35,'#171d2b');
    c.fillStyle='#cf3344';c.fillRect(-40,-16,12,36);
    const n=[0,10,5,7][k];c.fillStyle=alloys[k];
    for(let j=0;j<n;j++){
      c.rotate(Math.PI*2/n); c.beginPath(); c.moveTo(-7,4); c.lineTo(-9,54); c.lineTo(k===2?13:4,54);c.lineTo(6,8);c.fill();
    }
    arc(15,'#19222f');arc(9,alloys[k]);arc(5,'#eff4f9');
  })});
}
export function releaseTrim(g) {
  const mat=g?.userData.custom;
  if(mat){ mat.map.dispose();mat.dispose();delete g.userData.custom; }
}
export function trim(g,gear={},skin='sakura') {
  const plate=isPlate(gear.plate)?gear.plate:'FIN-2026', rim=Number(gear.rim)||0;
  if (g.userData.trimKey===plate+'/'+rim) return;
  g.userData.trimKey=plate+'/'+rim;
  releaseTrim(g);
  let found=false;
  const mat=g.userData.custom=new T.MeshBasicMaterial({map:canvasTex(384,128,(c,w,h)=>{
    c.fillStyle='#f3f5e9';c.fillRect(0,0,w,h);
    c.strokeStyle='#5b697a';c.lineWidth=7;c.strokeRect(4,4,w-8,h-8);
    c.fillStyle='#131d2b';c.font='900 102px Arial';c.textAlign='center';c.fillText(plate,w/2,105,352);
    for(const x of [32,352]){c.beginPath();c.arc(x,16,6,0,7);c.fill();}
  })});
  mat.name='game-plate';
  g.traverse(m=>{ if(m.material?.name==='game-plate'){found=true;m.material=mat;} });
  if(!found){
    const panel=new T.Mesh(new T.PlaneGeometry(.53,.19),mat);
    panel.position.set(0,.54,skin==='garbage'?-3.4:skin==='pickup'?-2.15:-2.18);panel.rotation.y=Math.PI;
    g.add(panel);
  }
  for(const wh of g.userData.wheels||[]){
    if (wh.position.x===0) continue;
    const r=g.userData.wheelRadius||.44,side=Math.sign(wh.position.x);
    let disk=wh.getObjectByName('rim');
    if(disk) disk.visible=!!rim;
    if (!alloys[rim]) continue;
    if(!disk) {
      disk=new T.Mesh(new T.PlaneGeometry(r*1.47/wh.scale.x,r*1.47/wh.scale.x),hub(rim));
      disk.rotation.y=side*Math.PI/2;
      disk.position.x=side*(wh.geometry?.type==='CylinderGeometry'?.193:.143)/wh.scale.x;
      disk.name='rim'; wh.add(disk);
    }
    disk.material=hub(rim);
  }
}
// Each baked body owns its vertex buffer. Do not tint shared materials.
export function dust(g,amount) {
  const level=Math.floor(amount/10);
  if (level===g.userData.dustLevel) return;
  g.userData.dustLevel=level;
  for (const part of g.children) {
    const a=part.geometry?.attributes, c=a?.color;
    if (!c || c.count<150 || !part.material.vertexColors) continue;
    const base=part.userData.clean??=c.array.slice();
    for(let i=0;i<c.count;i++){
      const mix=level*.055*Math.max(0,1-a.position.getY(i)/1.24);
      for(let j=0;j<3;j++) c.array[3*i+j]=base[3*i+j]*(1-mix)+[.32,.235,.145][j]*mix;
    }
    c.needsUpdate=true;
  }
}
