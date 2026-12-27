// Stylised vehicles, pedestrians and labels
import * as THREE from 'three';
import { toon, box, outline, canvasTex, FONT, OUTLINE } from './toon.js';
import { sedan, fastback, scooter, ambulance, camper, wheelModel, decals, HEAD as S_HEAD, TAIL as S_TAIL, LEFT, RIGHT } from './models.js';
import { bakedToon, bakeGroup, rgb } from './fleet.js';
import { addLampGlow, alloyWheel, coachwork } from './vehicle-finish.js';

const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.38, 14);
wheelGeo.rotateZ(Math.PI / 2);
const capGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.4, 10).rotateZ(Math.PI / 2);
const glass = () => toon(0x3d5a8c);
export const HEAD = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.7) });
export const TAIL = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.028, 0.021) });
const IND_OFF = new THREE.MeshBasicMaterial({ color: 0x8a6a2a });
const IND_ON = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.2) });

function textTex(text, bg, fg, w = 256, h = 64, size = 40) {
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = fg; c.font = `900 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 2);
  });
}
function sidePanels(g, tex, width, len, y, z = 0, h = 0.6) {
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, h), new THREE.MeshBasicMaterial({ map: tex }));
    p.position.set(s * (width / 2 + 0.012), y, z); p.rotation.y = s * Math.PI / 2; g.add(p);
  }
}

/** headlights, tail lights, indicators and wheels. Vehicle faces local +z. */
function addRunningGear(g, { w = 2.1, front = 2.16, back = -2.16, y = 0.85, wheelZ = [1.4, -1.35], wheelX = 1.02, wheelR = 1 } = {}) {
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), HEAD);
    h.position.set(s * (w / 2 - 0.37), y, front); g.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), TAIL);
    t.position.set(s * (w / 2 - 0.37), y, back); g.add(t);
  }
  const indicators = { left: [], right: [] };
  for (const s of [-1, 1]) for (const z of [front + 0.01, back - 0.01]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.2, .16, .06), IND_OFF);
    m.position.set(s * (w / 2 - 0.07), y - .23, z); g.add(m);
    indicators[s > 0 ? 'left' : 'right'].push(m); // local +x is the driver's left
  }
  const wheels = [];
  const wmat = toon(0x2b2b38);
  for (const z of wheelZ) for (const s of [-1, 1]) {
    const wh = new THREE.Mesh(wheelGeo, wmat);
    wh.position.set(s * wheelX, .44, z);
    wh.scale.multiplyScalar(wheelR);
    outline(wh, 1.08); wh.add(new THREE.Mesh(capGeo, toon(0xe8e8f0)));
    g.add(wh); wheels.push(wh);
  }
  g.userData.indicators = indicators;
  g.userData.wheels = wheels;
}

function finish(g) {
  g.traverse(o => { if (o.isMesh && o.material && o.material.side === THREE.FrontSide && !o.material.isMeshBasicMaterial) o.castShadow = true; });
  return g;
}

// The sports car and its two special editions share the night-ride profile.
function sportsCar(color, racing = false) {
  return modelGroup(fastback({ bare:true, racing }), { c1:color });
}

let numberPlate;
function plates(g, height) {
  numberPlate ??= new THREE.MeshBasicMaterial({ map: canvasTex(384,128,(c,w,h) => {
    c.fillStyle='#eef3ed'; c.fillRect(0,0,w,h);
    c.strokeStyle='#526073'; c.lineWidth=6; c.strokeRect(4,4,w-8,h-8);
    c.fillStyle='#111925'; c.font='800 104px Arial, sans-serif';
    c.textAlign='center'; c.fillText('FIN-2026',w/2,109,343);
    for (const x of [36,w-36]) { c.beginPath(); c.arc(x,19,6,0,7); c.fill(); }
  }) });
  for (const dir of [-1,1]) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.46,.16),numberPlate);
    label.position.set(0,dir<0 ? height : .413,dir*2.163);
    if (dir<0) label.rotation.y=Math.PI;
    g.add(label);
  }
}

/* ------------------------------------------------------------------ single vehicles from models.js */
/** mesh of the lamp triangles painted with one slot */
function lampMesh(lamps, slot, mat) {
  const p = [];
  for (const i of lamps.i) if (lamps.s[i] === slot) p.push(lamps.p[i * 3], lamps.p[i * 3 + 1], lamps.p[i * 3 + 2]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}
/** a model as an ordinary group with turning wheels: { c1, c2, c3 } paint, wheels: { x, r, z: [front, back] } */
function modelGroup({ body, lamps, decal, gear }, colors, { x = 0.93, r = 0.37, z = [1.34, -1.32] } = gear || {}) {
  const g = new THREE.Group(), paint = [[1, 1, 1], ...['c1', 'c2', 'c3'].map(k => rgb(colors[k] ?? 0xffffff))];
  const geo = body.build(), c = geo.attributes.color;
  body.s.forEach((slot, k) => { const q = paint[slot]; c.setXYZ(k, c.getX(k) * q[0], c.getY(k) * q[1], c.getZ(k) * q[2]); });
  const shell = new THREE.Mesh(geo, bakedToon()); shell.castShadow = shell.receiveShadow = true;
  g.add(shell, new THREE.Mesh(body.outline(), OUTLINE));
  g.add(lampMesh(lamps, S_HEAD, HEAD), lampMesh(lamps, S_TAIL, TAIL));
  const left = lampMesh(lamps, LEFT, IND_OFF), right = lampMesh(lamps, RIGHT, IND_OFF); g.add(left, right);
  if (!decal.empty) g.add(new THREE.Mesh(decal.build(), new THREE.MeshBasicMaterial({ map: decals().tex })));
  if (gear) plates(g, gear.plateY);
  const wheels = [];
  for (const wz of z) for (const s of [-1, 1]) {
    if (gear?.alloy) {
      const w = alloyWheel(s);
      w.scale.multiplyScalar(r/.44); w.position.set(s*x,r,wz);
      g.add(w); wheels.push(w); continue;
    }
    const m = wheelModel(r, 0.25, s), w = new THREE.Mesh(m.build(), bakedToon());
    w.position.set(s * x, r, wz); w.rotation.order = 'YXZ'; w.castShadow = true; w.add(new THREE.Mesh(m.outline(0.03), OUTLINE)); g.add(w); wheels.push(w);
  }
  g.userData = { indicators: { left: [left], right: [right] }, wheels, shell, wheelRadius: r };
  return g;
}

/** sedan facing +z */
export function makeCar(color = 0xff8fb1, { police = false, roofColor, taxi = false } = {}) {
  const g = modelGroup(sedan({ bare: true, taxi, d: taxi ? decals().d : null }), { c1: police ? 0xf6f8ff : color, c2: roofColor });
  if (police) {
    sidePanels(g, canvasTex(1024, 128, (c, w, h) => {
      c.fillStyle = '#1b4fc4'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.fillRect(0, h - 16, w, 6);
      for (let k = 0; k < 8; k++) for (const x of [k * 20, w - 160 + k * 20]) { c.fillStyle = k % 2 ? '#ffffff' : '#e8343a'; c.fillRect(x, 12, 20, 40); c.fillStyle = k % 2 ? '#e8343a' : '#ffffff'; c.fillRect(x, 52, 20, 40); }
      c.fillStyle = '#ffffff'; c.font = `900 78px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('警察 POLICE', w / 2, h / 2);
    }), 1.85, 3.35, 0.68, 0, 0.32);
    addBeacon(g, 1.576, -0.36, [4, 0.3, 0.4], [0.3, 0.8, 4.5]);
  }
  return g;
}

