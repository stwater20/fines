// Static mesh batches. The tunnel lining is lit independently of the sun, so
// the daylight cycle can't turn an enclosed tube black or cast trees inside.
import * as THREE from 'three';
import { Geo, box, beam, cyl, plum, text, arrow, rr, TW, rng } from './kit.js';
import { PORTAL, EXIT, BORE, HALF_BORE, JUNCTION, PLAZA } from './hsuehshan.js';

// The rows of lamps reflect at a different point for each camera angle.
// Two flat strips share a shader. No scene copy or per-lamp light sources.
function tunnelFloor() {
  const floor = new Geo();
  for (const z of [BORE, -BORE]) {
    const a = z - HALF_BORE, b = z + HALF_BORE;
    floor.quad([PORTAL,.05,a], [PORTAL,.05,b], [EXIT,.05,b], [EXIT,.05,a]);
  }
  return floor.mesh(new THREE.ShaderMaterial({
    uniforms: { bounds: { value: new THREE.Vector3(PORTAL, EXIT, BORE) } },
    vertexShader: `varying vec3 pos;
      void main(){ pos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 bounds;
      varying vec3 pos;
      void main(){
        float side = sign(pos.z) * bounds.z;
        float edge = abs(pos.z - side);
        float entry = 1.0 - smoothstep(0.0, 28.0, min(pos.x-bounds.x,bounds.y-pos.x));
        float tracks = smoothstep(.12,.46,abs(abs(edge-2.5)-.83));
        vec3 base = mix(vec3(.027,.036,.056),vec3(.06,.071,.092), entry);
        base *= .86 + .14*tracks;
        base += vec3(.017,.03,.028) * smoothstep(3.4,5.2,edge);
        vec2 lamp = pos.xz + (pos.xz-cameraPosition.xz)*(6.55 / max(.6,cameraPosition.y-.05));
        float rail = abs(abs(lamp.y-side)-4.34);
        float falloff = 1.0/(1.0+.018*dot(lamp-pos.xz,lamp-pos.xz));
        float glow = 1.0/(1.0+rail*rail*1.6);
        float lampRow = .78 - .22*cos((lamp.x-bounds.x)*1.256637);
        base += vec3(.16,.098,.047) * lampRow * glow * falloff;
        gl_FragColor = vec4(base,1.0);
      }`
  }));
}

// Axial jet fans, baked into the same mesh as the concrete vault.
function fan(geo, x, z) {
  const ring = (dx, r, i) => [x+dx, 7.12+Math.cos(i*Math.PI/8)*r, z+Math.sin(i*Math.PI/8)*r];
  for (let i=0;i<16;i++) {
    geo.quad(ring(-2,.58,i),ring(2,.58,i),ring(2,.58,i+1),ring(-2,.58,i+1),undefined,i<5||i>11 ? 0x415368 : 0x82939f);
    for (const end of [-2,2]) {
      geo.quad(ring(end,.58,i),ring(end,.48,i),ring(end,.48,i+1),ring(end,.58,i+1),undefined,0xc3cac8);
      geo.tri(ring(end,0,0),ring(end,.48,i),ring(end,.48,i+1),0x0d1927);
      if (i%2===0) beam(geo,ring(end*1.01,.1,i+2),ring(end*1.01,.47,i),.074,0x405461);
    }
  }
  for (const dx of [-1.4,1.4]) box(geo,x+dx,8,z,.15,1.65,.15,0x657178);
}

