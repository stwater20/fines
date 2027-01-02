import * as T from 'three';

function canvasMap(width,height,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  paint(canvas.getContext('2d'));
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=2;
  return map;
}

// A 10 m repeat contains two lamp bays. Bake the pools of light, tile
// variation and joints once, so the bore costs one texture lookup per pixel.
function enamel() {
  const map=canvasMap(1024,1024,c=>{
    let seed=5913;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    c.translate(0,1024);c.scale(102.4,-102.4);
    function rect(colour,x,y,w,h) {
      c.fillStyle=colour;c.fillRect(x,y,w,h);
    }
    const g=c.createLinearGradient(0,0,0,10);
    for(const [t,colour] of [[0,'#565e63'],[.08,'#7b8686'],[.12,'#a0aaa6'],
      [.34,'#78888b'],[.41,'#66787e'],[.46,'#44505b'],[.61,'#59646e'],
      [.76,'#36424e'],[.91,'#252e3a'],[1,'#1e2631']])g.addColorStop(t,colour);
    rect(g,0,0,10,10);
    for(let row=0;row<20;row++)for(let col=0;col<25;col++) {
      const x=col*.4,y=.4+.2*row;
      rect(random()>.5?'#e2ecfa12':'#14242e13',x+.006,y+.004,.392,.193);
      rect('#1b2b353e',x,y,.009,.19);
      rect('#1d293844',x,y,.4,.009);
      rect('#ecfaff24',x+.012,y+.011,.38,.009);
    }
    for(let i=0;i<3200;i++) {
      const h=random()*.02+.006;
      rect(i%2?'#ffffff0d':'#0d14271b',random()*10,random()*10,h,h);
    }
    // Longitudinal conduit shadows, joint seals and enamel safety bands.
    for(const x of [0,5]) {
      rect('#121a2452',x,0,.036,10);
      rect('#faf7d73b',x+.036,0,.014,10);
      rect('#15233544',x+.051,4.4,.082,5.6);
      rect('#0a142435',x+2.49,4.4,.022,5.6);
    }
    for(const y of [4.4,4.48,5.28,6.2,7.52,7.64,8.19,9.55]) {
      rect('#08152287',0,y,10,.041);
      rect('#cadde566',0,y+.041,10,.018);
    }
    rect('#1e2a32',0,.36,10,.09);rect('#516268',0,.46,10,.31);
    rect('#e7eee0',0,.78,10,.038);rect('#b8c4bb',0,.82,10,.068);
    rect('#c4c7b8',0,1.83,10,.32);rect('#233f41',0,1.9,10,.19);
    rect('#f3ae22',0,1.924,10,.143);rect('#31645d',0,2.14,10,.106);
    rect('#d7e1ce',0,2.25,10,.028);
    function wash(x,y,w,h,colour) {
      c.save();c.translate(x,y);c.scale(w,h);
      const glow=c.createRadialGradient(0,0,0,0,0,1);
      glow.addColorStop(0,colour);glow.addColorStop(1,'#00000000');
      rect(glow,-1,-1,2,2);c.restore();
    }
    c.globalCompositeOperation='lighter';
    for(const x of [-2.5,2.5,7.5,12.5]) {
      const warm=x===2.5||x===12.5;
      wash(x,6.2,4.9,4.4,warm?'#ffe4a373':'#cee9ff67');
      wash(x,6.7,2.8,.95,warm?'#ffe1a337':'#d9eaff43');
      wash(x,2.8,3,2.5,warm?'#ffd79736':'#dbf7ff29');
      wash(x,1.21,2,.4,warm?'#ffdb9228':'#bbebff21');
      wash(x,8.72,2.4,1.56,'#bdcdeb1d');
    }
  });
  map.wrapS=T.RepeatWrapping;
  return map;
}

function emergency() {
  return canvasMap(256,384,c=>{
    function rect(colour,x,y,w,h){c.fillStyle=colour;c.fillRect(x,y,w,h);}
    rect('#283239',0,0,256,384);rect('#19202c',5,4,246,373);
    rect('#acb8b3',10,5,236,76);rect('#06876a',13,8,230,70);
    c.fillStyle='#f0fff6';c.font='bold 65px Arial';c.textAlign='center';c.fillText('SOS',128,68);
    rect('#611c17',12,91,232,278);rect('#e7472b',19,98,217,257);
    rect('#f57c52',19,98,217,5);rect('#872b26',126,105,5,246);
    rect('#74261e',36,119,71,82);rect('#162635',40,123,63,73);
    rect('#cce6ed66',44,125,55,28);rect('#ecf8eb',147,119,72,73);
    rect('#d52e1e',172,138,25,41);rect('#d52e1e',169,129,30,6);
    for(const x of [105,137]) {
      rect('#451f22',x,224,14,33);rect('#b0babb',x+3,226,8,22);
    }
    for(let i=0;i<5;i++)rect('#8a3226',37,283+i*8,66,4);
  });
}

