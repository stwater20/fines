import * as T from 'three';
import { GATES, END, ZONES, LANE, offset, height, yaw, pitch, lamp, random } from './road.js';
import { asphalt, noiseMap, glows, signs, sky, facades, concrete, harbor } from './materials.js';
import { createWheel } from './wheel.js';
import { createFleet } from './cars.js';

const color = new T.Color();
const v = (s, x, h) => [offset(s) + x, height(s) + h, -s];
const full = [0, 0, 1, 1];
function panel(i, rows, fraction = 1) {
  const u = i % 4 / 4, t = 1 - ((i >> 2) + 1) / rows;
  return [u + .002, t + .002, u + .248, t + (1 / rows - .002) * fraction];
}

// Static meshes are grouped by material and distance, including all the
// individual windows, rail reflectors, bridge stays, and lamp flares.
class Batch {
  constructor() {
    this.p = []; this.c = []; this.uv = []; this.idx = [];
  }
  quad(a, b, c, d, col, rect = full, shade = 1) {
    const n = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    const [u, v, w, h] = rect;
    this.uv.push(u, v, w, v, w, h, u, h);
    const {r, g, b: blue} = color.set(col).multiplyScalar(shade);
    for (let i = 0; i < 4; i++) this.c.push(r, g, blue);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  // A stem between arbitrary coordinates with four solid sides.
  beam(a, b, w, col, depth = w) {
    const dir = new T.Vector3().subVectors(new T.Vector3(...b), new T.Vector3(...a)).normalize();
    const u = new T.Vector3(Math.abs(dir.x) > .8 ? 0 : 1, 0, Math.abs(dir.x) > .8 ? 1 : 0).cross(dir).normalize();
    const z = dir.clone().cross(u).multiplyScalar(w / 2);
    u.multiplyScalar(depth / 2);
    const edge = (p, i) => {
      const q = new T.Vector3(...p).addScaledVector(u, i & 2 ? 1 : -1).addScaledVector(z, (i + 1) & 2 ? 1 : -1);
      return q.toArray();
    };
    for (let i = 0; i < 4; i++) this.quad(edge(a, i), edge(a, i+1), edge(b, i+1), edge(b, i), col, full, [.57, .75, 1, .86][i]);
  }
  box(x, y, z, w, h, d, col, rect = full) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const corners = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
    for (let i = 0; i < 4; i++) {
      const [l, f] = corners[i], [r, b] = corners[(i+1) % 4];
      this.quad([l,y,f],[r,y,b],[r,y+h,b],[l,y+h,f],col,rect,i % 2 ? .53 : 1);
    }
    this.quad([x0,y+h,z1],[x1,y+h,z1],[x1,y+h,z0],[x0,y+h,z0],col,rect,.76);
  }
  glow(p, r, col) { this.quad(p,p,p,p,col,[-r,-r,r,r]); }
  finish(parent, mat) {
    if (!this.idx.length) return;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.idx);
    const mesh = new T.Mesh(geo, mat);
    parent.add(mesh);
  }
}