export function buildTunnel(scene, B, S, colliders) {
  scene.add(tunnelFloor());
  const lining = new Geo(), R = rng(60316);
  const arch = (x, center, r, i) => [x, 2.6 + Math.sin(i * Math.PI / 20) * r, center + Math.cos(i * Math.PI / 20) * r];
  const panel = (id, zh, en, route = false) => S.region('hs-' + id, 416, 112, (g, w, h) => {
    g.fillStyle = route ? TW.fwy : '#073d43'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f7f4db'; g.lineWidth = 4; rr(g, 6, 6, w - 12, h - 12, 7); g.stroke();
    if (route) plum(g, 60, 56, 42, 5);
    const cx = route ? 255 : 208, space = route ? 275 : 374;
    text(g, zh, cx, 40, space, 50, '#fffcf1');
    text(g, en, cx, 83, space, 24, '#fffcf1', { weight: 700 });
  });
  const open = S.region('hs-green', 80, 80, g => {
    g.fillStyle = '#142333'; g.fillRect(0, 0, 80, 80);
    arrow(g, 40, 35, 31, Math.PI, '#49ffb5', .36);
  });
  const closed = S.region('hs-red', 80, 80, g => {
    g.fillStyle = '#142333'; g.fillRect(0, 0, 80, 80);
    g.strokeStyle = '#ff4845'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(17, 17); g.lineTo(63, 63); g.moveTo(17, 63); g.lineTo(63, 17); g.stroke();
  });
  const entrance = panel('portal', '雪 山 隧 道', 'Hsuehshan Tunnel', true);
  const outbound = panel('out', '頭城　宜蘭', 'Toucheng    Yilan', true);
  const inbound = panel('back', '晴空市區', 'Qingkong City', true);
  const message = S.region('hs-led', 480, 72, (g, w, h) => {
    g.fillStyle = '#121821'; g.fillRect(0, 0, w, h);
    text(g, '保持車距　禁止變換車道', 240, 36, 455, 40, '#ffca52');
  });
  const wall = (x0, x1, z0, z1) => colliders.boxes.push({ x0, x1, z0, z1, kind: 'wall' });
  const strip = (a, b, z, w, color, y = .082) =>
    lining.quad([a,y,z],[a,y,z+w],[b,y,z+w],[b,y,z],undefined,color);
  // Narrow median and an open apron past the exit. Eastbound drivers can
  // return from the destination without turning across the opposing lanes.
  const end = PLAZA + 12;
  wall(JUNCTION + 6, end, -1.72, 1.72);
  box(B.solid, (JUNCTION + 6 + end) / 2, .45, 0, end - JUNCTION - 6, .9, 3.4, 0xbebfbc);
  for (const dir of [1, -1]) {
    const z = dir * BORE, yaw = -dir * Math.PI / 2, start = dir > 0 ? PORTAL : EXIT;
    const verge = dir * (BORE + HALF_BORE);
    wall(JUNCTION + 5, end, Math.min(verge, verge + dir), Math.max(verge, verge + dir));
    wall(PORTAL, EXIT, Math.min(verge, dir * 72), Math.max(verge, dir * 72));
    for (const [a, b] of [[JUNCTION, PORTAL], [EXIT, end]]) {
      box(B.solidNS, (a+b)/2, -.035, z, b-a, .14, HALF_BORE * 2, 0x526074);
      box(B.solid, (a+b)/2, .52, verge, b-a, 1.04, .44, 0xb5bab9);
      for (let x = a + 1; x < b; x += 8) {
        strip(x, Math.min(x+4,b), z-.08, .16, 0xfff9e2);
        box(lining, x, .83, verge - dir*.235, .44, .18, .05, 0xffb239);
      }
    }
    // Concrete headwalls follow the crown rather than filling the opening.
    for (const [x, d] of [[PORTAL, 1], [EXIT, -1]]) {
      const front = -d * Math.PI / 2;
      for (let i=0; i<20; i++) {
        const a=arch(x,z,HALF_BORE,i), b=arch(x,z,HALF_BORE,i+1);
        const c=arch(x,z,7.12,i), e=arch(x,z,7.12,i+1);
        lining.quad(a,b,e,c,undefined,i%2 ? 0xadb9b7 : 0xbcc8c4);
        lining.quad(c,e,[x,12.8,e[2]],[x,12.8,c[2]],undefined,0xd7d9cf);
        beam(lining,arch(x-.08*d,z,HALF_BORE,i),arch(x-.08*d,z,HALF_BORE,i+1),.15,0x233741);
      }
      for (const side of [-1,1]) {
        box(lining,x+d*.12,1.3,z+side*6.69,.25,2.6,.88,0xaabaa9);
        box(lining,x+d*.55,6.4,z+side*7.56,1.1,12.8,.88,0xd7d9cf);
        box(lining,x+d*.04,1.45,z+side*7.25,.24,2.9,.68,0x1c2330);
        for(let y=.25;y<2.9;y+=.64) box(lining,x-d*.11,y,z+side*7.25,.11,.32,.67,0xffc220);
        S.rect(x-.38*d, 6.7, z+side*2.5, 1.32, 1.32, front, dir===d ? open : closed);
      }
      // Cast-concrete lintel and teal trim above each tube.
      box(lining,x+.65*d,12.93,z,1.9,.35,16.1,0x495857);
      box(lining,x-.15*d,12.7,z,.3,.13,16,0x007b70);
      for (const s of [-1,1]) {
        box(lining,x-.09*d,11.34,z+6.29*s,.16,2.88,.055,0xa8b9b9);
        box(lining,x-.17*d,11.33,z+6.87*s,.34,.6,.28,0x526369);
        box(lining,x-.36*d,11.24,z+6.87*s,.06,.34,.21,[2.6,1.8,.8]);
      }
      const wing = z + dir*8;
      for (let n=0;n<6;n++) {
        const h = 12.6-n*1.68;
        box(B.solidNS,x+d*.81,h/2,wing+dir*(n*2+1),1.6,h,2.02,n%2 ? 0x728381 : 0x81908a);
        box(B.solidNS,x+d*.56,h,wing+dir*(n*2+1),2.1,.52,2.09,0x3d7953);
      }
      S.rect(x-.26*d,11.18,z,10.2,2.73,front,dir===d ? entrance : (d===1 ? inbound : outbound),.32);
    }
    // Two parallel luminaire rails, service ducts and an arched concrete vault.
    for (let i=0;i<20;i++) {
      const color = [0x66717b,0x545e68,0x47505c,0x384251,0x2a3341,0x212836,0x1d2432,0x181f2d,0x161c27,0x161d29][Math.min(i,19-i)];
      lining.quad(arch(PORTAL,z,HALF_BORE,i),arch(EXIT,z,HALF_BORE,i),arch(EXIT,z,HALF_BORE,i+1),arch(PORTAL,z,HALF_BORE,i+1),undefined,color);
    }
    for (let x=PORTAL;x<=EXIT;x+=15) {
      for(let i=0;i<20;i++) beam(lining,arch(x,z,6.20,i),arch(x,z,6.20,i+1),.095,0x111b29);
    }
    for (const side of [-1,1]) {
      const edge = z + side * HALF_BORE;
      strip(JUNCTION,end,z+side*4.98-.09,.18,0xf3f0de,.096);
      strip(PORTAL,EXIT,z+side*.15-.06,.12,0xfffcf0,.096);
      box(lining,500,1.35,edge,300,2.7,.16,0xa2afb0);
      box(lining,500,.29,edge-side*.45,300,.53,1.1,0x485264);
      box(lining,500,1.52,edge-side*.12,300,.36,.055,0x008487);
      box(lining,500,1.85,edge-side*.12,300,.075,.055,0xe9f5e1);
      box(lining,500,2.66,edge-side*.17,300,.22,.18,0x263747);
      box(lining,500,6.78,z+side*4.34,300,.24,.49,0x161c22);
      for(let x=PORTAL+2.5; x<EXIT; x+=5) {
        box(lining,x,1.55,edge-side*.1,.043,2,.025,0x697887);
        box(lining,x,.39,edge-side*1.02,.19,.14,.09,[1.65,.83,.15]);
        const bright = x < PORTAL+30 || x > EXIT-30;
        box(lining,x,6.6,z+side*4.34,bright ? 3.7 : 2.35,.15,.33,[3.6,2.38,1.25]);
      }
    }
    for (const d of [37, 148, 255]) {
      for (const side of [-1,1]) fan(lining, start+d*dir, z+side*1.16);
    }
    for (let x=PORTAL+2.5;x<EXIT;x+=5) box(lining,x,.108,z,.2,.04,.16,[1.6,1.7,1.65]);
    // Two groups of three pavement chevrons, 50 game metres apart.
    for (const d of [25,75,125,175,225,275]) {
      const x = start + d*dir;
      for (const lane of [z-2.5,z+2.5]) {
        for (const s of [-1,1]) {
          const edge = lane+1.15*s;
          lining.quad([x,.087,lane],[x-1.8*dir,.087,edge],[x-2.4*dir,.087,edge],[x-.6*dir,.087,lane],undefined,0xd0d5c8);
        }
      }
    }
    for (let d=25; d<EXIT-PORTAL; d+=50) {
      const x = start + dir*d;
      box(lining,x,1.59,z+dir*5.98,1.24,1.88,.48,0xca3832);
      box(lining,x,2.37,z+dir*5.7,.92,.13,.09,[3,.21,.08]);
      box(lining,x,1.55,z+dir*5.725,.56,.16,.05,0xfff2e2);
      box(lining,x,1.55,z+dir*5.725,.16,.56,.055,0xfff2e2);
      box(lining,x-.39*dir,1.15,z+dir*5.71,.08,.36,.07,0x232e37);
      box(lining,x,2.15,z+dir*5.73,1.1,.07,.08,0x7b2224);
      // Vertical safety beacons on the cross-passage side.
      box(lining,x,1.5,z-dir*6.05,1.65,2.5,.32,0x14665c);
      box(lining,x,1.52,z-dir*5.84,1.32,2.32,.13,0x354b55);
      box(lining,x,1.46,z-dir*5.75,.92,.08,.11,0xb7ebd5);
      box(lining,x,2.88,z-dir*5.93,1.65,.27,.58,[.12,2.1,1.2]);
    }
    for (const d of [70,205]) {
      const x=start+d*dir;
      box(lining,x,7.45,z,.2,1.85,.23,0x101921);
      S.rect(x,6.43,z,7.8,1.17,yaw,message);
    }
    for(const dy of [2.85,4.6]) {
      const n=dy>4 ? 90 : 70;
      S.shape(start-dir*.65,dy,z+dir*7.22,1.6,1.6,yaw,n===90 ? S.speedMax(n) : S.speedMin(n),S.discBack());
    }
  }
  // Green cut slopes beside both portal faces; the crown is closed from above.
  box(B.solidNS,500,11.22,0,299,3.1,32,0x6d805e);
  for (let x = PORTAL+12; x < EXIT; x+=24) {
    const radius = R.range(26,42);
    const ridge = Math.max(PORTAL+radius, Math.min(EXIT-radius, x));
    cyl(B.solidNS,ridge,10,0,3,radius,R.range(17,39),9,R.pick([0x31735c,0x468558,0x5b9964]));
    for (const side of [-1,1]) {
      const z=side*R.range(49,56);
      cyl(B.solidNS,x,-1,z,4,32,R.range(34,78),8,R.pick([0x367557,0x4c8659,0x336550]));
    }
  }
  // Continue the road into the distance past the playable destination.
  box(B.solidNS,end+55,-.035,0,110,.14,29,0x526074);
  S.rect(end,6.1,BORE,8.2,2.2,-Math.PI/2,outbound);
  box(B.solid,end+.2,6.2,BORE,.16,.24,13,0x687982);
  for(const side of [-1,1]) {
    box(B.solid,end+.2,3.1,BORE+side*6.4,.2,6.2,.2,0x687982);
    strip(end,end+110,side*13,.18,0xf3f0de);
    strip(end,end+110,side*1.5,.18,0xffce47);
    for(let x=end;x<end+105;x+=8) strip(x,x+4,side*BORE,.16,0xfff9e2);
    for(let i=0;i<13;i++) {
      const x = EXIT + 12 + i*12, z = side*R.range(24,39), h = R.range(5,14);
      box(B.solid,x,h/2,z,10,h,9,R.pick([0xd9c7ab,0xb8bec2,0xf0d5c0]));
      box(B.solid,x,h,z,10.6,.6,9.6,0x546773);
      for(let y=2;y<h-1;y+=3) box(B.solid,x-5.02,y,z,.12,1.5,6,0x526074);
      cyl(B.solidNS,x,0,18*side,.22,.32,3,6,0x674834);
      cyl(B.solidNS,x,2,18*side,.5,2.3,R.range(4,7),7,0x498b58);
    }
    cyl(B.solidNS,end+190,-1,side*58,8,106,72,9,0x49836c);
  }
  for(const x of [PORTAL,EXIT]) for (const side of [1,-1]) {
    for(let i=0;i<23;i++) {
      const tx=x+R.range(-27,27), tz=side*R.range(17,36);
      cyl(B.solidNS,tx,0,tz,.16,.33,3,6,0x674834);
      cyl(B.solidNS,tx,2,tz,.3,2.4,R.range(4,9),7,R.pick([0x2e7958,0x498b58,0x68a350]));
    }
  }
  // Advance guide sign on Zhongxiao East Road, where the ring and route 5 meet.
  S.rect(JUNCTION-16,5.7,3,6.1,1.64,-Math.PI/2,entrance);
  box(B.solid,JUNCTION-16,3.1,7,.18,6.2,.18,0x687982);
  box(B.solid,JUNCTION-16,6.1,4,.15,.15,6.2,0x687982);
  // Baked bounce from the amber strips softens the faceted ceiling.
  for (let i=0;i<lining.p.length;i+=3) {
    const x=lining.p[i], y=lining.p[i+1], edge=Math.abs(Math.abs(lining.p[i+2])-BORE);
    if (x<=PORTAL || x>=EXIT || y<2.7 || edge>HALF_BORE+.01) continue;
    const glow=.095/(1+((edge-4.34)**2+(y-6.6)**2)*.7);
    lining.c[i]+=glow; lining.c[i+1]+=glow*.65; lining.c[i+2]+=glow*.28;
  }
  const material = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  scene.add(lining.mesh(material,{receive:false}));
}