// Cross-section of one half of the lining. Offsets are relative to the
// carriageway edge. The last row joins the two sides at the crown.
const profile=[
  [1.39,.02,0],[1.39,.86,.86],[1.35,1.01,1.01],[1.35,2.12,2.12],
  [1.425,2.28,2.28],[1.425,3.82,3.82],[1.23,4.31,4.4],[.92,4.88,5.03],
  [.605,5.39,5.66],[.29,5.88,6.19],[.04,6.16,6.55],[-.285,6.425,6.95],
  [-.69,6.63,7.38],[-1.16,6.81,7.83],[-1.69,6.935,8.4],[null,6.94,10]
];

// Stitch neighbouring samples at their common midpoint. A strip follows
// the measured grade and road curvature without overlapping box faces.
function lining(scene,batches) {
  // 85 forward samples and another 12 when the mirror is enabled.
  const rows=profile.length, max=100, count=max*4*rows;
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const uv=new T.BufferAttribute(new Float32Array(count*2),2).setUsage(T.DynamicDrawUsage);
  const indices=[];
  for(let j=0;j<max*4;j+=2)for(let k=0;k<rows-1;k++) {
    const a=j*rows+k,b=a+rows;
    if(j%4===0)indices.push(a,b,a+1,b,b+1,a+1);
    else indices.push(a,a+1,b,b,a+1,b+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',positions);geometry.setAttribute('uv',uv);
  geometry.setIndex(indices);
  const mat=new T.MeshBasicMaterial();
  const mesh=new T.Mesh(geometry,mat);
  mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  const segments=Array.from({length:max},()=>({}));
  let n=0;
  batches.push({
    begin(){n=0;},
    end(){
      mesh.visible=n>0;
      if(!n)return;
      if(!mat.map){mat.map=enamel();mat.needsUpdate=true;}
      for(let j=0;j<n;j++) {
        const {p,w,i}=segments[j];
        for(let end=0;end<2;end++) {
          const step=end?1:-1;
          const next=j+step>=0&&j+step<n&&segments[j+step].i===i+step?segments[j+step].p:null;
          const yaw=next?(p.yaw+next.yaw)*.5:p.yaw;
          const cs=Math.cos(yaw),sn=Math.sin(yaw);
          const x=next?(p.x+next.x)*.5:p.x+step*sn*2.5;
          const y=next?(p.y+next.y)*.5:p.y;
          const z=next?-(p.z+next.z)*.5:-p.z-step*cs*2.5;
          for(let k=0;k<rows;k++) {
            const row=profile[k],dx=row[0]===null?0:w+row[0];
            const left=(4*j+end)*rows+k,right=left+rows*2;
            positions.setXYZ(left,x-cs*dx,y+row[1],z-sn*dx);
            positions.setXYZ(right,x+cs*dx,y+row[1],z+sn*dx);
            const u=((i&1)+end)*.5;
            uv.setXY(left,u,row[2]*.1);uv.setXY(right,u,row[2]*.1);
          }
        }
      }
      for(const a of [positions,uv]) {
        a.clearUpdateRanges();a.addUpdateRange(0,n*rows*4*a.itemSize);a.needsUpdate=true;
      }
      geometry.setDrawRange(0,n*12*(rows-1));
    }
  });
  return (p,w,i)=>{
    if(n>=max)return;
    const segment=segments[n++];segment.p=p;segment.w=w;segment.i=i;
  };
}

export function tunnelKit(scene,batch,batches) {
  const strip=lining(scene,batches);
  const details=batch(scene,new T.BoxGeometry(),320,new T.MeshBasicMaterial());
  const mat=new T.MeshBasicMaterial();
  const doors=batch(scene,new T.PlaneGeometry(),10,mat);
  batches.push(details,doors);
  return (p,w,i,d,low)=>{
    strip(p,w,i);
    if(d>(low?80:155))return;
    if(i%2===0)for(const side of [-1,1]) {
      details.add(p,side*(w+1.30),1.29,.11,.19,.4,0x323e47);
      details.add(p,side*(w+1.23),1.29,.055,.12,.34,0xffc343);
      details.add(p,side*(w-.56),6.49,.08,.45,.14,0x2a333e);
    }
    if(i%12===0) {
      if(!mat.map){mat.map=emergency();mat.needsUpdate=true;}
      details.add(p,w+1.26,2.24,.28,2.44,1.73,0x27333d);
      doors.add(p,w+1.1,2.24,1.67,2.36,1,0xffffff,0,-Math.PI/2);
      details.add(p,w+1.04,3.52,.45,.092,1.78,0x343943);
      details.add(p,w+.86,3.46,.077,.059,1.65,0xd1ffdf);
    }
  };
}