function roadway(b, start) {
  const { solid, lights, road } = b;
  for (let s = start; s < start + 160; s += 4) {
    const tunnel = s >= 3100 && s < 3900, bridge = s >= 1320 && s < 2100;
    const end = s + 4;
    const strip = (x, y, x1, y1, col) =>
      b.wall.quad(v(s,x,y),v(end,x,y),v(end,x1,y1),v(s,x1,y1),col,[s,y,end,y1]);
    road.quad(v(s,-16,0),v(s,6.6,0),v(end,6.6,0),v(end,-16,0),0xffffff,[-16,s,6.6,end]);
    for (const x of [-15.94, -6.3, 6.27]) {
      const side = x === 6.27 ? -1 : 1, center = x === -6.3;
      const lit = tunnel ? 0x688199 : 0x76788a;
      const l = x + .31 * side, k = x + .155 * side;
      strip(l, 0, l, .12, 0x31303e); strip(l, .12, k, .43, lit);
      strip(k, .43, k, .83, lit); strip(k,.83,x-.145*side,.83,0xbbb6ac);
      strip(x-.145*side,.83,x-.275*side,0,0x494554);
      const base = v(s,k+.02*side,.53);
      solid.box(...base,.08,.1,.2,side > 0 ? 0xffb640 : 0xf6eece);
      if (s % 8 === 0) {
        const x1 = center ? -5.74 : x - .55 * Math.sign(x);
        solid.box(...v(s,x1,.008),.13,.024,.08,center ? 0xffb938 : 0xdfebff);
      }
      if (!center && !tunnel) {
        solid.beam(v(s,x,.83), v(s,x,1.24), .09, 0x737483);
        strip(x,1.12,x,1.23,bridge ? 0x92edff : 0x767583);
        strip(x,1.23,x+.1,1.23,0xddd6cf);
      }
    }
    if (tunnel) {
      strip(-16,6.8,6.6,6.8,0x343848);
      for (const x of [-15.9,6.46]) {
        const k = x > 0 ? -1 : 1;
        strip(x,0,x,6.8,0x83828b);
        strip(x+.04*k,1.48,x+.04*k,1.97,0x117e9e);
        strip(x+.04*k,2.1,x+.04*k,2.2,0xffc450);
        strip(x,4.8,x+2*k,6.8,0x515568);
        solid.beam(v(s,x+.055*k,.83),v(s,x+.055*k,4.9),.04,0x424253);
        if (s % 48 === 0) solid.box(...v(s,x+.15*k,.8),.26,1.58,1.4,0xe5402b);
      }
      for (const x of [-12,-4,3.8]) {
        strip(x-.3,6.7,x+.3,6.7,0x101520);
        if (s % 12 !== 0) {
          strip(x-.16,6.66,x+.16,6.66,0xf3fcff);
          lights.glow(v(s,x,6.56),1.8,0x73acdf);
        }
      }
    } else if (s % 32 === 16 || s % 32 === -16) {
      const side = Math.cos((s-16)*Math.PI/32) > 0 ? 1 : -1;
      const x = 6.27 * side, tip = x - side * 2.24;
      solid.beam(v(s,x,.81),v(s,x,8.22),.146,0x938997);
      solid.beam(v(s,x,8.22),v(s,x-side*.56,8.98),.125,0xbbb1ae);
      solid.beam(v(s,x-side*.56,8.98),v(s,tip,9.16),.103,0xddb284);
      solid.box(...v(s,tip,9.02),1,.17,.35,0xd9a978);
      solid.box(...v(s,tip,8.96),.85,.056,.27,0xfff6c7);
      lights.glow(v(s,tip,8.87),4.5,0xffad56);
      if (side < 0) {
        solid.beam(v(s,x,8.22),v(s,x-2.5,9.16),.11,0x938997);
        lights.glow(v(s,x-2.5,9),3.2,0xffb976);
      }
    }
  }
}

function gantry(b, s, i, lane, preview = false) {
  const { solid, boards, lights } = b;
  for (const x of [-6.31,6.32]) {
    for (const z of [-.51,.51]) solid.beam(v(s+z,x,.4),v(s+z,x,7.5),.17,0x908e97);
    for (let y = 1; y < 7; y++) solid.beam(v(s-.51,x,y),v(s+.51,x,y+1),.085,0x9998a2);
  }
  for (const h of [5.4,7.35]) solid.beam(v(s,-6.3,h),v(s,6.3,h),.16,0xc2b7a7);
  for (let x = -6; x < 6; x++) solid.beam(v(s,x,5.4),v(s,x+1,7.35),.07,0x958c78);
  for (let j = 0; j < 3; j++) {
    const x = (j-1) * LANE, lit = lane == null || lane === j;
    const corner = (dx, h) => v(s-.25,x+dx,h);
    solid.box(...v(s,x,5.35),3.62,2.02,.34,0x303a42);
    boards.quad(corner(-1.77,5.41),corner(1.77,5.41),corner(1.77,7.32),corner(-1.77,7.32),
      lit ? 0xffffff : 0xabbdd0,panel(i+(lit ? 0 : 6),8));
    solid.box(...v(s-.45,x,7.47),1.6,.08,.12,0xe5fafa);
    lights.glow(v(s-.55,x,7.5),.8,0x84b8da);
    if (lit && !preview && lane != null) {
      for (const side of [-1,1]) {
        solid.beam(v(s,x+side*1.52,.02), v(s-8,x+side*1.52,.02), .08, 0x69ffcd);
      }
      solid.beam(v(s,x-1.5,.04),v(s,x+1.5,.04),.11,0x61ffd5);
    }
  }
}