function addBeacon(g, y, z, c1, c2) {
  const bar = box(1.4, 0.22, 0.42, 0x333849, { t: 0.04 }); bar.position.set(0, y, z); g.add(bar);
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.44), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c1) }));
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.44), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c2) }));
  a.position.set(-0.36, y + 0.03, z); b.position.set(0.36, y + 0.03, z);
  g.add(a, b);
  g.userData.beacon = { red: a, blue: b };
}

export const makeTaxi = () => makeCar(0xffc91f, { taxi: true });

export function makePickup() {
  const g = new THREE.Group();
  const col = 0xe6eef8;
  const cab = box(2.0, 1.55, 1.7, col, { t: 0.07 }); cab.position.set(0, 1.2, 1.4); g.add(cab);
  const win = box(1.8, 0.62, 0.1, glass(), { outline: false }); win.position.set(0, 1.62, 2.26); g.add(win);
  const stripe = box(2.04, 0.2, 1.74, 0x2a6fd7, { outline: false }); stripe.position.set(0, 0.9, 1.4); g.add(stripe);
  const chassis = box(2.0, 0.3, 4.4, 0x5a6078, { t: 0.05 }); chassis.position.set(0, 0.55, 0.1); g.add(chassis);
  const bed = box(2.0, 0.12, 2.7, 0xd8dde8, { t: 0.05 }); bed.position.set(0, 0.76, -0.75); g.add(bed);
  for (const s of [-1, 1]) { const side = box(0.1, 0.5, 2.7, col, { t: 0.04 }); side.position.set(s * 0.95, 1.05, -0.75); g.add(side); }
  const tail = box(2.0, 0.5, 0.1, col, { t: 0.04 }); tail.position.set(0, 1.05, -2.1); g.add(tail);
  const cab2 = new THREE.SphereGeometry(0.42, 10, 8);
  const cm = toon(0x9be37a);
  for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(cab2, cm); c.position.set(-0.55 + (i % 3) * 0.55, 1.15 + (i > 5 ? 0.35 : 0), -0.2 - Math.floor(i / 3) * 0.7); outline(c, 1.1); g.add(c); }
  addRunningGear(g, { front: 2.26, back: -2.11, y: 0.75, wheelZ: [1.35, -1.25] });
  return finish(g);
}

