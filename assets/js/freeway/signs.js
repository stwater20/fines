import * as T from 'three';
import { plum, text, rr, speedMax, arrow } from '../game/kit.js';
import { km, LANE } from './drive.js';

function panel(scene,w,h) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tex,alphaTest:.38}));
  scene.add(mesh);
  const g=canvas.getContext('2d');
  let key;
  return function show(p,x,y,width,height,token,draw) {
    mesh.visible=!!p;
    if(!p)return;
    mesh.position.set(p.x+Math.cos(p.yaw)*x,p.y+y,-p.z+Math.sin(p.yaw)*x);
    mesh.scale.set(width,height,1);mesh.rotation.y=-p.yaw;
    if(key===token)return;
    key=token;
    g.clearRect(0,0,w,h);draw(g);tex.needsUpdate=true;
  };
}

function board(g,x,y,w,h,color='#006643') {
  g.fillStyle=color;rr(g,x,y,w,h,12);g.fill();
  g.lineWidth=5;g.strokeStyle='#fff';rr(g,x+7,y+7,w-14,h-14,8);g.stroke();
}
const direction={南:'SOUTH',北:'NORTH',東:'EAST',西:'WEST'};
const number=r=>r.id==='1h'?'1':r.number;
export function signs(scene){
  const guide=panel(scene,1280,384), marker=panel(scene,256,200), portal=panel(scene,640,192), speed=panel(scene,200,200);
  return (trip,pos,box,flat)=>{
    const route=trip.route,r=route.r,w=trip.lanes*LANE/2,scale=trip.scale;
    const next=trip.next, range=next?(next.s-trip.s)/scale:Infinity;
    const node=next?.label.split('・')[0];
    // Real chainage for facilities. Advance boards repeat on long gaps.
    const d=range===Infinity?range:range-240*Math.max(0,Math.ceil(range/240)-1);
    if(d<346 && d>1 && !route.tunnel(trip.s+d*scale)){
      const p=pos(d),width=Math.min(w*2+1.45,13.6);
      const label=node.replace('交流道',''),no=r.id+'-'+route.dir+'-'+next.number;
      const advance=Math.round((range-d)*scale/100)/10;
      guide(pos(d-.34),.25,6.45,width,width*.3,no+':'+advance,g=>{
        board(g,5,79,628,300);
        plum(g,124,224,92,number(r));
        text(g,route.dir+' 向',374,188,258,99,'#fff');
        text(g,direction[route.dir]+(r.id==='1h'?'  高架':''),371,294,265,52,'#fff');
        arrow(g,550,252,102,0,'white');
        board(g,648,79,628,300);
        g.fillStyle='#ffce40';rr(g,937,4,332,79,8);g.fill();
        text(g,next.number+'K　'+(node.includes('服務區')?'服務區':node.includes('交流道')?'交流道':'地標'),1102,43,295,51,'#152620');
        text(g,label,963,200,565,106,'#fff');
        text(g,advance>0?advance+' km':(next.s===route.length?'行程終點':'NEXT　'+next.number+'K'),962,310,549,53,'#fff');
      });
      const x0=-w-1.27,x1=w+2.11;
      for(const x of [x0,x1]){
        box(p,x,3.55,.28,7.1,.36,0x727b7c);
        box(p,x,.68,.57,1.36,.75,0x919391);
      }
      for(const y of [5.5,7])box(p,(x0+x1)/2,y,x1-x0,.19,.3,0x727c7c);
      for(let j=0;j<12;j++)box(p,x0+(j+.5)*(x1-x0)/12,6.24,.11,1.94,.18,0x8d9798,j%2?.61:-.61);
    }else guide(null);
    const spacing=100*scale;
    const m=(Math.floor(trip.position/spacing*route.sign)+1)*route.sign*spacing;
    const a=(m-trip.position)*route.sign/scale;
    const change=trip.nextLimit;
    const start=(trip.s/scale<36);
    const ahead=start?36-trip.s/scale:change?(change.s-trip.s)/scale:Infinity;
    if(m>=r.first&&m<=r.last) {
      // A blue kilometre post can sit at the same station as a regulatory
      // sign or camera, especially at 10×. Put the post on the median then.
      const median=Math.abs(route.along(m)/scale-36)<14 ||
        route.limits.some(c=>Math.abs(c.s-route.along(m))<14*scale) ||
        route.cameras.some(c=>Math.abs(c.m-m)<12*scale);
      const x=median?-w-1.25:w+(route.tunnel(trip.s+a*scale)?1.09:2.05);
      marker(pos(a),x,2.37,1.42,1.11,r.id+':'+m,g=>{
        board(g,0,0,256,200,'#10538f');
        plum(g,68,56,45,number(r));
        text(g,'km',176,58,96,52,'#fff');
        text(g,km(m).slice(0,-1),128,147,226,86,'#fff');
      });
      box(pos(a+.11),x,1.13,.085,2.26,.09,0xd0d1cf);
    }else marker(null);
    if(ahead<245 && ahead>1) {
      const limit=start?trip.limit:change.limit;
      const x=w+(route.tunnel(trip.s+ahead*scale)?1.09:2.06);
      speed(pos(ahead),x,2.44,1.36,1.36,limit,g=>speedMax(g,100,100,99,limit));
      box(pos(ahead+.12),x,1.24,.09,2.49,.1,0xb1b7b9);
    }else speed(null);
    portal(null);
    let nearest=240;
    const half=w+1.94;
    for(const [dir,from,to,label] of r.tunnels) {
      if(dir!==route.dir)continue;
      const z=(route.along(route.sign>0?from:to)-trip.s)/scale;
      if(z< -16||z>240)continue;
      const p=pos(z);
      for(const side of [-1,1]) {
        box(p,side*(half+7.4),4,14,15,6,0x627363);
        box(p,side*(half+.97),3.8,2.2,7.8,6.2,0xb8b6aa);
        for(let n=0;n<8;n++)flat(p,side*(half+.64),.35+n*.42,.95,.42,6.31,n%2?0x242936:0xffc435);
        for(let j=0;j<4;j++)box(p,side*(half+2.4+j*1.9),3.2,.39,8,6.58,0x939a92);
      }
      box(p,0,11,2*half+25,5,5.6,0x465d42);
      box(p,0,8.45,2*half+4.2,2.32,6.2,0xcccdc7);
      box(p,0,9.65,2*half+4.6,.19,6.56,0x747873);
      if(z>1&&z<nearest){
        nearest=z;
        portal(pos(z-3.22),0,8.45,6,1.8,label+dir,g=>{
          board(g,0,0,640,192,'#155289');
          text(g,label+'隧道',320,63,582,78,'white');
          text(g,dir+'向　'+((to-from)/1000).toFixed(2)+' km',320,143,570,47,'white');
        });
      }
    }
    for(const c of route.cameras) {
      const z=(c.s-trip.s)/scale;
      if(z< -14||z>210)continue;
      const p=pos(z),x=w+(route.tunnel(c.s)?1.15:2.06);
      box(p,x,1.65,.14,3.3,.15,0x8a969a);
      box(p,x,3.11,.76,1.08,.76,0xffb334);
      flat(p,x,3.19,.53,.47,.79,0x1c2932);
      flat(p,x,3.2,.22,.22,.81,0x5d8aa2);
    }
  };
}