function structures(b,start) {
  const { solid, lights, boards } = b;
  const within = s => s >= start && s < start+160;
  const stops = [...GATES, END];
  stops.forEach((g,i) => {
    if (within(g.at)) gantry(b,g.at,i,g.lane);
    if (within(g.at-225) && g.lane != null) gantry(b,g.at-225,i,g.lane,true);
  });
  if (within(57)) gantry(b,57,0,GATES[0].lane,true);
  for (const [at,limit] of ZONES) {
    const s = at || 29;
    if (!within(s)) continue;
    solid.beam(v(s,6.18,.78),v(s,6.18,3.6),.085,0xadb6c1);
    const [u,t,w,h] = panel(20+(limit-70)/10,8);
    boards.quad(v(s-.1,5.57,2.66),v(s-.1,6.79,2.66),v(s-.1,6.79,3.88),v(s-.1,5.57,3.88),
      0xffffff,[u+.062,t,w-.062,h]);
  }
  for (const s of [3100,3900]) if (within(s)) {
    solid.box(...v(s,-4.5,6.8),34,9,6,0x303446);
    for (const x of [-19,9.6]) solid.box(...v(s,x,-3),6,10,6,0x333647);
    solid.box(...v(s,-4.5,7.7),34,.26,6.1,0x48dadb);
  }
  for (const s of [1480,1710,1940]) if (within(s)) {
    // Cable-stayed viaduct. The two pylons meet over the median.
    for (const side of [-1,1]) {
      const far = side > 0 ? 6.9 : -16.7, top = -4.9 + side * 2.15;
      solid.beam(v(s,far,-16),v(s,far,11),1.4,0x658096,2);
      solid.beam(v(s,far,10.5),v(s,top,48),1.5,0x90b9cc,2);
      solid.beam(v(s-1.05,far,10.5),v(s-1.05,top,48),.19,0x7efaff);
      solid.beam(v(s,top,48),v(s,top,53),1.42,0x4cd1ec,2);
      lights.glow(v(s,top,54),3.5,0xff3824);
      for (const dir of [-1,1]) for (let n=0;n<11;n++) {
        const ax = top + (far-top)*n*.046;
        const anchor = s + dir * (108-8*n);
        solid.beam(v(s,ax,48-n*1.725),v(anchor,far,1.3),.103,0xffd697);
        solid.box(...v(anchor,far,-.45),1.65,1.84,.74,0x677c98);
      }
    }
    solid.beam(v(s,-11,32),v(s,1.2,32),1.32,0x688ea3);
  }
}

