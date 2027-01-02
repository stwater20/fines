import * as T from 'three';
import { guidanceDistance } from './drive.js';

// Each assembly is a single mesh. Bake the trim, stitch lines, switches and
// vent slats into vertex colours so only the wheel needs a moving transform.
function assembly(parent, material) {
  const positions=[], normals=[], colours=[];
  function add(g,colour,x=0,y=0,z=0,angle=0) {
    if(g.index) g=g.toNonIndexed();
    if(angle) g.rotateZ(angle);
    g.translate(x,y,z);
    const c=new T.Color(colour);
    const p=g.attributes.position, n=g.attributes.normal;
    for(let i=0;i<p.count;i++) {
      positions.push(p.getX(i),p.getY(i),p.getZ(i));
      normals.push(n.getX(i),n.getY(i),n.getZ(i));
      colours.push(c.r,c.g,c.b);
    }
  }
  function block(c,x,y,z,w,h,d,angle=0) {
    add(new T.BoxGeometry(w,h,d),c,x,y,z,angle);
  }
  function trim(c,x,y,z,w,h,d,r,b=.002,angle=0) {
    const a=w/2, v=h/2, s=new T.Shape();
    s.moveTo(-a+r,v);
    s.lineTo(a-r,v);s.quadraticCurveTo(a,v,a,v-r);
    s.lineTo(a,-v+r);s.quadraticCurveTo(a,-v,a-r,-v);
    s.lineTo(-a+r,-v);s.quadraticCurveTo(-a,-v,-a,-v+r);
    s.lineTo(-a,v-r);s.quadraticCurveTo(-a,v,-a+r,v);
    add(new T.ExtrudeGeometry(s,{depth:d,bevelSegments:2,bevelThickness:b,
      bevelSize:b,curveSegments:3}),c,x,y,z-d/2,angle);
  }
  function pipe(c,path,r,steps=16,sides=8,loop=false) {
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)),loop);
    add(new T.TubeGeometry(curve,steps,r,sides,loop),c);
  }
  function finish() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    parent.add(new T.Mesh(g,material));
  }
  return {block,trim,pipe,finish};
}

function steering(parent,material) {
  const column=new T.Group(), wheel=new T.Group();
  column.position.set(0,-.359,.195);
  column.rotation.x=-.15;
  column.add(wheel);parent.add(column);
  const {trim,pipe,block,finish}=assembly(wheel,material);
  const arc=(r,z,start,end,n)=>Array.from({length:n+1},(_,i)=>{
    const a=start+(end-start)*i/n;
    return [Math.sin(a)*r, Math.max(-.875,Math.cos(a))*r, z];
  });
  // Flat-bottom leather rim, inset seam and a centre marker that moves
  // with the wheel. Its rotation is deliberately easy to judge in a turn.
  pipe(0x20232b,arc(.19,0,0,Math.PI*2*47/48,47),.021,72,14,true);
  pipe(0x78553e,arc(.179,.018,-2.5,2.5,32),.0012,48,5);
  pipe(0xf2ae49,arc(.19,0,-.048,.048,2),.0218,3,16);
  for(const side of [-1,1]) {
    pipe(0x13181e,arc(.19,0,side*.98,side*2.12,16),.022,20,14);
    for(const a of [.98,2.12])pipe(0x555b61,arc(.19,0,side*(a-.01),side*(a+.01),2),.0223,2,14);
    // Alloy spokes, piano-black switch pods and raised thumb switches.
    trim(0x999da4,side*.119,-.006,-.004,.135,.046,.016,.02,.004,side*.16);
    trim(0x13181f,side*.12,-.001,.006,.116,.044,.022,.016,.003,side*.16);
    trim(0x3f4652,side*.117,0,.019,.033,.025,.005,.007,.002,side*.16);
    for(let k=-1;k<=1;k++)block(0xbec3c9,side*.117,k*.005,.024,.015,.0013,.001,side*.16);
    for(const j of [-1,1])block(0xb2e9f3,side*.147,j*.008+.004,.021,.008,.002,.002);
    block(0xb2e9f3,side*.147,.012,.021,.002,.008,.002);
    pipe(0x93989e,[[side*.048,-.04,.004],[side*.022,-.102,.001],[side*.03,-.154,0]],.011,8);
  }
  trim(0x0b0f14,0,-.007,.004,.161,.132,.039,.062,.008);
  trim(0x292d35,0,-.004,.024,.147,.114,.02,.053,.008);
  // Two brushed facets form the same forward chevron on every wheel.
  for(const side of [-1,1])block(side===1?0xe2e5e9:0xb8bfc6,side*.011,.002,.043,.026,.005,.002,-side*.49);
  finish();
  return wheel;
}