export function makeGarbage() {
  const g = new THREE.Group();
  const yel = 0xffc21f;
  const cab = box(2.2, 1.8, 1.8, yel, { t: 0.08 }); cab.position.set(0, 1.35, 2.0); g.add(cab);
  const win = box(2.0, 0.7, 0.1, glass(), { outline: false }); win.position.set(0, 1.8, 2.92); g.add(win);
  const body = box(2.3, 2.3, 3.8, yel, { t: 0.09 }); body.position.set(0, 1.65, -0.85); g.add(body);
  const band = box(2.34, 0.35, 3.84, 0x2f7d4a, { outline: false }); band.position.set(0, 1.0, -0.85); g.add(band);
  const hopper = box(2.2, 1.4, 0.7, 0x4a5068, { t: 0.06 }); hopper.position.set(0, 1.0, -3.0); g.add(hopper);
  sidePanels(g, textTex('晴空市清潔隊', '#ffc21f', '#174a2a', 256, 64, 38), 2.3, 3.2, 2.1, -0.85, 0.8);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.2) })); lamp.position.set(0, 2.35, 2.0); g.add(lamp);
  addRunningGear(g, { w: 2.2, front: 2.92, back: -3.36, y: 0.75, wheelZ: [1.9, -0.6, -2.0], wheelX: 1.07, wheelR: 1.1 });
  g.userData.radius = 2.7;
  return finish(g);
}

