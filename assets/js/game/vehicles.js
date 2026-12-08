// Stylised car & pedestrian models
import * as THREE from 'three';
import { toon, box, outline, outlineBox, canvasTex, FONT } from './toon.js';

const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.38, 14);
wheelGeo.rotateZ(Math.PI / 2);
const glass = () => toon(0x3d5a8c);

/** Car facing local +z. Returns group with .userData.{lights, wheels} */
export function makeCar(color = 0xff8fa8, { police = false, player = false } = {}) {
  const g = new THREE.Group();
  const body = box(2.1, 0.75, 4.3, police ? 0xf6f8ff : color, { t: 0.07 });
  body.position.y = 0.72; g.add(body);
  const skirt = box(2.14, 0.28, 4.34, police ? 0x1f3f9e : new THREE.Color(color).multiplyScalar(0.7).getHex(), { outline: false });
  skirt.position.y = 0.42; g.add(skirt);
  const cabin = box(1.78, 0.72, 2.3, glass(), { t: 0.06 });
  cabin.position.set(0, 1.44, -0.25); g.add(cabin);
  const roof = box(1.84, 0.14, 2.1, police ? 0xf6f8ff : (player ? 0xffe3ec : color), { t: 0.05 });
  roof.position.set(0, 1.86, -0.3); g.add(roof);
  if (police) {
    const stripe = box(2.16, 0.22, 3.6, 0x2a5bd7, { outline: false }); stripe.position.set(0, 0.85, 0); g.add(stripe);
    const tex = canvasTex(256, 64, (c) => { c.fillStyle = '#2a5bd7'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#fff'; c.font = `900 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('警察 POLICE', 128, 34); });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.62), new THREE.MeshBasicMaterial({ map: tex }));
      p.position.set(s * 1.081, 0.9, 0.2); p.rotation.y = s * Math.PI / 2; g.add(p);
    }
    const bar = box(1.4, 0.22, 0.42, 0x333849, { t: 0.04 }); bar.position.set(0, 2.03, -0.3); g.add(bar);
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.44), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.4) }));
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.44), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 4.5) }));
    red.position.set(-0.36, 2.06, -0.3); blue.position.set(0.36, 2.06, -0.3);
    g.add(red, blue);
    g.userData.beacon = { red, blue };
  }
  // lights
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.7) });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.15, 0.2) });
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), head); h.position.set(s * 0.68, 0.85, 2.16); g.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), tail); t.position.set(s * 0.68, 0.85, -2.16); g.add(t);
  }
  // indicators
  const indOff = new THREE.MeshBasicMaterial({ color: 0x8a6a2a });
  const indicators = { left: [], right: [] };
  for (const s of [-1, 1]) for (const z of [2.17, -2.17]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.06), indOff);
    m.position.set(s * 0.98, 0.62, z); g.add(m);
    indicators[s > 0 ? 'left' : 'right'].push(m); // car faces +z: local +x is the driver's left
  }
  g.userData.indicators = indicators;
  g.userData.indOff = indOff;
  g.userData.indOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.2) });
  // wheels
  const wheels = [];
  const wmat = toon(0x2b2b38);
  for (const [x, z] of [[-1.02, 1.4], [1.02, 1.4], [-1.02, -1.35], [1.02, -1.35]]) {
    const w = new THREE.Mesh(wheelGeo, wmat); w.position.set(x, 0.44, z); outline(w, 1.08); g.add(w); wheels.push(w);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 10).rotateZ(Math.PI / 2), toon(0xe8e8f0)); cap.position.copy(w.position); g.add(cap);
  }
  g.userData.wheels = wheels;
  g.traverse(o => { if (o.isMesh && o.material !== undefined && !o.material.side) o.castShadow = true; });
  return g;
}

export function setIndicators(car, left, right, on) {
  const { indicators, indOn, indOff } = car.userData;
  indicators.left.forEach(m => (m.material = left && on ? indOn : indOff));
  indicators.right.forEach(m => (m.material = right && on ? indOn : indOff));
}

const SKIN = [0xffe0c8, 0xf6cfae, 0xe8b894];
const HAIR = [0x3a2a3e, 0x6b3f2a, 0xf2c76b, 0x8e6ad8, 0x2a3e6b, 0xe66a8a];
const CLOTH = [0xff8a8a, 0x7cc4ff, 0xffd36b, 0x9be39b, 0xc8a6ff, 0xffffff, 0xff9fd0];
const rp = (a) => a[Math.floor(Math.random() * a.length)];

/** chibi pedestrian, ~1.7m, facing +z */
export function makePed() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.6, 4, 10), toon(rp(CLOTH)));
  body.position.y = 0.75; outline(body, 1.1); body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), toon(rp(SKIN)));
  head.position.y = 1.45; outline(head, 1.08); head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.39, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), toon(rp(HAIR)));
  hair.position.y = 1.5; hair.rotation.x = -0.25; g.add(hair);
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.35, 3, 6), toon(0x404a6a));
    l.position.set(s * 0.14, 0.28, 0); g.add(l); legs.push(l);
  }
  g.userData.legs = legs;
  return g;
}