function fascia(parent,material,paint) {
  const {trim,pipe,block,finish}=assembly(parent,material);
  // The hood and scuttle converge at the foot of the windscreen.
  block(paint,0,-.235,-.238,2.65,.069,.074);
  block(0x0c0f12,0,-.239,-.19,3.85,.07,.074);
  trim(0x323942,0,-.346,-.091,4,.269,.25,.061,.013);
  trim(0x191f27,0,-.477,.004,4,.334,.144,.034,.009);
  block(0x819aa4,0,-.33,.083,4,.009,.009);
  block(0x0a0e13,0,-.351,.083,4,.032,.012);
  block(0x79c4d7,0,-.339,.09,4,.002,.002);
  for(const side of [-1,1]) {
    // Vents with recessed vanes and a metallic adjustment tab.
    const x=side===1?.712:-.383;
    trim(0x868c90,x,-.279,.052,.26,.067,.024,.027);
    trim(0x0c1016,x,-.279,.057,.252,.061,.027,.026);
    for(let i=-2;i<=2;i++)block(0x383e45,x,-.279+i*.01,.074,.232,.003,.008);
    block(0x939ba0,x,-.279,.083,.039,.008,.01);
    block(0x0c1016,side*.154,-.347,.105,.23,.017,.016,side*.13);
    trim(0x242933,side*.231,-.336,.11,.055,.026,.023,.012);
    block(0x858c96,side*.242,-.336,.123,.003,.023,.003);
  }
  // Deep binnacle and a satin bevel around the cluster glass.
  trim(0x10151d,0,-.266,.012,.391,.182,.129,.061,.008);
  trim(0x525966,0,-.262,.083,.362,.152,.017,.046,.005);
  trim(0x070c13,0,-.262,.093,.355,.146,.019,.044);
  pipe(0x343942,[[-.218,-.241,.065],[-.166,-.188,.093],[0,-.174,.094],
    [.166,-.188,.093],[.218,-.241,.065]],.013,24);
  trim(0x525965,.421,-.236,.069,.285,.15,.038,.017,.003);
  trim(0x080d15,.421,-.236,.093,.278,.144,.008,.014);
  finish();
}

function glazing(parent,material) {
  const frame=new T.Group();parent.add(frame);
  const {pipe,finish}=assembly(frame,material);
  for(const side of [-1,1]) {
    const edge=[[.586*side,.28,-.052],[.513*side,-.076,-.043],[.424*side,-.211,-.045]];
    pipe(0x12161b,edge,.044,10);
    pipe(0x393f47,edge.map(([x,y,z])=>[x+.016*side,y,z+.017]),.042,10);
  }
  finish();
  return frame;
}