export function makeItasha() {
  const g = makeCar(0xffb3d9);
  const tex = canvasTex(512, 128, (c) => {
    const gr = c.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#ff8fc8'); gr.addColorStop(0.5, '#b49cff'); gr.addColorStop(1, '#7fd8ff');
    c.fillStyle = gr; c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#fff';
    for (let i = 0; i < 26; i++) { const x = (i * 97) % 512, y = (i * 53) % 128, r = 4 + (i % 4) * 3; star(c, x, y, r); }
    c.font = `900 54px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 8; c.strokeStyle = '#ff4f9a'; c.strokeText('罰單物語 ♡', 256, 66); c.fillText('罰單物語 ♡', 256, 66);
  });
  sidePanels(g, tex, 1.85, 3.48, 0.68, 0, 0.34);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.6, 2.2), transparent: true, opacity: 0.55 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.08; g.add(glow);
  g.userData.underglow = glow;
  return g;
}
function star(c, x, y, r) {
  c.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.fill();
}

export function makeGold() {
  const g = makeCar(0xffcf4a), shell = g.userData.shell;
  shell.material = shell.material.clone(); shell.material.emissive = new THREE.Color(0x4a2f00);
  const emb = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#b2362f'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#ffe7a8'; c.font = `900 80px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('罰', 64, 70); }) }));
  emb.rotation.x = -Math.PI / 2; emb.position.set(0, 0.955, 1.42); emb.rotation.x += 0.12; g.add(emb);
  return g;
}

function makeMikan() {
  const g = sportsCar(0xff8124);
  // 屋頂的貓耳從前後都看得到，內耳使用較薄的三角形。
  const earShape = new THREE.Shape();
  earShape.moveTo(-.32, 0);
  earShape.quadraticCurveTo(-.08, .61, 0, .59);
  earShape.quadraticCurveTo(.08, .61, .32, 0);
  earShape.closePath();
  const shell = new THREE.ExtrudeGeometry(earShape, { depth: .16, bevelThickness: .04, bevelSize: .04, bevelSegments: 3 });
  const inner = new THREE.ShapeGeometry(earShape);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(shell, toon(0xff9933));
    ear.position.set(side * .454, 1.34, -.078);
    ear.scale.setScalar(.59);
    ear.rotation.z = -side * .3;
    outline(ear, 1.075);
    g.add(ear);
    for (const face of [-1, 1]) {
      const pink = new THREE.Mesh(inner, toon(0xffaba4));
      pink.scale.setScalar(.6);
      pink.rotation.y = face > 0 ? 0 : Math.PI;
      pink.position.set(0, .08, .08 + face * .125);
      ear.add(pink);
    }
  }
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(.466,.466), new THREE.MeshBasicMaterial({
    transparent: true, map: canvasTex(128, 128, c => {
      c.fillStyle = '#502213'; star(c, 64, 64, 64);
      c.fillStyle = '#ffda38'; star(c, 64, 64, 49);
    }),
  }));
  sticker.rotation.x = -Math.PI / 2;
  sticker.position.set(0, 1.368, -.395);
  g.add(sticker);
  return g;
}

/** the player's car: static parts merged; lamps and wheels stay separate */
export function makeSkin(id, color) {
  const g = skin(id, color);
  g.userData.live = new Set([HEAD, TAIL]);
  bakeGroup(g);
  g.traverse(m => {
    if (m.isMesh && m.material === bakedToon()) m.material = coachwork();
  });
  addLampGlow(g, HEAD, TAIL);
  return g;
}
function skin(id, color) {
  switch (id) {
    case 'mikan': return makeMikan();
    case 'sky': return sportsCar(0x19aefa, true);
    case 'taxi': return makeTaxi();
    case 'camper': return modelGroup(camper({ bare: true }), { c1: 0x35b7a6, c2: 0xfff6e2 }, { x: 0.96, r: 0.37, z: [1.36, -1.34] });
    case 'pickup': return makePickup();
    case 'garbage': return makeGarbage();
    case 'itasha': return makeItasha();
    case 'gold': return makeGold();
    default: return sportsCar(color ?? 0xff4238);
  }
}

