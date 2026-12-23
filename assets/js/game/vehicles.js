// Stylised vehicles, pedestrians and labels
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, box, outline, outlineBox, canvasTex, FONT, OUTLINE } from './toon.js';
import { sedan, ambulance, camper, wheelModel, decals, HEAD as S_HEAD, TAIL as S_TAIL, LEFT, RIGHT } from './models.js';
import { bakedToon, bakeGroup, rgb } from './fleet.js';

const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.38, 14);
wheelGeo.rotateZ(Math.PI / 2);
const capGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.4, 10).rotateZ(Math.PI / 2);
const glass = () => toon(0x3d5a8c);
export const HEAD = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.7) });
export const TAIL = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.15, 0.2) });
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

let rims;
function wheelTrim(side) {
  rims ??= new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, c => {
    c.fillStyle = '#deecfa'; c.fillRect(0, 0, 128, 128);
    c.translate(64, 64);
    c.fillStyle = '#293451';
    c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath(); c.roundRect(-10, 23, 20, 28, 7); c.fill();
    }
  }) });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(.29, 20), rims);
  cap.position.x = side * .212;
  cap.rotation.y = side * Math.PI / 2;
  return cap;
}

/** headlights, tail lights, indicators and wheels. Vehicle faces local +z. */
function addRunningGear(g, { w = 2.1, front = 2.16, back = -2.16, y = 0.85, wheelZ = [1.4, -1.35], wheelX = 1.02, wheelR = 1, round = false } = {}) {
  for (const s of [-1, 1]) {
    if (!round) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), HEAD);
      h.position.set(s * (w / 2 - 0.37), y, front); g.add(h);
    }
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), TAIL); t.position.set(s * (w / 2 - 0.37), y, back); g.add(t);
  }
  const indicators = { left: [], right: [] };
  for (const s of [-1, 1]) for (const z of [front + 0.01, back - 0.01]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.06), IND_OFF);
    m.position.set(s * (w / 2 - (round ? 0.24 : 0.07)), y - 0.23, z); g.add(m);
    indicators[s > 0 ? 'left' : 'right'].push(m); // local +x is the driver's left
  }
  const wheels = [];
  const wmat = toon(0x2b2b38);
  for (const z of wheelZ) for (const s of [-1, 1]) {
    const wh = new THREE.Mesh(wheelGeo, wmat); wh.position.set(s * wheelX, 0.44, z); wh.scale.setScalar(wheelR); outline(wh, 1.08); g.add(wh); wheels.push(wh);
    if (round) wh.add(wheelTrim(s));
    else wh.add(new THREE.Mesh(capGeo, toon(0xe8e8f0)));
  }
  g.userData.indicators = indicators;
  g.userData.wheels = wheels;
}

function finish(g) {
  g.traverse(o => { if (o.isMesh && o.material && o.material.side === THREE.FrontSide && !o.material.isMeshBasicMaterial) o.castShadow = true; });
  return g;
}

/* Player hatchback. Local +z is forwards, so the rear glass faces the driving camera.
   Keep the same footprint and light materials as the traffic cars for physics and signals. */
const ink = 0x17243e;
const finishMats = new Map();
const paint = color => {
  if (!finishMats.has(color)) finishMats.set(color, new THREE.MeshBasicMaterial({ color }));
  return finishMats.get(color);
};
let cabinGlass;
function windowPane() {
  if (cabinGlass) return cabinGlass;
  const tex = canvasTex(512, 224, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#80cbea'); sky.addColorStop(1, '#344878');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.save();
    c.transform(1, 0, -.8, 1, 0, 0);
    c.fillStyle = '#e5fbff66';
    c.fillRect(115, 0, 76, h); c.fillRect(213, 0, 24, h); c.fillRect(530, 0, 56, h);
    c.restore();
    c.fillStyle = '#273555';
    for (const x of [64, 320]) { c.beginPath(); c.roundRect(x, 113, 128, 140, 36); c.fill(); }
    c.fillRect(0, 190, w, 34);
  });
  cabinGlass = new THREE.MeshBasicMaterial({ map: tex });
  return cabinGlass;
}