// The two thin blades pivot behind the A pillars. Keep droplets outside the
// swept area, using a single alpha sprite for the lens and reflected sky.
function windshield(parent,material) {
  const blade=new T.Group();
  const {block,finish}=assembly(blade,material);
  block(0x101319,-.142,0,0,.284,.007,.008);
  block(0x20252a,-.165,.006,0,.225,.004,.007,.049);
  block(0x15191f,-.259,.01,0,.035,.013,.011);
  block(0x080c10,-.301,.018,-.005,.414,.005,.006,.016);
  block(0x414951,-.301,.02,-.002,.397,.0015,.003,.016);
  finish();
  const other=blade.clone();
  blade.position.set(.174,-.218,-.12);
  other.position.set(.703,-.218,-.12);
  const lens=document.createElement('canvas');
  lens.width=lens.height=48;
  const ctx=lens.getContext('2d');
  const g=ctx.createRadialGradient(22,27,1,24,24,22);
  g.addColorStop(0,'#95a2b51b');g.addColorStop(.54,'#a8cde160');
  g.addColorStop(.85,'#112037a5');g.addColorStop(1,'#1e334900');
  ctx.fillStyle=g;ctx.fillRect(0,0,48,48);
  ctx.fillStyle='#f8ffffcf';
  for(const [x,y,r] of [[19,15,4.5],[14,20,2.5],[31,36,3]]) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  const map=new T.CanvasTexture(lens);
  map.colorSpace=T.SRGBColorSpace;
  const drops=new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),96);
  parent.add(blade,other,drops);
  const matrix=new T.Matrix4();
  let lastWidth=0;
  return (width,rain,t)=>{
    blade.visible=other.visible=drops.visible=rain>.015;
    if(!blade.visible)return;
    if(lastWidth!==width) {
      lastWidth=width;
      let seed=314159;
      const random=()=>((seed=seed*16807%2147483647)/2147483647);
      for(let i=0;i<drops.count;i++) {
        const size=.003+.015*random()**3;
        const x=(i%2?-1:1)*(.405+.092*random());
        const y=.04+random()*.56;
        matrix.makeScale(size,size*(1+random()*.6),1);
        matrix.setPosition(x*width*1.16,y,-.16);
        drops.setMatrixAt(i,matrix);
      }
      drops.instanceMatrix.needsUpdate=true;
      drops.computeBoundingSphere();
    }
    drops.material.opacity=.84*rain;
    drops.position.y=.002*Math.sin(t*1.3);
    const cycle=Math.min(1,(t*.69%1)/.79);
    blade.rotation.z=other.rotation.z=-1.27*Math.sin(Math.PI*cycle)**2*rain;
  };
}

// One small texture, shared by both screens. Cruise on a straight section
// doesn't trigger an upload until an actual readout changes.
function displays(parent) {
  const canvas=document.createElement('canvas');
  canvas.width=832;canvas.height=160;
  const c=canvas.getContext('2d');
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;
  const screen=new T.MeshBasicMaterial({map:texture});
  const geometry=new T.BufferGeometry();
  const vertices=[],uv=[],faces=[];
  function panel(x,y,z,w,h,u,v) {
    const i=vertices.length/3;
    for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      vertices.push(x+dx*w/2,y+dy*h/2,z);
      uv.push((dx<0?u:v)/canvas.width,(dy+1)/2);
    }
    faces.push(i,i+1,i+2,i,i+2,i+3);
  }
  panel(0,-.262,.106,.295,.094,1,511);
  panel(.421,-.236,.101,.25,.122,513,831);
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  parent.add(new T.Mesh(geometry,screen));
  function text(s,x,y,size,colour,width=256) {
    c.font='bold '+size+'px Arial, sans-serif';
    c.fillStyle=colour;c.fillText(s,x,y,width);
  }
  function arrow(x,y,angle,colour) {
    c.save();c.translate(x,y);c.rotate(angle);
    c.fillStyle=colour;c.beginPath();
    c.moveTo(0,-23);c.lineTo(20,16);c.lineTo(0,8);c.lineTo(-20,16);
    c.closePath();c.fill();c.restore();
  }
  c.textAlign='center';c.textBaseline='middle';
  let key='';
  return (trip,braking,wide)=>{
    const speed=Math.round(trip.speed),limit=trip.limit;
    const turn=trip.signal>0&&trip.elapsed%.66<.33?trip.turn:0;
    const next=wide?trip.next:null;
    const m=next?next.s-trip.s:trip.remaining;
    const dist=wide?guidanceDistance(m):'';
    const target=next?next.label.split('・')[0]:'行程終點';
    const state=braking||trip.guard?'BRAKE':trip.follow?'ACC':trip.cruise?'SET':'D';
    const signature=[speed,limit,turn,state,target,dist].join('|');
    if(key===signature)return;
    key=signature;
    c.fillStyle='#070c13';c.fillRect(0,0,832,160);
    const accent=speed>limit?'#ff5841':'#79edff';
    // Digital cluster with red speed warning, posted limit and live signals.
    for(let i=0;i<=34;i++) {
      const x=i*8.5-144.5;
      c.fillStyle=i*5<=speed?accent:'#263444';
      c.fillRect(256+x,4+x*x*.00172,6,i%2?6:11);
    }
    text(speed,256,80,107,speed>limit?accent:'#f1f9ff');
    text('km/h',256,141,24,'#c1d4e4');
    text(state==='BRAKE'?'(!)':state,108,83,state==='D'?50:34,state==='BRAKE'?'#ff523b':'#6eead3',70);
    c.beginPath();c.arc(405,82,36,0,Math.PI*2);
    c.fillStyle='#f2f4f3';c.fill();c.strokeStyle='#ed3f38';c.lineWidth=9;c.stroke();
    text(limit,405,86,36,'#101820',57);
    if(turn)arrow(256+turn*104,130,turn*Math.PI/2,'#7aff7c');
    if(wide) {
      c.fillStyle='#132131';c.fillRect(513,0,319,160);
      c.fillStyle='#1a3444';c.fillRect(531,12,282,68);
      arrow(568,47,0,'#70ecff');
      text(target,696,49,36,'#eff8ff',201);
      text(dist,675,123,48,'#85f3ef');
    }
    texture.needsUpdate=true;
  };
}