export function makeAmbulance() {
  const g = modelGroup(ambulance({ bare: true }), { c1: 0xffffff }, { x: 0.98, r: 0.4, z: [1.75, -1.5] });
  const tex = canvasTex(512, 192, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 192); c.fillStyle = '#e8323f';
    c.fillRect(36, 74, 116, 44); c.fillRect(72, 38, 44, 116);
    c.font = `900 82px ${FONT}`; c.textBaseline = 'middle'; c.fillText('救護車', 190, 78);
    c.font = `800 40px ${FONT}`; c.fillText('119 AMBULANCE', 190, 148);
  });
  sidePanels(g, tex, 2.13, 3.0, 1.95, -0.72, 1.12);
  addBeacon(g, 2.78, 0.7, [4, 0.3, 0.4], [3, 3, 3]);
  return g;
}

const rp = (a) => a[Math.floor(Math.random() * a.length)];

export function setIndicators(car, left, right, on) {
  const ind = car.userData.indicators;
  if (!ind) return;
  ind.left.forEach(m => (m.material = left && on ? IND_ON : IND_OFF));
  ind.right.forEach(m => (m.material = right && on ? IND_ON : IND_OFF));
}

const SKIN = [0xffe0c8, 0xf6cfae, 0xe8b894];
const HAIR = [0x3a2a3e, 0x6b3f2a, 0xf2c76b, 0x8e6ad8, 0x2a3e6b, 0xe66a8a];
const CLOTH = [0xff8a8a, 0x7cc4ff, 0xffd36b, 0x9be39b, 0xc8a6ff, 0xffffff, 0xff9fd0];

/** chibi pedestrian, ~1.7m, facing +z */
export function makePed({ cloth, hair, phone = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.6, 4, 10), toon(cloth ?? rp(CLOTH)));
  body.position.y = 0.75; outline(body, 1.1); body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), toon(rp(SKIN)));
  head.position.y = 1.45; outline(head, 1.08); head.castShadow = true; g.add(head);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.39, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), toon(hair ?? rp(HAIR)));
  hr.position.y = 1.5; hr.rotation.x = -0.25; g.add(hr);
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.35, 3, 6), toon(0x404a6a));
    l.position.set(s * 0.14, 0.28, 0); g.add(l); legs.push(l);
  }
  if (phone) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.4, 3, 6), toon(cloth ?? 0x2b2b38)); arm.position.set(0.3, 1.25, 0.25); arm.rotation.x = -1.2; g.add(arm);
    const ph = box(0.26, 0.42, 0.05, 0x22243a, { t: 0.02 }); ph.position.set(0.3, 1.45, 0.52); g.add(ph);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.34), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.2, 2.2) })); scr.position.set(0.3, 1.45, 0.49); scr.rotation.y = Math.PI; g.add(scr);
    g.userData.screen = scr;
  }
  g.userData.legs = legs;
  return g;
}

