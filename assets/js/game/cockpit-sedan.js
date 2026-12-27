// 轎車的鈑金、曲面內飾與方向盤。座艙座標 +x 是左手，+z 是車頭。
import * as T from 'three';
import { part, polished, leather, rounded, beam, pipe, oval, slab } from './cockpit-trim.js';

const steel = polished(0x767d86), black = 0x08090b, pad = leather(0x1c1d21);
const { sin, cos, PI, exp } = Math;

// 相鄰截面共用頂點，避免拋光表面沿著分段出現折線。
function loft(rows, columns, point) {
  const p = [], idx = [];
  for (let i=0; i<=rows; i++) for (let j=0; j<=columns; j++) {
    p.push(...point(i/rows, j/columns));
    if (!i || !j) continue;
    const a = p.length/3-1, b = a-columns-1;
    idx.push(b-1,a-1,a,b-1,a,b);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p,3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

export function bonnet(g, paint) {
  const point = (t,x) => {
    const u = Math.abs(x), w = .959 - .116*t**4;
    // 中央隆起、折線、輪拱與引擎蓋前緣連成一體。
    const spine = exp(-(((u-.36-.18*t)/.056)**2));
    const haunch = exp(-(((u-.79)/.135)**2));
    return [w*x,1.035-.039*t-.109*t**3-.028*u*u-.08*u**10+.035*haunch-.011*spine,1.12+1.137*t-.12*t*x*x];
  };
  part(g,loft(16,64,(t,u)=>point(t,u*2-1)),paint);
  for (const d of [-1,1]) {
    pipe(g,Array.from({length:9},(_,i)=>point(i/8,d*(.746-.029*i/8))),.00165,black);
  }
}

export function pillar(g, d) {
  const bottom = new T.Vector3(d*.95,1.045,1.152), top = new T.Vector3(d*.823,1.803,.359);
  const axis = top.clone().sub(bottom).normalize();
  const cross = new T.Vector3(1,0,0).cross(axis).normalize();
  const side = axis.clone().cross(cross).normalize();
  // A 柱底部與儀表台相連，圓角隨高度漸縮。
  const point = (t, angle, outset=0) => {
    const w = .036 + .053*(1-t)**7 + .023*t**11;
    return bottom.clone().lerp(top,t)
      .addScaledVector(side,(w+outset)*cos(angle))
      .addScaledVector(cross,(.033+outset)*sin(angle) + .017*sin(PI*t))
      .toArray();
  };
  part(g,loft(12,18,(t,q)=>point(t,-q*2*PI)),leather(0x424349));
  for (const [angle,r,color] of [[-.99,.006,black],[-.68,.001,0x212125],[3.72,.008,black],[4.02,.001,0x19181b]]) {
    pipe(g,Array.from({length:11},(_,i)=>point(i/10,angle,.0005)),r,color);
  }
  // 內側三角飾板與車窗橡膠密封條
  oval(g,pad,d*.949,1.077,.947,.047,.093,.175).rotation.x = -.13;
  pipe(g,[[d*.938,1.092,-.45],[d*.937,1.089,.41],[d*.941,1.096,.793],[d*.95,1.142,1.059]],.013,black);
  rounded(g,.15,.084,1.98,.041,pad,d*.959,1.038,.089);
  pipe(g,[[d*.891,1.064,-.42],[d*.89,1.066,.43],[d*.898,1.07,.67],[d*.928,1.079,.798]],.004,steel);
}

export function crashPad(g) {
  // 圓滑上緣、收邊與雙排車縫。
  const shape = new T.CatmullRomCurve3([
    [1.23,1.067],[1.03,1.099],[.84,1.122],[.728,1.124],
    [.676,1.113],[.654,1.087],[.647,1.04],[.666,1.024],
  ].map(([z,y])=>new T.Vector3(0,y,z)));
  const point = (t,x) => {
    const p = shape.getPoint(t);
    return [x,p.y+.009*x*x,p.z+.031*x**4];
  };
  part(g,loft(32,16,(t,u)=>point(t,.96-1.92*u)),leather(0x202127));
  for (const a of [.666,.695]) {
    pipe(g,Array.from({length:13},(_,i)=>point(a,i*.15-.9)),.0009,0x08080a);
    for (let j=0;j<158;j++) {
      const x = -.89+j*.0113;
      if ((x>-.21 && x<.59)) continue;
      const p = point(a,x);
      slab(g,.007,.0013,.0015,0x84807a,x,p[1]+.00055,p[2]-.00084);
    }
  }
}

// 玻璃、黑色膠框、烤漆外殼沿用同一組曲線。從後方攝影機擷取分區再左右翻轉。
export function wingMirror(parent, d, K, scooter=false) {
  const s = new T.Shape();
  s.moveTo(-.116,-.038);
  s.quadraticCurveTo(-.12,.03,-.071,.051);
  s.quadraticCurveTo(-.011,.083,.07,.072);
  s.quadraticCurveTo(.126,.069,.116,.008);
  s.quadraticCurveTo(.113,-.064,.073,-.067);
  s.quadraticCurveTo(.039,-.072,-.091,-.061);
  s.quadraticCurveTo(-.115,-.061,-.116,-.038);
  for (const [z,r,mat] of [[.015,.014,K.paint],[-.007,.009,black],[-.01,.003,polished(0x2b2c30)]]) {
    const geo = new T.ExtrudeGeometry(s,{depth:.019,bevelSize:r,bevelThickness:r,bevelSegments:3,curveSegments:5});
    const mesh = part(parent,geo,mat,0,0,z);
    mesh.scale.x = d;
  }
  // 玻璃朝向駕駛，並依左右鏡各自設定取樣範圍。
  const face = new T.ShapeGeometry(s,9), { position,uv } = face.attributes;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i);
    uv.setXY(i,.5+d*(.224+x*(scooter?2.05:1.78)),.5+y*6.25);
  }
  const pane = part(parent,face,K.rear,0,0,-.017);
  pane.rotation.y = PI; pane.scale.x = -d;
  if (scooter) parent.scale.setScalar(.87);
}