export function createCabin(renderer,save={}) {
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(53,1,.08,3);
  camera.position.z=1;
  const sky=new T.HemisphereLight(0xcfe4ff,0xa5b1bc,1.85);
  const key=new T.DirectionalLight(0xfff1dc,2);
  key.position.set(-.58,1,.67);scene.add(sky,key);
  const material=new T.MeshPhongMaterial({vertexColors:true,specular:0x282b31,shininess:32});
  fascia(scene,material,save.color??0xff4438);
  const wheel=steering(scene,material),frame=glazing(scene,material);
  const update=displays(scene);
  let previous,previousTime=0,heading=0,aspectRatio=0,curve=0,pitch=0,wipers;
  function draw(trip,dt,steer,night,aspect,braking,rain=0) {
    if(aspectRatio!==aspect) {
      aspectRatio=aspect;
      // Keep the top of the dashboard near 67% height in both orientations,
      // while fitting a complete rim across the narrowest phone screens.
      const scale=Math.min(1,aspect*1.56);
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(.5/scale));
      camera.setViewOffset(aspect,1,0,-.17*(1-scale),aspect,1);
      frame.scale.x=aspect/scale;
    }
    const angle=trip.heading||0;
    if(previous!==trip||Math.abs(trip.elapsed-previousTime)>.25) {
      previous=trip;heading=angle;curve=0;pitch=0;
      wheel.rotation.z=0;
    }
    previousTime=trip.elapsed;
    const delta=angle-heading;heading=angle;
    const bend=Math.atan2(Math.sin(delta),Math.cos(delta))/Math.max(.004,dt);
    curve+=(T.MathUtils.clamp(bend*.34,-.23,.23)-curve)*(1-Math.exp(-5*dt));
    const target=T.MathUtils.clamp(-steer*.64-curve,-.65,.65);
    wheel.rotation.z+=(target-wheel.rotation.z)*(1-Math.exp(-13*dt));
    pitch+=((braking&&trip.speed>1 ? .005 : 0)-pitch)*(1-Math.exp(-7*dt));
    camera.position.y=pitch+Math.sin(trip.elapsed*27)*Math.min(1,trip.speed/110)*.0008;
    sky.intensity=1.8-night*.94;
    key.color.setHex(night>.7?0x9dcaff:night>.3?0xffbe88:0xfff1dc);
    key.intensity=2.3-night*1.97;
    if(rain&&!wipers)wipers=windshield(scene,material);
    wipers?.(frame.scale.x,rain,trip.elapsed);
    update(trip,braking,aspect>.6);
    const autoClear=renderer.autoClear;
    try {
      renderer.autoClear=false;
      renderer.clearDepth();
      renderer.render(scene,camera);
    } finally {
      renderer.autoClear=autoClear;
    }
  }
  return {draw};
}