/** floating label sprite */
export function makeLabel(text, bg = '#ff4f6d', fg = '#fff', scale = 1) {
  const w = Math.max(256, text.length * 36 + 40), mid = w / 2; // full-width characters are 36 px each
  const tex = canvasTex(w, 80, (c) => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(4, 4, w - 8, 60, 18); c.fill();
    c.beginPath(); c.moveTo(mid - 10, 62); c.lineTo(mid + 10, 62); c.lineTo(mid, 76); c.fill();
    c.fillStyle = fg; c.font = `900 36px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, mid, 36);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false }));
  s.scale.set(w / 80 * scale, 1 * scale, 1);
  s.renderOrder = 5;
  return s;
}

// Player variants use the same scale and silhouette as the city's other road users.
export function makeRider() {
  const { body, lamps } = scooter(null, { player: true });
  const geo = body.build(), c = geo.attributes.color, blue = rgb(0x2e6284);
  body.s.forEach((slot, i) => {
    if (slot === 1) c.setXYZ(i, c.getX(i) * blue[0], c.getY(i) * blue[1], c.getZ(i) * blue[2]);
  });
  const g = new THREE.Group(), fairing = new THREE.Mesh(geo, coachwork());
  fairing.receiveShadow = fairing.castShadow = true;
  const left = lampMesh(lamps, LEFT, IND_OFF), right = lampMesh(lamps, RIGHT, IND_OFF);
  g.add(fairing, left, right, lampMesh(lamps, S_HEAD, HEAD), lampMesh(lamps, S_TAIL, TAIL));
  const wheels = [.62, -.58].map(z => {
    const wheel = new THREE.Group();
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(wheelModel(.27, .074, s).build(), bakedToon());
      rim.position.x = s * .037;
      rim.castShadow = true; wheel.add(rim);
    }
    wheel.rotation.order = 'YXZ'; wheel.position.set(0, .27, z); g.add(wheel);
    return wheel;
  });
  const up = new THREE.Vector3(0, 1, 0);
  function limb(start, end, r, color) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 10), toon(color));
    mesh.position.lerpVectors(a, b, .5);
    mesh.quaternion.setFromUnitVectors(up, b.sub(a).normalize()); g.add(mesh);
    return mesh;
  }
  const coat = 0x24435b, pants = 0x242a35, leather = 0x14181f, skin = 0xe8b691;
  limb([0,.959,-.25], [0,1.288,-.177], .19, coat).scale.x = 1.15;
  limb([0,1.38,-.16], [0,1.51,-.133], .084, skin);
  limb([-.152,1.337,-.17], [.152,1.337,-.17], .107, coat);
  for (const s of [-1,1]) {
    const shoulder = [s*.213,1.332,-.153], elbow = [s*.292,1.101,.032];
    limb(shoulder, elbow, .082, coat);
    limb(elbow, [s*.304,1.136,.256], .07, pants);
    limb([s*.302,1.13,.26], [s*.3,1.144,.335], .058, leather);
    limb([s*.123,.907,-.285], [s*.17,.825,.162], .093, pants);
    limb([s*.17,.825,.162], [s*.164,.479,.133], .074, pants);
    limb([s*.161,.435,.115], [s*.155,.432,.288], .067, leather);
    limb([s*.165,1.286,-.302], [0,1.24,-.377], .013, 0xb3c5c8);
  }
  const head = limb([0,1.565,-.121], [0,1.622,-.116], .123, skin);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.14, 20, 14, 0, Math.PI*2, 0, 2.1), toon(0x2a2524));
  hair.position.set(0,1.623,-.135); hair.rotation.x = -.39;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.176, 28, 16), new THREE.MeshPhongMaterial({color:0xbd3329, shininess:55}));
  helmet.position.set(0,1.625,-.131); helmet.scale.set(1,1.05,1.115);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(.169, 24, 10), new THREE.MeshPhongMaterial({color:0x172533, shininess:80}));
  visor.position.set(0,1.625,-.072); visor.scale.y = .588;
  g.add(hair, helmet, visor);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.243, .108),
    new THREE.MeshBasicMaterial({ map: textTex('FIN-726', '#eaeaea', '#171d2b', 192, 78, 42) }));
  plate.position.set(0, .505, -.865); plate.rotation.y = Math.PI; g.add(plate);
  g.userData = { wheels, wheelRadius: .27, radius: .83, live: new Set([HEAD, TAIL]),
    indicators: { left: [left], right: [right] }, toggles: [head, hair, helmet, visor],
    setHelmet(on) { helmet.visible = visor.visible = on; hair.visible = head.visible = !on; },
  };
  g.userData.setHelmet(false);
  bakeGroup(g, [fairing]);
  return finish(g);
}

export function makeWalker() {
  const g = makePed({ cloth: 0xffca27, hair: 0x352e3d, phone: true });
  const bag = box(.49, .56, .2, 0x1769bd, { t: .028 });
  bag.position.set(0, .92, -.29); g.add(bag);
  const stripe = box(.39, .055, .02, 0xe4faff, { outline: false });
  stripe.position.set(0, .85, -.397); g.add(stripe);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.085, .39, 3, 6), toon(0xffca27));
  arm.position.set(-.31, .91, 0); g.add(arm);
  g.userData.arm = arm;
  g.userData.radius = .38;
  return g;
}