// 方向盤綁線直接使用薄片，避免每一針分別建立圓柱體。
function seam(wheel) {
  const n = 182, positions = [], indices = [];
  for (let i=0;i<n;i++) {
    const a = i*2*PI/n, b=a+.021;
    for (const [u,r] of [[a,.181],[b,.181],[b,.1825],[a,.1825]]) {
      const y = r*sin(u);
      positions.push(r*cos(u),y<-.139 ? -.139+(y+.139)*.38 : y,-.016);
    }
    const k = 4*i;
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3)); geo.setIndex(indices);
  geo.computeVertexNormals();
  part(wheel,geo,0xb8a390);
}

function hub(wheel) {
  const s = new T.Shape();
  s.moveTo(-.061,.029);
  s.quadraticCurveTo(0,.050,.061,.029);
  s.quadraticCurveTo(.079,.023,.065,-.008);
  s.lineTo(.042,-.048);
  s.quadraticCurveTo(.032,-.065,0,-.065);
  s.quadraticCurveTo(-.032,-.065,-.042,-.048);
  s.lineTo(-.065,-.008); s.quadraticCurveTo(-.079,.023,-.061,.029);
  for (const [m,z,bevel] of [[steel,-.005,.014],[leather(0x18191e),-.018,.013]]) {
    part(wheel,new T.ExtrudeGeometry(s,{depth:.023,bevelSize:bevel,bevelThickness:bevel,bevelSegments:5,curveSegments:6}),m,0,0,z);
  }
  // 銀色雙翼車徽與暗色琺瑯底
  oval(wheel,polished(0x040507),0,-.001,-.031,.031,.015,.0045);
  for (const d of [-1,1]) {
    pipe(wheel,[[0,-.014,-.033],[d*.024,-.008,-.034],[d*.03,0,-.032],[d*.022,.009,-.034],[0,.012,-.033]],.00145,polished(0xa9b1b8));
    for (let i=0;i<2;i++) {
      beam(wheel,[d*.002,-.006+i*.006,-.0357],[d*(.014+i*.006),.002+i*.003,-.0356],.002,.002,polished(0xbac2cb));
    }
  }
}
export function steeringWheel(col) {
  const wheel = new T.Group(); col.add(wheel);
  const ring = (r,w,mat,z=0,a=0,span=2*PI) => {
    const geo = new T.TorusGeometry(r,w,16,Math.max(6,Math.ceil(19*span)),span).rotateZ(a);
    const p = geo.attributes.position;
    for (let i=0;i<p.count;i++) if (p.getY(i)<-.139) p.setY(i,-.139+(p.getY(i)+.139)*.38);
    geo.computeVertexNormals(); part(wheel,geo,mat,0,0,z);
  };
  ring(.194,.019,leather(0x17191e));
  ring(.1805,.0012,black,-.013);
  seam(wheel);
  for (const d of [-1,1]) {
    ring(.194,.021,leather(0x121317),0,(d>0?0:PI)-.54,1.08);
    for (const a of [-.54,.54]) ring(.194,.0213,black,0,(d>0?0:PI)+a-.01,.02);
    oval(wheel,pad,d*.174,.056,.001,.023,.038,.021).rotation.z=d*.27;
    beam(wheel,[d*.041,-.014,.008],[d*.181,.006,.004],.053,.031,black);
    beam(wheel,[d*.048,-.04,-.007],[d*.178,-.017,-.005],.008,.007,steel);
    beam(wheel,[d*.02,-.055,.008],[d*.046,-.16,.004],.021,.023,steel);
    beam(wheel,[d*.02,-.055,-.004],[d*.046,-.16,-.008],.011,.007,black);
    rounded(wheel,.095,.047,.018,.007,polished(0x080a0d),d*.124,-.001,-.012);
    for (const x of [.099,.146]) for (const y of [-.011,.01]) {
      rounded(wheel,.021,.017,.005,.002,black,d*x,y,-.0215);
      if (x<.12) {
        slab(wheel,.007,.0013,.001,0xb7bfc9,d*x,y,-.0245);
        if (y>0) slab(wheel,.0013,.006,.001,0xb7bfc9,d*x,y,-.0245);
      } else {
        for (const s of [-1,1]) slab(wheel,.005,.0014,.001,0xb7bfc9,d*x+s*.002,y,-.0245).rotation.z=-s*Math.sign(y)*.65;
      }
    }
    // 滾輪、撥片
    part(wheel,new T.CylinderGeometry(.006,.006,.019,16),steel,d*.123,0,-.022).rotation.z = PI/2;
    for (let i=-4;i<=4;i++) slab(wheel,.0007,.005,.001,black,d*.123+.0019*i,0,-.028);
    rounded(wheel,.016,.052,.009,.004,polished(0x343844),d*.145,.013,.042).rotation.z = d*.22;
  }
  hub(wheel);
  return wheel;
}