let plate, sideGlass;
function hatchback(color, racing = false) {
  const g = new THREE.Group();
  sideGlass ??= new THREE.MeshBasicMaterial({ map: canvasTex(384, 128, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#8dd7f6'); sky.addColorStop(1, '#356397');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.transform(1, 0, -.73, 1, 0, 0); c.fillStyle = '#ecfcff77';
    for (const x of [88, 147, 300]) c.fillRect(x, 0, x === 147 ? 16 : 44, h);
  }) });
  function panel(w, h, d, r, material, x, y, z, edge = 0) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r),
      material.isMaterial ? material : toon(material));
    mesh.position.set(x, y, z);
    if (edge) outlineBox(mesh, w, h, d, edge);
    g.add(mesh);
    return mesh;
  }
  panel(2.16, .82, 4.24, .25, color, 0, .79, 0, .048);
  panel(2.13, .29, 4.26, .12, ink, 0, .43, 0, .032);
  panel(1.86, .96, 2.62, .18, ink, 0, 1.51, -.29, .026);
  panel(1.94, .17, 2.69, .085, racing ? ink : 0xfff5de, 0, 2, -.29, .033);
  panel(1.97, .095, .36, .044, color, 0, 1.97, -1.64, .025);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(2.31, .67), sideGlass);
    side.rotation.y = s * Math.PI / 2;
    side.position.set(s * .94, 1.55, -.29);
    g.add(side);
    panel(.07, .74, .09, .028, ink, s * .943, 1.54, -.48);
    panel(.22, .18, .34, .08, color, s * 1.103, 1.27, .83, .027);
    panel(.055, .066, .24, .02, ink, s * 1.08, 1, -.22);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.59, .69), windowPane());
    glass.position.set(0, 1.55, -.29 + s * 1.314);
    if (s < 0) glass.rotation.y = Math.PI;
    g.add(glass);
    // Round lamps and dark bezels
    for (const [radius, z, mat] of [[.225, 2.116, paint(ink)], [.17, 2.15, HEAD]]) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), mat);
      lamp.position.set(s * .72, .86, z); g.add(lamp);
    }
    panel(.55, .3, .12, .06, paint(ink), s * .7, .87, -2.104);
    if (racing) {
      panel(.18, .014, 2.5, .006, paint(0xffda32), s * .2, 2.092, -.29);
      panel(.18, .018, .89, .008, paint(0xffda32), s * .2, 1.205, 1.48);
    }
  }
  // Chrome grille and sill trim echo the two-tone car in the key visual.
  const chrome = paint(0xdbdfe9);
  panel(.96, .38, .082, .04, paint(ink), 0, .83, 2.12);
  for (const y of [.76, .86, .96]) panel(.87, .026, .028, .01, chrome, 0, y, 2.16);
  for (const s of [-1, 1]) {
    panel(1.9, .073, .08, .03, chrome, 0, .46, s * 2.136);
    panel(.038, .044, 3.68, .015, paint(ink), s * 1.08, 1.037, .01);
    panel(.042, .04, 1.52, .015, chrome, s * 1.069, .478, 0);
  }
  panel(.62, .06, .04, .02, paint(0xfa3743), 0, 1.9, -1.64);
  panel(.76, .048, .045, .02, paint(ink), -.08, 1.29, -1.63).rotation.z = .1;
  plate ??= new THREE.MeshBasicMaterial({ map: textTex('FINES', '#fffef2', '#17223e', 256, 96, 72) });
  for (const side of [-1, 1]) {
    panel(.73, .31, .095, .04, ink, 0, .625, side * 2.14);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(.65, .235), plate);
    label.position.set(0, .625, side * 2.19);
    if (side < 0) label.rotation.y = Math.PI;
    g.add(label);
  }
  addRunningGear(g, { front: 2.11, back: -2.173, y: .87, round: true });
  return finish(g);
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
function modelGroup({ body, lamps, decal }, colors, { x = 0.93, r = 0.37, z = [1.34, -1.32] } = {}) {
  const g = new THREE.Group(), paint = [[1, 1, 1], ...['c1', 'c2', 'c3'].map(k => rgb(colors[k] ?? 0xffffff))];
  const geo = body.build(), c = geo.attributes.color;
  body.s.forEach((slot, k) => { const q = paint[slot]; c.setXYZ(k, c.getX(k) * q[0], c.getY(k) * q[1], c.getZ(k) * q[2]); });
  const shell = new THREE.Mesh(geo, bakedToon()); shell.castShadow = shell.receiveShadow = true;
  g.add(shell, new THREE.Mesh(body.outline(), OUTLINE));
  g.add(lampMesh(lamps, S_HEAD, HEAD), lampMesh(lamps, S_TAIL, TAIL));
  const left = lampMesh(lamps, LEFT, IND_OFF), right = lampMesh(lamps, RIGHT, IND_OFF); g.add(left, right);
  if (!decal.empty) g.add(new THREE.Mesh(decal.build(), new THREE.MeshBasicMaterial({ map: decals().tex })));
  const wheels = [];
  for (const wz of z) for (const s of [-1, 1]) {
    const m = wheelModel(r, 0.25, s), w = new THREE.Mesh(m.build(), bakedToon());
    w.position.set(s * x, r, wz); w.rotation.order = 'YXZ'; w.castShadow = true; w.add(new THREE.Mesh(m.outline(0.03), OUTLINE)); g.add(w); wheels.push(w);
  }
  g.userData = { indicators: { left: [left], right: [right] }, wheels, shell };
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
    }), 2.014, 3.5, 0.69, 0, 0.42);
    addBeacon(g, 1.72, -0.36, [4, 0.3, 0.4], [0.3, 0.8, 4.5]);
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
  sidePanels(g, tex, 2.014, 3.7, 0.69, 0, 0.46);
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
  const g = hatchback(0xff8124);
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
    ear.position.set(side * .55, 2.06, -.32);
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
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(.86, .86), new THREE.MeshBasicMaterial({
    transparent: true, map: canvasTex(128, 128, c => {
      c.fillStyle = '#502213'; star(c, 64, 64, 64);
      c.fillStyle = '#ffda38'; star(c, 64, 64, 49);
    }),
  }));
  sticker.rotation.x = -Math.PI / 2;
  sticker.position.set(0, 2.09, -.98);
  g.add(sticker);
  return g;
}