function skyline(b, start) {
  const { solid, towers, boards, lights } = b;
  const rand = random(start + 13099);
  const trim = [0x66dfff, 0xff6e82, 0xdfacff, 0xffc364, 0x7ff5de];
  for (let s = start; s < start + 160; s += 32) {
    if (s > 3190 && s < 3780) continue;
    const bay = (s > 1290 && s < 2110) || s > 4320;
    for (const side of [-1,1]) for (let row=0;row<3;row++) {
      if (row === 0 && (bay || rand() < .26)) continue;
      const dist = (side < 0 ? 40 : 30) + row * 58 + rand() * 12 + (bay ? 94 : 0);
      const x = offset(s) + side * dist, z = -s-12;
      const w = 13 + rand()*15, d = 15 + rand()*14;
      const h = 16 + (row ? 88 : 36)*rand()**2, y = -17;
      const k = Math.floor(rand()*8), tint = trim[Math.floor(rand()*trim.length)];
      towers.box(x,y,z,w,h,d,row===2 ? 0xbec8de : 0xffffff,panel(k,2,h/114));
      const roof = y+h;
      solid.box(x,roof,z,w+.2,.57,d+.2,0x262639);
      solid.box(x+w*.19,roof,z,w*.42,2+rand()*4,d*.46,0x292b41);
      if (rand()<.6) solid.box(x,roof+.125,z,w+.24,.22,d+.23,tint);
      if (k % 2) for (const dx of [-1,1]) solid.box(x+dx*w*.48,y,z+d*.5,.2,h,.18,tint);
      if (h > 53) {
        solid.box(x,roof,z,.35,7,.35,0x5a5261);
        lights.glow([x,roof+7.25,z],1.45,0xff392e);
      }
      if (!row && h>23 && rand()<.69) {
        const a = w*.42, l = Math.min(roof-8, 2+rand()*8), f=z+d/2+.2;
        boards.quad([x-a,l,f],[x+a,l,f],[x+a,l+a,f],[x-a,l+a,f],0xffffff,panel(12+Math.floor(rand()*8),8));
      }
    }
  }
  // A tiered glass landmark with a lit crown.
  for (const [s, side] of [[286,1],[1130,-1],[2515,1],[4590,-1]]) {
    if (s < start || s >= start+160) continue;
    const x = offset(s)+side*125;
    towers.box(x,-20,-s,36,58,36,0xdbfcff,panel(5,2,.6));
    for (let n=0;n<7;n++) {
      const w=30-n*1.3, y=38+n*13;
      towers.box(x,y,-s,w,13,w,0xc3f7ff,panel(1,2,.135));
      solid.box(x,y+12,-s,w+.3,.85,w+.3,0x52ffc5);
      for (const side of [1,-1]) solid.box(x+w*.48*side,y,-s+w/2,.4,13,.4,0x7dffe9);
    }
    solid.box(x,129,-s,9,12,9,0xaffff4);
    solid.box(x,140,-s,1.2,24,1.2,0xb0caff);
    lights.glow([x,165,-s],5,0xff3536);
  }
}

export function createWorld() {
  const scene = new T.Scene();
  const wheels = [createWheel(scene,97,-1690), createWheel(scene,-118,-4940)];
  const noise = noiseMap(), dome = sky(noise), water = harbor(noise);
  scene.fog = new T.FogExp2(0x454569, .0044);
  const moon = new T.DirectionalLight(0xffeece, 1.6);
  moon.position.set(35,52,10);
  scene.add(dome, water, moon, new T.HemisphereLight(0xabbfff,0x8a7088,1.35));
  const fleet = createFleet(scene);
  const matte = map => new T.MeshBasicMaterial({map, side:T.DoubleSide, vertexColors:true});
  const mats = { solid: matte(null), wall: concrete(noise), towers: matte(facades()), lights: glows(), boards: matte(signs()), road: asphalt(noise) };
  const chunks = new Map();
  function load(i) {
    const group = new T.Group(), b = {};
    for (const key in mats) b[key] = new Batch();
    const start = i * 160;
    roadway(b,start); structures(b,start); skyline(b,start);
    for (const key in mats) b[key].finish(group,mats[key]);
    scene.add(group);
    chunks.set(i,group);
  }
  const oncoming = Array.from({length: 16}, (_,i) => ({id: i+40,type: (i*3)%4}));
  function update(t) {
    const index = Math.floor(t.s/160);
    for (let i=index-2;i<=index+3;i++) if (!chunks.has(i)) load(i);
    for (const [i,g] of chunks) if (i < index-2 || i > index+3) {
      scene.remove(g);
      for (const mesh of g.children) mesh.geometry.dispose();
      chunks.delete(i);
    }
    for (const spin of wheels) spin(t.time);
    water.position.z = -t.s;
    water.material.uniforms.time.value = t.time;
    dome.position.set(offset(t.s),height(t.s),-t.s);
    mats.road.uniforms.rider.value.set(t.x,t.s);
    function place(c,s,x,dir) {
      c.x = offset(s)+x; c.y = height(s)+.015; c.z = -s;
      c.yaw = yaw(s) + (dir < 0 ? Math.PI : 0);
      c.pitch = pitch(s)*dir; c.lamp = lamp(s);
      return c;
    }
    const cars = t.cars.filter(c=>c.s-t.s<370).map(c=>place({...c},c.s,c.x,1));
    oncoming.forEach((c,i)=>{
      const d = ((i*32 - t.time*(20 + i%2*3) - t.s) % 512 + 512) % 512;
      cars.push(place(c,t.s+d-126,i%2 ? -9 : -12.7,-1));
    });
    fleet.update(cars);
  }
  return {scene, update};
}