/** the player's car: static parts merged; lamps and wheels stay separate */
export function makeSkin(id, color) {
  const g = skin(id, color);
  g.userData.live = new Set([HEAD, TAIL]);
  return bakeGroup(g);
}
function skin(id, color) {
  switch (id) {
    case 'mikan': return makeMikan();
    case 'sky': return hatchback(0x19aefa, true);
    case 'taxi': return makeTaxi();
    case 'camper': return modelGroup(camper({ bare: true }), { c1: 0x35b7a6, c2: 0xfff6e2 }, { x: 0.96, r: 0.37, z: [1.36, -1.34] });
    case 'pickup': return makePickup();
    case 'garbage': return makeGarbage();
    case 'itasha': return makeItasha();
    case 'gold': return makeGold();
    default: return hatchback(color ?? 0xff4238);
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

/** Scooter with rider, facing +z */
const RIDER = [0xff8a8a, 0x7cc4ff, 0xffd36b, 0x9be39b, 0xc8a6ff, 0xffffff, 0x5b6b9a];
const HELMET = [0xffffff, 0xff6b6b, 0x5ec7ff, 0xffd36b, 0x2b2b38, 0x9b7bff];
const rp = (a) => a[Math.floor(Math.random() * a.length)];
export function makeScooter({ delivery = false, player = false } = {}) {
  const g = new THREE.Group();
  const col = player ? 0x098dcc : rp([0xffffff, 0xff9fb8, 0x9ed8ff, 0xd0d4de, 0x2b2b38, 0xffe08a]);
  const deck = box(0.5, 0.28, 1.5, col, { t: 0.05 }); deck.position.set(0, 0.42, 0); g.add(deck);
  const shield = box(0.56, 0.85, 0.22, col, { t: 0.05 }); shield.position.set(0, 0.8, 0.62); shield.rotation.x = -0.25; g.add(shield);
  const seat = box(0.42, 0.2, 0.75, 0x2b2b38, { t: 0.04 }); seat.position.set(0, 0.78, -0.25); g.add(seat);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), toon(0x55596e)); bar.position.set(0, 1.22, 0.62); g.add(bar);
  const wgeo = new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12).rotateZ(Math.PI / 2);
  const wheels = [];
  for (const z of [0.6, -0.55]) { const w = new THREE.Mesh(wgeo, toon(0x2b2b38)); w.position.set(0, 0.26, z); outline(w, 1.1); g.add(w); wheels.push(w); }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.42, 4, 8), toon(player ? 0xffb82d : rp(RIDER))); torso.position.set(0, 1.25, -0.15); torso.rotation.x = 0.2; outline(torso, 1.1); g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), toon(player ? 0xff453c : rp(HELMET))); head.position.set(0, 1.8, -0.05); outline(head, 1.08); g.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.08), toon(0x3d5a8c)); visor.position.set(0, 1.8, 0.18); g.add(visor);
  if (player) {
    const face = new THREE.Mesh(new THREE.SphereGeometry(.201, 16, 10), toon(0xffcca6));
    face.position.copy(head.position); g.add(face);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.218, 16, 10, 0, Math.PI * 2, 0, 1.6), toon(0x292437));
    hair.position.copy(head.position); hair.rotation.x = -.23; g.add(hair);
    g.userData.setHelmet = on => {
      head.visible = visor.visible = on;
      hair.visible = face.visible = !on;
    };
    g.userData.setHelmet(false);
  }
  if (delivery) {
    const bx = box(0.6, 0.55, 0.55, 0xff8a1f, { t: 0.05 }); bx.position.set(0, 1.25, -0.75); g.add(bx);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.3), new THREE.MeshBasicMaterial({ map: textTex('外送', '#ff8a1f', '#fff', 128, 64, 44) }));
    lab.position.set(0, 1.25, -1.03); lab.rotation.y = Math.PI; g.add(lab);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.05), TAIL); tail.position.set(0, 0.6, -0.76); g.add(tail);
  const headl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), HEAD); headl.position.set(0, 1.0, 0.75); g.add(headl);
  g.userData.wheels = wheels;
  return finish(g);
}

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
  const g = makeScooter({ player: true });
  const indicators = { left: [], right: [] };
  for (const side of [-1, 1]) {
    const stem = box(.028, .27, .028, 0x28304b, { outline: false });
    stem.position.set(side * .38, 1.32, .59); stem.rotation.z = -side * .36; g.add(stem);
    const mirror = box(.19, .12, .05, 0xc9f1ff, { t: .015 });
    mirror.position.set(side * .45, 1.46, .59); g.add(mirror);
    const leg = box(.16, .45, .21, 0x28304b, { t: .02 });
    leg.position.set(side * .22, .76, .11); leg.rotation.x = -.24; g.add(leg);
    const arm = box(.14, .14, .63, 0xffb82d, { t: .02 });
    arm.position.set(side * .235, 1.32, .22); arm.rotation.x = .34; g.add(arm);
    for (const z of [.76, -.76]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(.11, .09, .055), IND_OFF);
      lamp.position.set(side * .195, z > 0 ? .85 : .59, z);
      g.add(lamp);
      indicators[side > 0 ? 'left' : 'right'].push(lamp);
    }
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.37, .15),
    new THREE.MeshBasicMaterial({ map: textTex('FINES', '#fff', '#171d2b', 128, 48, 34) }));
  plate.position.set(0, .44, -.79); plate.rotation.y = Math.PI; g.add(plate);
  g.userData.indicators = indicators;
  g.userData.radius = .83;
  return g;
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
