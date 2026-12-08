// City layout, static scenery, traffic signals and spatial queries
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, box, outline, outlineBox, canvasTex, FONT, OUTLINE } from './toon.js';

export const G = 70;
export const HALF = 6;          // road half width (one lane each way, 6m wide)
export const SW = 4;            // sidewalk width
export const LINES = [-140, -70, 0, 70, 140];
export const CITY = 146;        // road extent
export const RING_IN = 194, RING_LANE_OUT = 203, RING_OUT = 206, RING = 200;
export const ONE_WAY_X = 70;    // vertical one-way road, northbound (-z) only
export const CYCLE = 33;

const ROAD_C = 0x565b7d, SIDE_C = 0xeadfc8, LOT_C = 0xb9dc8f, GRASS_C = 0x9fd27c;
const PALETTE = [0xf6c7c1, 0xfbe1ad, 0xc8e0f4, 0xd9cdf3, 0xf4d3e4, 0xcbe7d0, 0xfff0d6, 0xe8d3bf, 0xbfe3e0];

function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const R = rand(20261208);
const pick = (a) => a[Math.floor(R() * a.length)];

export function nearestLine(v) { return Math.max(-140, Math.min(140, Math.round(v / G) * G)); }

/* ------------------------------------------------------------------ intersections */
export const intersections = [];
for (const cx of LINES) for (const cz of LINES) {
  const ax = Math.abs(cx), az = Math.abs(cz);
  let type = 'none', minor = null;
  if ((ax <= 70 && az <= 70) || (cx === 0 && az === 140) || (cz === 0 && ax === 140)) type = 'signal';
  else if (ax === 140 && az === 70) { type = 'stop'; minor = 'h'; }
  else if (az === 140 && ax === 70) { type = 'stop'; minor = 'v'; }
  intersections.push({ cx, cz, type, minor, offset: ((cx + cz) / G * 7 + 100) % CYCLE, housings: [] });
}
const ixMap = new Map(intersections.map(i => [i.cx + ',' + i.cz, i]));
export const getIx = (cx, cz) => ixMap.get(cx + ',' + cz);

export function lightFor(ix, axis, t) {
  const p = ((t + ix.offset) % CYCLE + CYCLE) % CYCLE;
  if (axis === 'v') return p < 12 ? 'g' : p < 15 ? 'y' : 'r';
  return p < 16.5 ? 'r' : p < 28.5 ? 'g' : p < 31.5 ? 'y' : 'r';
}

/* ------------------------------------------------------------------ queries */
export function laneDir(axis, off) { return axis === 'v' ? (off > 0 ? -1 : 1) : (off > 0 ? 1 : -1); }

export function roadInfo(x, z) {
  const ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az);
  if (m >= RING_IN && m <= RING_OUT) {
    let dir;
    if (az >= ax) dir = z < 0 ? [-1, 0] : [1, 0];
    else dir = x < 0 ? [0, 1] : [0, -1];
    return { type: 'ring', shoulder: m > RING_LANE_OUT, dir };
  }
  if (ax <= CITY + SW && az <= CITY + SW) {
    const cx = nearestLine(x), cz = nearestLine(z), dx = x - cx, dz = z - cz;
    const roadX = Math.abs(dx) <= HALF && az <= CITY, roadZ = Math.abs(dz) <= HALF && ax <= CITY;
    if (roadX && roadZ) return { type: 'intersection', cx, cz, ix: getIx(cx, cz) };
    if (roadX) return { type: 'road', axis: 'v', c: cx, off: dx };
    if (roadZ) return { type: 'road', axis: 'h', c: cz, off: dz };
    if (Math.abs(dx) <= HALF + SW || Math.abs(dz) <= HALF + SW) return { type: 'sidewalk' };
    return { type: 'block' };
  }
  if (ax <= HALF && az < RING_IN) return { type: 'road', axis: 'v', c: 0, off: x, spur: true };
  if (az <= HALF && ax < RING_IN) return { type: 'road', axis: 'h', c: 0, off: z, spur: true };
  return { type: 'offroad' };
}

export function zoneAt(x, z) {
  const info = roadInfo(x, z);
  if (info.type === 'ring') return { id: 'ring', name: '環城快速公路', en: 'RING EXPRESSWAY', limit: 100, min: 60, highway: true };
  if (x >= -8 && x <= 78 && z >= -78 && z <= 8) return { id: 'school', name: '學校區域', en: 'SCHOOL ZONE', limit: 30 };
  if (x >= -70 && x <= 0 && z >= 0 && z <= 70) return { id: 'market', name: '星燈夜市', en: 'NIGHT MARKET', limit: 50 };
  if (Math.abs(x) <= CITY + SW && Math.abs(z) <= CITY + SW) return { id: 'city', name: '晴空市', en: 'HARUZORA CITY', limit: 50 };
  return { id: 'suburb', name: '郊外丘陵', en: 'OUTSKIRTS', limit: 60 };
}

/* ------------------------------------------------------------------ build */
export function buildWorld(scene) {
  const colliders = { boxes: [], circles: [] };
  const crosswalks = [];
  const redCurbs = [];
  const world = { colliders, crosswalks, redCurbs, intersections, trees: [], scooterBoxes: [], cameras: [], nightMats: [], nightLights: [] };

  // sky + fog
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3b76d6) }, mid: { value: new THREE.Color(0x8cc6ff) }, hor: { value: new THREE.Color(0xffe4cf) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP;
      void main(){ float h = max(vP.y, 0.0);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.7, h));
        if (vP.y < 0.0) c = hor;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);
  world.sky = sky;
  scene.fog = new THREE.Fog(0xd8e6f2, 260, 760);

  // sun disk (bloom)
  const sun = new THREE.Mesh(new THREE.CircleGeometry(36, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 2.4), fog: false }));
  sun.position.set(-500, 260, -520);
  sun.lookAt(0, 0, 0);
  scene.add(sun);
  world.sunDisk = sun;

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), toon(GRASS_C));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  /* roads */
  const roadGeos = [];
  const plane = (arr, x0, z0, x1, z1, y = 0) => {
    const g = new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0));
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    arr.push(g);
  };
  for (const c of LINES) {
    plane(roadGeos, c - HALF, -CITY, c + HALF, CITY, 0.03);
    plane(roadGeos, -CITY, c - HALF, CITY, c + HALF, 0.03);
  }
  // spurs
  plane(roadGeos, -HALF, -RING_IN, HALF, -CITY, 0.03);
  plane(roadGeos, -HALF, CITY, HALF, RING_IN, 0.03);
  plane(roadGeos, -RING_IN, -HALF, -CITY, HALF, 0.03);
  plane(roadGeos, CITY, -HALF, RING_IN, HALF, 0.03);
  // ring
  plane(roadGeos, -RING_OUT, -RING_OUT, RING_OUT, -RING_IN, 0.03);
  plane(roadGeos, -RING_OUT, RING_IN, RING_OUT, RING_OUT, 0.03);
  plane(roadGeos, -RING_OUT, -RING_IN, -RING_IN, RING_IN, 0.03);
  plane(roadGeos, RING_IN, -RING_IN, RING_OUT, RING_IN, 0.03);
  const roads = new THREE.Mesh(mergeGeometries(roadGeos), toon(ROAD_C));
  roads.receiveShadow = true;
  scene.add(roads);

  /* markings */
  const white = [], yellow = [], red = [];
  const Y = 0.06;
  const dashes = (arr, axis, c, from, to, w = 0.22, len = 3, gap = 3) => {
    for (let s = from; s + len <= to; s += len + gap) {
      if (axis === 'v') plane(arr, c - w / 2, s, c + w / 2, s + len, Y);
      else plane(arr, s, c - w / 2, s + len, c + w / 2, Y);
    }
  };
  const solid = (arr, axis, c, from, to, w = 0.18) => {
    if (axis === 'v') plane(arr, c - w / 2, from, c + w / 2, to, Y);
    else plane(arr, from, c - w / 2, to, c + w / 2, Y);
  };
  const segs = (extra) => {
    const out = [];
    for (let k = 0; k < LINES.length - 1; k++) out.push([LINES[k] + HALF + 5, LINES[k + 1] - HALF - 5]);
    return extra ? out.concat(extra) : out;
  };
  for (const c of LINES) {
    for (const axis of ['v', 'h']) {
      const spurSegs = c === 0 ? [[-RING_IN, -CITY - 0.5], [CITY + 0.5, RING_IN]] : null;
      for (const [a, b] of segs(spurSegs)) {
        if (c === 0) { solid(yellow, axis, -0.3, a, b, 0.2); solid(yellow, axis, 0.3, a, b, 0.2); }
        else if (axis === 'v' && c === ONE_WAY_X) dashes(white, axis, c, a, b);
        else dashes(yellow, axis, c, a, b, 0.22, 4, 3);
        solid(white, axis, c - HALF + 0.4, a, b, 0.15);
        solid(white, axis, c + HALF - 0.4, a, b, 0.15);
      }
    }
  }

  // ring markings
  const ringSide = (fn) => {
    // top & bottom: horizontal lines, left & right: vertical
    fn('h', -1); fn('h', 1); fn('v', -1); fn('v', 1);
  };
  ringSide((axis, s) => {
    const base = s * RING; // centre line coordinate of this side
    const lane = (o) => s * (RING_IN + o);
    if (axis === 'h') {
      solid(white, 'h', lane(0.4), -RING_IN, RING_IN, 0.18);
      dashes(white, 'h', lane(4.5), -RING_IN, RING_IN, 0.22, 4, 5);
      solid(white, 'h', lane(9), -RING_IN, RING_IN, 0.25);
      for (let x = -RING_IN; x < RING_IN; x += 4) {
        const g = new THREE.PlaneGeometry(0.4, 3.2); g.rotateX(-Math.PI / 2); g.rotateY(0.7); g.translate(x, Y, s * (RING_LANE_OUT + 1.5)); white.push(g);
      }
    } else {
      solid(white, 'v', lane(0.4), -RING_IN, RING_IN, 0.18);
      dashes(white, 'v', lane(4.5), -RING_IN, RING_IN, 0.22, 4, 5);
      solid(white, 'v', lane(9), -RING_IN, RING_IN, 0.25);
      for (let z = -RING_IN; z < RING_IN; z += 4) {
        const g = new THREE.PlaneGeometry(3.2, 0.4); g.rotateX(-Math.PI / 2); g.rotateY(0.7); g.translate(s * (RING_LANE_OUT + 1.5), Y, z); white.push(g);
      }
    }
    void base;
  });

  // crosswalks + stop lines
  const addCrosswalk = (ix, side) => {
    // side: 'n','s','e','w' — mouth of the intersection
    const { cx, cz } = ix;
    const n0 = HALF + 0.6, n1 = HALF + 4.6;
    let rect, walkAxis;
    if (side === 'n') { rect = [cx - HALF, cx + HALF, cz - n1, cz - n0]; walkAxis = 'x'; }
    if (side === 's') { rect = [cx - HALF, cx + HALF, cz + n0, cz + n1]; walkAxis = 'x'; }
    if (side === 'w') { rect = [cx - n1, cx - n0, cz - HALF, cz + HALF]; walkAxis = 'z'; }
    if (side === 'e') { rect = [cx + n0, cx + n1, cz - HALF, cz + HALF]; walkAxis = 'z'; }
    if (walkAxis === 'x') for (let x = rect[0] + 0.5; x < rect[1] - 0.3; x += 1.2) plane(white, x, rect[2], x + 0.6, rect[3], Y);
    else for (let z = rect[2] + 0.5; z < rect[3] - 0.3; z += 1.2) plane(white, rect[0], z, rect[1], z + 0.6, Y);
    // peds crossing a vertical road walk along x -> allowed when horizontal traffic is green
    crosswalks.push({ id: crosswalks.length, ix, side, rect, walkAxis, pedAxis: walkAxis === 'x' ? 'h' : 'v', signal: ix.type === 'signal' });
  };
  const textDecals = [];
  const decal = (text, x, z, dx, dz, size = 3) => textDecals.push({ text, x, z, ang: Math.atan2(-dx, -dz), size });
  const rectOutline = (arr, x0, z0, x1, z1, w = 0.16) => {
    plane(arr, x0, z0, x1, z0 + w, Y); plane(arr, x0, z1 - w, x1, z1, Y);
    plane(arr, x0, z0, x0 + w, z1, Y); plane(arr, x1 - w, z0, x1, z1, Y);
  };
  const stopLine = (ix, approach) => {
    // approach: travel direction of vehicles: 'N' (moving -z), 'S', 'E', 'W'
    const { cx, cz } = ix, box2 = ix.type === 'signal', d = HALF + (box2 ? 9.2 : 5.2);
    if (box2) {
      const a0 = HALF + 4.9, a1 = HALF + 9.0;
      let r, dir;
      if (approach === 'N') { r = [cx, cx + HALF, cz + a0, cz + a1]; dir = [0, -1]; }
      if (approach === 'S') { r = [cx - HALF, cx, cz - a1, cz - a0]; dir = [0, 1]; }
      if (approach === 'E') { r = [cx - a1, cx - a0, cz, cz + HALF]; dir = [1, 0]; }
      if (approach === 'W') { r = [cx + a0, cx + a1, cz - HALF, cz]; dir = [-1, 0]; }
      rectOutline(white, r[0], r[2], r[1], r[3]);
      world.scooterBoxes.push({ rect: r, ix, axis: dir[1] !== 0 ? 'v' : 'h' });
      decal('機車', (r[0] + r[1]) / 2, (r[2] + r[3]) / 2, dir[0], dir[1], 2.6);
      // hook-turn waiting box (待轉區) inside the intersection, ahead-right of this approach
      const rx = -dir[1], rz = dir[0];
      const hx = cx + dir[0] * (HALF - 1.6) + rx * (HALF - 1.8), hz = cz + dir[1] * (HALF - 1.6) + rz * (HALF - 1.8);
      rectOutline(white, hx - 1.3, hz - 1.3, hx + 1.3, hz + 1.3, 0.12);
      decal('待轉', hx, hz, rx, rz, 1.8);
    }
    if (approach === 'N') plane(white, cx, cz + d, cx + HALF, cz + d + 0.5, Y);
    if (approach === 'S') plane(white, cx - HALF, cz - d - 0.5, cx, cz - d, Y);
    if (approach === 'E') plane(white, cx - d - 0.5, cz, cx - d, cz + HALF, Y);
    if (approach === 'W') plane(white, cx + d, cz - HALF, cx + d + 0.5, cz, Y);
  };
  for (const ix of intersections) {
    if (ix.type === 'signal') {
      for (const s of ['n', 's', 'e', 'w']) {
        if ((s === 'n' && ix.cz === -140 && ix.cx !== 0) || (s === 's' && ix.cz === 140 && ix.cx !== 0)) continue;
        if ((s === 'w' && ix.cx === -140 && ix.cz !== 0) || (s === 'e' && ix.cx === 140 && ix.cz !== 0)) continue;
        addCrosswalk(ix, s);
      }
      for (const a of ['N', 'S', 'E', 'W']) stopLine(ix, a);
    } else if (ix.type === 'stop') {
      if (ix.minor === 'h') {
        const fromWest = ix.cx > 0; // road ends at the outer vertical road; traffic arrives heading outward
        addCrosswalk(ix, fromWest ? 'w' : 'e');
        stopLine(ix, fromWest ? 'E' : 'W');
      } else {
        const fromNorth = ix.cz > 0;
        addCrosswalk(ix, fromNorth ? 'n' : 's');
        stopLine(ix, fromNorth ? 'S' : 'N');
      }
    }
  }

  // red curbs: middle of selected block sides
  const curbSpots = [
    ['h', 70, 1, -70], ['h', -70, -1, 70], ['v', -70, 1, 70], ['v', 140, -1, -70], ['h', 0, 1, 70],
    ['v', 0, -1, 70], ['h', -140, 1, -70], ['v', -140, 1, -70],
  ];
  for (const [axis, c, side, start] of curbSpots) {
    const from = start + 18, to = start + 52;
    const off = side * (HALF - 0.25);
    solid(red, axis, c + off, from, to, 0.35);
    redCurbs.push({ axis, c, side, from, to });
  }

  const markMat = (col) => new THREE.MeshBasicMaterial({ color: col });
  if (white.length) scene.add(new THREE.Mesh(mergeGeometries(white), markMat(0xf7f4ea)));
  if (yellow.length) scene.add(new THREE.Mesh(mergeGeometries(yellow), markMat(0xffc94a)));
  if (red.length) scene.add(new THREE.Mesh(mergeGeometries(red), markMat(0xe8424f)));
  const decalTex = new Map();
  for (const d of textDecals) {
    if (!decalTex.has(d.text)) decalTex.set(d.text, canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.font = `900 ${d.text.length > 1 ? 58 : 110}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d.text, 64, 68); }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d.size, d.size), new THREE.MeshBasicMaterial({ map: decalTex.get(d.text), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = d.ang; m.position.set(d.x, 0.07, d.z);
    scene.add(m);
  }

  /* sidewalks / blocks */
  const sideMat = toon(SIDE_C);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x0 = LINES[i] + HALF, x1 = LINES[i + 1] - HALF, z0 = LINES[j] + HALF, z1 = LINES[j + 1] - HALF;
    const w = x1 - x0, d = z1 - z0;
    const slab = box(w, 0.2, d, sideMat, { t: 0.08 });
    slab.position.set((x0 + x1) / 2, 0.1, (z0 + z1) / 2);
    slab.castShadow = false;
    scene.add(slab);
  }
  // outer sidewalks
  for (const s of [-1, 1]) {
    const a = box(2 * (CITY + SW), 0.2, SW, sideMat, { t: 0.08 }); a.position.set(0, 0.1, s * (CITY + SW / 2)); a.castShadow = false; scene.add(a);
    const b = box(SW, 0.2, 2 * CITY, sideMat, { t: 0.08 }); b.position.set(s * (CITY + SW / 2), 0.1, 0); b.castShadow = false; scene.add(b);
  }
  // red curb tops
  for (const rc of redCurbs) {
    const len = rc.to - rc.from;
    const m = new THREE.Mesh(new THREE.BoxGeometry(rc.axis === 'v' ? 0.35 : len, 0.22, rc.axis === 'v' ? len : 0.35), toon(0xe8424f));
    const off = rc.c + rc.side * (HALF + 0.15);
    if (rc.axis === 'v') m.position.set(off, 0.11, (rc.from + rc.to) / 2);
    else m.position.set((rc.from + rc.to) / 2, 0.11, off);
    scene.add(m);
  }

  /* textures */
  const windowTex = canvasTex(64, 64, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#9fc4e8'; g.fillRect(12, 12, 40, 36);
    g.fillStyle = '#d8ecff'; g.fillRect(14, 14, 16, 14);
    g.fillStyle = '#7d8fb8'; g.fillRect(12, 50, 40, 4);
  });
  windowTex.wrapS = windowTex.wrapT = THREE.RepeatWrapping;
  const nightTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (R() < 0.45) continue;
      g.fillStyle = pick(['#ffd79a', '#ffe9c4', '#bfe2ff', '#ffc27a']);
      g.fillRect(i * 64 + 12, j * 64 + 12, 40, 36);
    }
  });
  nightTex.wrapS = nightTex.wrapT = THREE.RepeatWrapping;

  const signTex = (text, bg, fg, vertical = true) => canvasTex(vertical ? 96 : 512, vertical ? 384 : 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vertical) {
      const chars = [...text]; const fs = Math.min(70, (h - 40) / chars.length);
      g.font = `900 ${fs}px ${FONT}`;
      chars.forEach((ch, k) => g.fillText(ch, w / 2, 20 + fs * (k + 0.5)));
    } else { g.font = `900 72px ${FONT}`; g.fillText(text, w / 2, h / 2 + 4); }
  });

  const SIGNS = [['便利商店', '#2f9e6e', '#fff'], ['早餐店', '#ffb43b', '#3a2200'], ['牛肉麵', '#c8343b', '#fff'], ['珍珠奶茶', '#7a4b2a', '#ffe9c7'],
    ['書局', '#3866c9', '#fff'], ['診所', '#ffffff', '#d12f3a'], ['藥局', '#3fa34d', '#fff'], ['咖啡', '#2d2a3e', '#ffd48a'],
    ['滷肉飯', '#f05a3c', '#fff'], ['補習班', '#6a4bd8', '#fff'], ['鹹酥雞', '#ffcf3a', '#7a1d12'], ['眼鏡行', '#18a0b5', '#fff']];

  /* buildings */
  const addBuilding = (x, z, w, d, h, faceDir) => {
    const col = pick(PALETTE);
    const tex = windowTex.clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 4)), Math.max(1, Math.round(h / 3.6)));
    const em = nightTex.clone(); em.needsUpdate = true; em.repeat.set(tex.repeat.x / 4, tex.repeat.y / 4); em.offset.set(R(), R());
    const side = new THREE.MeshToonMaterial({ color: col, map: tex, gradientMap: toon(0xffffff).gradientMap, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: 0 });
    world.nightMats.push(side);
    const roof = toon(new THREE.Color(col).multiplyScalar(0.82).getHex());
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, roof, roof, side, side]);
    m.position.set(x, h / 2 + 0.2, z);
    m.castShadow = m.receiveShadow = true;
    outlineBox(m, w, h, d, 0.15);
    scene.add(m);
    colliders.boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, kind: 'building' });
    // ground floor awning band
    const band = box(w + 0.6, 0.5, d + 0.6, toon(pick([0xff8b7a, 0x6fb7ff, 0xffd36b, 0x8fd19e, 0xb79cff])), { t: 0.06 });
    band.position.set(x, 3.4, z); scene.add(band);
    // roof props: Taiwanese rooftop water tower
    if (R() < 0.7) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 14), toon(pick([0xf2f2f2, 0x9fc4e8, 0xe7d36a])));
      tank.position.set(x + (R() - 0.5) * (w - 4), h + 2.1, z + (R() - 0.5) * (d - 4));
      tank.castShadow = true; outline(tank, 1.08); scene.add(tank);
      const legs = box(2, 1, 2, 0x707a96, { t: 0.05 }); legs.position.set(tank.position.x, h + 0.7, tank.position.z); scene.add(legs);
    }
    if (R() < 0.38) {
      const aw = w * 0.5, ad = d * 0.5;
      const add = box(aw, 2.6, ad, pick([0x4f8fd8, 0x5aa7c8, 0x7a8fb8]), { t: 0.08 });
      add.position.set(x - w * 0.18, h + 1.5, z + d * 0.18); add.castShadow = true; scene.add(add);
      const rf = box(aw + 0.6, 0.18, ad + 0.6, 0x3f6fae, { t: 0.05 }); rf.position.set(add.position.x, h + 2.9, add.position.z); rf.rotation.z = 0.06; scene.add(rf);
    }
    if (R() < 0.5) { const ac = box(2.2, 1.2, 1.6, 0xdfe3ea, { t: 0.06 }); ac.position.set(x + (R() - 0.5) * (w - 4), h + 0.8, z + (R() - 0.5) * (d - 4)); scene.add(ac); }
    // vertical shop sign facing road
    if (faceDir && R() < 0.85) {
      const [t, bg, fg] = pick(SIGNS);
      const sm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.6, 0.35), [toon(bg), toon(bg), toon(bg), toon(bg), new THREE.MeshBasicMaterial({ map: signTex(t, bg, fg) }), new THREE.MeshBasicMaterial({ map: signTex(t, bg, fg) })]);
      outlineBox(sm, 1.4, 5.6, 0.35, 0.06);
      const [fx, fz] = faceDir;
      sm.position.set(x + fx * (w / 2 + 0.9), Math.min(h - 3, 9), z + fz * (d / 2 + 0.9));
      sm.rotation.y = fx !== 0 ? 0 : Math.PI / 2;
      scene.add(sm);
    }
  };

  const special = { '0,-70': 'school', '-70,-70': 'park', '-70,0': 'market', '70,70': 'police', '-140,70': 'temple' };
  const betelBlocks = new Set(['70,-140', '-140,-140', '70,0']);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const a = LINES[i], b = LINES[j];
    const kind = special[a + ',' + b];
    const lot = (a2, b2) => {
      // lots inside block: 2×2
      for (const ox of [0, 1]) for (const oz of [0, 1]) {
        const cx = a2 + (ox ? 47 : 23), cz = b2 + (oz ? 47 : 23);
        const w = 14 + R() * 8, d = 14 + R() * 8;
        const centre = 1 - Math.min(1, Math.hypot(cx, cz) / 200);
        const h = 8 + R() * 14 + centre * 26;
        const face = R() < 0.5 ? [ox ? 1 : -1, 0] : [0, oz ? 1 : -1];
        if (!ox && !oz && betelBlocks.has(a2 + ',' + b2)) { buildBetel(a2 + 15, b2 + 15); continue; }
        addBuilding(cx, cz, w, d, h, face);
      }
    };
    if (!kind) lot(a, b);
    else if (kind === 'school') buildSchool(a, b);
    else if (kind === 'park') buildPark(a, b);
    else if (kind === 'market') buildMarket(a, b);
    else if (kind === 'police') buildPolice(a, b);
    else if (kind === 'temple') buildTemple(a, b);
  }

  function buildSchool(a, b) {
    const mx = a + 35, mz = b + 35;
    const main = box(44, 13, 12, 0xfff2dc, { t: 0.15 });
    main.position.set(mx, 6.7, b + 22); scene.add(main);
    colliders.boxes.push({ x0: mx - 22, x1: mx + 22, z0: b + 16, z1: b + 28 });
    const roofBand = box(45, 1.2, 13, 0xd9534f, { t: 0.1 }); roofBand.position.set(mx, 13.6, b + 22); scene.add(roofBand);
    const winRow = box(40, 0.8, 0.2, 0x8fbde8, { outline: false });
    for (const y of [4, 8, 11.2]) { const r = winRow.clone(); r.position.set(mx, y, b + 28.1); scene.add(r); }
    const name = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.2), new THREE.MeshBasicMaterial({ map: signTex('晴空國小', '#1f5fae', '#fff', false) }));
    name.position.set(mx, 10, b + 28.2); scene.add(name);
    // track & field
    const field = new THREE.Mesh(new THREE.PlaneGeometry(36, 18), toon(0x7cc46a)); field.rotation.x = -Math.PI / 2; field.position.set(mx, 0.22, b + 48); scene.add(field);
    const track = new THREE.Mesh(new THREE.RingGeometry(10, 13.5, 40), toon(0xd8644f)); track.rotation.x = -Math.PI / 2; track.scale.set(1.9, 1, 1); track.position.set(mx, 0.21, b + 48); scene.add(track);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12), toon(0xdddddd)); pole.position.set(a + 14, 6, b + 36); scene.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide, gradientMap: toon(0xffffff).gradientMap }));
    flag.position.set(a + 15.5, 11, b + 36); scene.add(flag); world.flag = flag;
  }
  function buildPark(a, b) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(12, 40), new THREE.MeshToonMaterial({ color: 0x6cc6f0, gradientMap: toon(0xffffff).gradientMap }));
    pond.rotation.x = -Math.PI / 2; pond.scale.set(1.3, 1, 1); pond.position.set(a + 30, 0.23, b + 38); scene.add(pond);
    colliders.circles.push({ x: a + 30, z: b + 38, r: 12 });
    // pavilion
    const px = a + 52, pz = b + 18;
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4), toon(0xc8423d)); p.position.set(px + dx, 2.2, pz + dz); outline(p, 1.15); scene.add(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.5, 3, 4), toon(0x3f8f6a)); roof.position.set(px, 5.6, pz); roof.rotation.y = Math.PI / 4; outline(roof, 1.05); roof.castShadow = true; scene.add(roof);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.45), toon(0xffcf4a)); tip.position.set(px, 7.3, pz); scene.add(tip);
    colliders.circles.push({ x: px, z: pz, r: 4.5 });
    for (let k = 0; k < 14; k++) world.trees.push([a + 12 + R() * 46, b + 12 + R() * 46, 1 + R() * 0.6]);
  }
  function buildMarket(a, b) {
    world.lanterns = [];
    const awn = [0xff6b6b, 0xffc145, 0x5ec7ff, 0x9b7bff, 0x6fd39a];
    for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) {
      const x = a + 14 + k * 8.4, z = b + 18 + row * 15;
      const st = box(6, 2.4, 4, 0xfff2df, { t: 0.08 }); st.position.set(x, 1.4, z); scene.add(st);
      const roof = box(7, 0.4, 5.2, awn[(k + row) % awn.length], { t: 0.08 }); roof.position.set(x, 3.4, z); roof.rotation.z = 0.08; scene.add(roof);
      colliders.boxes.push({ x0: x - 3, x1: x + 3, z0: z - 2, z1: z + 2 });
    }
    // lantern strings
    const lanternGeo = new THREE.SphereGeometry(0.42, 10, 8);
    const lmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.7, 0.4) });
    const lan = new THREE.InstancedMesh(lanternGeo, lmat, 3 * 14);
    let n = 0;
    for (let row = 0; row < 3; row++) for (let k = 0; k < 14; k++) {
      const x = a + 10 + k * 3.8, z = b + 25.5 + row * 15, y = 5.2 - Math.sin((k / 13) * Math.PI) * 0.8;
      lan.setMatrixAt(n++, new THREE.Matrix4().makeTranslation(x, y, z));
    }
    scene.add(lan);
    // drink stall at the road (z = 0 road, south side), entrance marker
    const sx = a + 35, sz = b + 13;
    const stall = box(7, 2.6, 4, 0xffe9b8, { t: 0.1 }); stall.position.set(sx, 1.5, sz); scene.add(stall);
    const sroof = box(8, 0.5, 5, 0xff4f6d, { t: 0.1 }); sroof.position.set(sx, 3.6, sz); scene.add(sroof);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.8), new THREE.MeshBasicMaterial({ map: signTex('夜市啤酒攤', '#ff4f6d', '#fff7d6', false) }));
    sign.position.set(sx, 4.8, sz - 2.1); sign.rotation.y = Math.PI; scene.add(sign);
    colliders.boxes.push({ x0: sx - 3.5, x1: sx + 3.5, z0: sz - 2, z1: sz + 2 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.8, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.6, 0.5), transparent: true, opacity: 0.85 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(sx, 0.09, 3.2); scene.add(ring);
    world.drinkSpot = { x: sx, z: 3.2, ring };
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: signTex('星燈夜市', '#c8283c', '#ffe7a8', false), side: THREE.DoubleSide }));
    gate.position.set(a + 35, 7.5, b + 64); scene.add(gate);
    for (const dx of [-8.5, 8.5]) { const p = box(0.8, 9, 0.8, 0xc8283c, { t: 0.06 }); p.position.set(a + 35 + dx, 4.6, b + 64); scene.add(p); colliders.circles.push({ x: a + 35 + dx, z: b + 64, r: 0.6 }); }
  }
  function buildBetel(x, z) {
    const st = box(5, 3, 4, 0xfff5e6, { t: 0.08 }); st.position.set(x, 1.7, z); scene.add(st);
    const glassF = box(4.4, 1.8, 0.1, 0x9fd8ff, { outline: false }); glassF.position.set(x, 1.6, z - 2.05); scene.add(glassF);
    colliders.boxes.push({ x0: x - 2.5, x1: x + 2.5, z0: z - 2, z1: z + 2 });
    const neonCols = [new THREE.Color(3, 0.4, 1.6), new THREE.Color(0.4, 2.8, 1.2), new THREE.Color(0.5, 1.4, 3.2)];
    for (let k = 0; k < 3; k++) {
      const n = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: neonCols[k] }));
      n.position.set(x, 3.3 + k * 0.22, z - 2.1); scene.add(n); world.nightLights.push(n);
    }
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.3), new THREE.MeshBasicMaterial({ map: signTex('檳榔・菸酒・飲料', '#1d9e5a', '#fff', false) }));
    sg.position.set(x, 4.3, z - 2.05); sg.rotation.y = Math.PI; scene.add(sg);
  }
  function buildTemple(a, b) {
    const cx = a + 35, hz = b + 44;
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(46, 48), toon(0xd9a184)); plaza.rotation.x = -Math.PI / 2; plaza.position.set(cx, 0.22, b + 35); scene.add(plaza);
    const hall = box(24, 6, 12, 0xc8423d, { t: 0.14 }); hall.position.set(cx, 3.2, hz); scene.add(hall);
    colliders.boxes.push({ x0: cx - 12, x1: cx + 12, z0: hz - 6, z1: hz + 6 });
    const base = box(26, 0.6, 14, 0xe9dccb, { t: 0.08 }); base.position.set(cx, 0.3, hz); scene.add(base);
    const roof = box(28, 0.9, 15, 0xe0762a, { t: 0.12 }); roof.position.set(cx, 6.6, hz); scene.add(roof);
    const roof2 = box(20, 1.6, 9, 0xe0762a, { t: 0.12 }); roof2.position.set(cx, 7.7, hz); scene.add(roof2);
    const ridge = box(21, 0.5, 1, 0x2f8f6a, { t: 0.08 }); ridge.position.set(cx, 8.7, hz); scene.add(ridge);
    for (const s of [-1, 1]) { // swallow-tail ridge ends
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 6), toon(0x2f8f6a)); tail.position.set(cx + s * 11.2, 9.4, hz); tail.rotation.z = -s * 0.9; outline(tail, 1.1); scene.add(tail);
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.55), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.8, 0.4) })); pearl.position.set(cx + s * 3, 9.3, hz); scene.add(pearl);
    }
    const doorTex = signTex('晴空宮', '#a52a26', '#ffe08a', false);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.8), new THREE.MeshBasicMaterial({ map: doorTex })); door.position.set(cx, 5.1, hz - 6.1); door.rotation.y = Math.PI; scene.add(door);
    for (const dx of [-8, -3, 3, 8]) { const col = box(0.8, 5.4, 0.8, 0xa52a26, { t: 0.06 }); col.position.set(cx + dx, 3, hz - 6.4); scene.add(col); }
    // gate
    const gz = b + 12;
    for (const s of [-1, 1]) { const p = box(1, 7, 1, 0xc8423d, { t: 0.08 }); p.position.set(cx + s * 7, 3.5, gz); scene.add(p); colliders.circles.push({ x: cx + s * 7, z: gz, r: 0.8 }); }
    const beam = box(17, 1, 1.4, 0xe0762a, { t: 0.1 }); beam.position.set(cx, 7.3, gz); scene.add(beam);
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.4), new THREE.MeshBasicMaterial({ map: doorTex })); gs.position.set(cx, 6.2, gz - 0.55); gs.rotation.y = Math.PI; scene.add(gs);
    // incense burner + lanterns
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.1, 1.6, 12), toon(0x8a6a3a)); burner.position.set(cx, 1.0, hz - 12); outline(burner, 1.06); scene.add(burner);
    colliders.circles.push({ x: cx, z: hz - 12, r: 1.6 });
    const smoke = new THREE.Mesh(new THREE.SphereGeometry(0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.2, 0.3) })); smoke.position.set(cx, 2, hz - 12); scene.add(smoke);
    for (let k = -4; k <= 4; k++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.5, 0.3) }));
      l.scale.y = 1.3; l.position.set(cx + k * 2.4, 5.6, hz - 6.8); scene.add(l);
    }
    world.temple = { x: cx, z: hz };
  }
  function buildPolice(a, b) {
    const x = a + 35, z = b + 30;
    const st = box(28, 10, 14, 0xf3f6ff, { t: 0.15 }); st.position.set(x, 5.2, z); scene.add(st);
    colliders.boxes.push({ x0: x - 14, x1: x + 14, z0: z - 7, z1: z + 7 });
    const stripe = box(28.4, 1.2, 14.4, 0x2a5bd7, { t: 0.06 }); stripe.position.set(x, 7.5, z); scene.add(stripe);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), new THREE.MeshBasicMaterial({ map: signTex('晴空派出所', '#2a5bd7', '#fff', false) }));
    sign.position.set(x, 3.6, z - 7.1); sign.rotation.y = Math.PI; scene.add(sign);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.2, 3) })); lamp.position.set(x, 10.8, z); scene.add(lamp);
  }

  /* traffic signals & signs */
  const poleMat = toon(0x6f7894);
  const housingMat = toon(0x2f3346);
  const signalOff = new THREE.MeshBasicMaterial({ color: 0x2b2e3d });
  const lampOn = {
    r: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.35, 0.3) }),
    y: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.1, 0.3) }),
    g: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.8, 1.4) }),
  };
  const lampGeo = new THREE.CircleGeometry(0.32, 16);
  const approaches = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  const placeSignal = (ix, ap) => {
    const [dx, dz] = approaches[ap];
    const rx = -dz, rz = dx; // right vector
    const axis = dz !== 0 ? 'v' : 'h';
    const cornerX = ix.cx - dx * (HALF + 2.5) + rx * (HALF + 2), cornerZ = ix.cz - dz * (HALF + 2.5) + rz * (HALF + 2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6.4, 8), poleMat); pole.position.set(cornerX, 3.4, cornerZ); outline(pole, 1.25); scene.add(pole);
    colliders.circles.push({ x: cornerX, z: cornerZ, r: 0.4, kind: 'pole' });
    const armLen = HALF + 1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, armLen), poleMat);
    arm.position.set(cornerX - rx * armLen / 2, 6.3, cornerZ - rz * armLen / 2);
    arm.rotation.y = Math.atan2(rx, rz); scene.add(arm);
    const hx = cornerX - rx * (armLen - 0.8), hz = cornerZ - rz * (armLen - 0.8);
    const housing = new THREE.Group();
    housing.position.set(hx, 6.3, hz);
    housing.rotation.y = Math.atan2(-dx, -dz); // face oncoming traffic
    const hb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.5), housingMat); outlineBox(hb, 2.4, 0.9, 0.5, 0.06); housing.add(hb);
    const lamps = {};
    ['r', 'y', 'g'].forEach((k, n) => { const l = new THREE.Mesh(lampGeo, signalOff); l.position.set((n - 1) * 0.75, 0, 0.26); housing.add(l); lamps[k] = l; });
    scene.add(housing);
    ix.housings.push({ axis, lamps, state: null });
  };
  const stopSignTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#d7263d'; g.beginPath();
    for (let k = 0; k < 8; k++) { const ang = Math.PI / 8 + k * Math.PI / 4; g.lineTo(128 + 124 * Math.cos(ang), 128 + 124 * Math.sin(ang)); }
    g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 10; g.stroke();
    g.fillStyle = '#fff'; g.font = `900 150px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('停', 128, 138);
  });
  const roundSign = (txt, ring = '#d7263d') => canvasTex(256, 256, (g) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
    g.strokeStyle = ring; g.lineWidth = 26; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke();
    g.fillStyle = '#1b1b2a'; g.font = `900 ${txt.length > 2 ? 92 : 120}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 136);
  });
  const signPost = (x, z, tex, faceAngle, h = 3.2, shape = 'circle') => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h), poleMat); p.position.set(x, h / 2, z); scene.add(p);
    const geo = shape === 'circle' ? new THREE.CircleGeometry(0.75, 28) : shape === 'oct' ? new THREE.CircleGeometry(0.8, 8, Math.PI / 8) : new THREE.PlaneGeometry(1.8, 0.9);
    const s = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    s.position.set(x, h + 0.4, z); s.rotation.y = faceAngle; scene.add(s);
    colliders.circles.push({ x, z, r: 0.25, kind: 'pole' });
  };
  for (const ix of intersections) {
    if (ix.type === 'signal') {
      for (const ap of ['N', 'S', 'E', 'W']) {
        const [dx, dz] = approaches[ap];
        // skip approaches that come from outside the road network
        const fromX = ix.cx - dx * 20, fromZ = ix.cz - dz * 20;
        const info = roadInfo(fromX, fromZ);
        if (info.type !== 'road') continue;
        placeSignal(ix, ap);
      }
    } else if (ix.type === 'stop') {
      const ap = ix.minor === 'h' ? (ix.cx > 0 ? 'E' : 'W') : (ix.cz > 0 ? 'S' : 'N');
      const [dx, dz] = approaches[ap];
      const rx = -dz, rz = dx;
      signPost(ix.cx - dx * (HALF + 3) + rx * (HALF + 1.5), ix.cz - dz * (HALF + 3) + rz * (HALF + 1.5), stopSignTex, Math.atan2(-dx, -dz), 2.6, 'oct');
      // painted 停
      const t = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.font = `900 110px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('停', 64, 70); }), transparent: true }));
      t.rotation.x = -Math.PI / 2; t.rotation.z = Math.atan2(-dx, -dz);
      t.position.set(ix.cx - dx * (HALF + 9) + rx * 3, 0.07, ix.cz - dz * (HALF + 9) + rz * 3);
      scene.add(t);
    }
  }
  // speed / one-way signs
  const s30 = roundSign('30'), s50 = roundSign('50'), s100 = roundSign('100'), noEntry = canvasTex(256, 256, (g) => {
    g.fillStyle = '#d7263d'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(40, 108, 176, 40);
  });
  const oneWay = canvasTex(256, 128, (g) => {
    g.fillStyle = '#1f5fae'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#fff'; g.font = `900 46px ${FONT}`; g.textAlign = 'center'; g.fillText('單行道', 128, 52);
    g.beginPath(); g.moveTo(40, 92); g.lineTo(190, 92); g.lineTo(190, 76); g.lineTo(226, 98); g.lineTo(190, 120); g.lineTo(190, 104); g.lineTo(40, 104); g.fill();
  });
  // school zone entries
  signPost(-8, 20, s30, Math.PI / 2); signPost(84, -20, s30, -Math.PI / 2); signPost(20, -84, s30, Math.PI); signPost(50, 14, s30, 0);
  signPost(-8.5, -110, s50, Math.PI / 2); signPost(110, 8.5, s50, 0); signPost(-110, -8.5, s50, Math.PI);
  for (const [x, z, a] of [[0 + 8, -RING_IN - 14, 0], [RING_IN + 14, 8, Math.PI / 2], [-8, RING_IN + 14, Math.PI], [-RING_IN - 14, -8, -Math.PI / 2]]) signPost(x, z, s100, a);
  // one-way at x=70: no entry for southbound at each intersection's north side, one-way arrows
  for (const cz of LINES) {
    if (cz > -140) signPost(ONE_WAY_X + HALF + 1.5, cz - HALF - 2, noEntry, Math.PI, 2.8);
    if (cz < 140) { const p = signPost(ONE_WAY_X - HALF - 1.5, cz + HALF + 12, oneWay, Math.PI / 2, 3, 'rect'); void p; }
  }

  /* speed cameras (測速照相) */
  const camTex = canvasTex(256, 128, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#1b1b2a'; g.lineWidth = 8; g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#1b1b2a'; g.font = `900 34px ${FONT}`; g.textAlign = 'center'; g.fillText('前有測速照相', 128, 56);
    g.fillRect(96, 70, 64, 40); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 90, 12, 0, 7); g.fill();
  });
  for (const [x, z, sx, sz, face] of [[100, 8.5, 45, 8.5, -Math.PI / 2], [8.5, -105, 8.5, -45, Math.PI], [0, -208.5, 60, -208.5, Math.PI / 2], [-105, -61.5, -45, -61.5, Math.PI / 2]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.2, 8), poleMat2()); pole.position.set(x, 2.6, z); outline(pole, 1.2); scene.add(pole);
    const cam = box(0.7, 0.6, 1.1, 0xf0f2f8, { t: 0.05 }); cam.position.set(x, 5.2, z); cam.rotation.y = face; scene.add(cam);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), new THREE.MeshBasicMaterial({ color: 0x223 })); lens.position.set(x - Math.sin(face) * 0.56, 5.2, z - Math.cos(face) * 0.56); lens.rotation.y = face + Math.PI; scene.add(lens);
    colliders.circles.push({ x, z, r: 0.35, kind: 'pole' });
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3), poleMat2()); sp.position.set(sx, 1.5, sz); scene.add(sp);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: camTex, side: THREE.DoubleSide })); sg.position.set(sx, 3.3, sz); sg.rotation.y = face; scene.add(sg);
    world.cameras.push({ x, z });
  }
  function poleMat2() { return toon(0x6f7894); }

  // traffic cones "reserving" parking in front of shops (路邊三角錐占位)
  const coneGeo = new THREE.ConeGeometry(0.32, 0.8, 10);
  const coneMat = toon(0xff7a2f);
  for (const [axis, c, side, from] of [['h', -70, 1, 95], ['v', 70, 1, -125], ['h', 140, -1, -40], ['v', -140, -1, 20], ['h', 70, -1, 100]]) {
    for (let k = 0; k < 3; k++) {
      const along = from + k * 2.4, off = c + side * (HALF - 0.45);
      const x = axis === 'v' ? off : along, z = axis === 'v' ? along : off;
      const cone = new THREE.Mesh(coneGeo, coneMat); cone.position.set(x, 0.45, z); outline(cone, 1.12); cone.castShadow = true; scene.add(cone);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 10), toon(0xffffff)); band.position.set(x, 0.55, z); scene.add(band);
      colliders.circles.push({ x, z, r: 0.3, kind: 'cone' });
    }
  }

  /* trees & lamps along sidewalks */
  world.trees = world.trees || [];
  const lamps = [];
  for (const c of LINES) for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const a = LINES[k] + HALF + 12, b = LINES[k + 1] - HALF - 12;
      for (let t = a; t <= b; t += 12) {
        const off = c + s * (HALF + 2.6);
        const v = [off, t], h = [t, off];
        const isTree = ((t / 12) | 0) % 2 === 0;
        for (const [x, z] of [v, h]) {
          if (Math.abs(x) > CITY + SW || Math.abs(z) > CITY + SW) continue;
          if (onRedCurbSide(x, z)) continue;
          if (isTree) world.trees.push([x, z, 0.75 + R() * 0.25]); else lamps.push([x, z]);
        }
      }
    }
  }
  function onRedCurbSide() { return false; }
  // outskirts trees
  for (let k = 0; k < 160; k++) {
    const ang = R() * Math.PI * 2, rad = 160 + R() * 330;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m > RING_IN - 6 && m < RING_OUT + 6) continue;
    if (Math.abs(x) < 10 || Math.abs(z) < 10) continue;
    world.trees.push([x, z, 1.2 + R() * 1.2]);
  }

  // instanced trees
  const nT = world.trees.length;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 2.6, 7), toon(0x9a6b4c), nT);
  const canGeo = new THREE.IcosahedronGeometry(2.2, 1);
  const canopyMats = [toon(0x5fbf6a), toon(0x7ed07a), toon(0xf4a6c0)];
  const canopies = canopyMats.map(m => new THREE.InstancedMesh(canGeo, m, nT));
  const canOut = new THREE.InstancedMesh(canGeo, OUTLINE, nT);
  const counts = [0, 0, 0];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  world.trees.forEach(([x, z, s], n) => {
    M.compose(P.set(x, 1.3 * s + 0.2, z), Q.identity(), S.set(s, s, s)); trunk.setMatrixAt(n, M);
    const kind = R() < 0.12 ? 2 : R() < 0.5 ? 0 : 1;
    M.compose(P.set(x, 3.6 * s + 0.2, z), Q.setFromEuler(new THREE.Euler(0, R() * 3, 0)), S.set(s * 1.1, s, s * 1.1));
    canopies[kind].setMatrixAt(counts[kind]++, M);
    M.compose(P.set(x, 3.6 * s + 0.2, z), Q, S.set(s * 1.16, s * 1.06, s * 1.16)); canOut.setMatrixAt(n, M);
    colliders.circles.push({ x, z, r: 0.5 * s + 0.2, kind: 'tree' });
  });
  canopies.forEach((c, k) => { c.count = counts[k]; c.castShadow = true; scene.add(c); });
  trunk.castShadow = true; scene.add(trunk); scene.add(canOut);

  const lampPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.14, 6, 6), poleMat, lamps.length);
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.2) });
  world.lampHeadMat = lampHeadMat;
  const lampHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 10, 8), lampHeadMat, lamps.length);
  lamps.forEach(([x, z], n) => {
    lampPole.setMatrixAt(n, new THREE.Matrix4().makeTranslation(x, 3, z));
    lampHead.setMatrixAt(n, new THREE.Matrix4().makeTranslation(x, 6.1, z));
    colliders.circles.push({ x, z, r: 0.35, kind: 'pole' });
  });
  scene.add(lampPole, lampHead);

  /* distant mountains & clouds */
  const mtnMats = [toon(0x7fb58f), toon(0x8ec2a0), toon(0x9cbfd8)];
  for (let k = 0; k < 26; k++) {
    const ang = (k / 26) * Math.PI * 2 + R() * 0.2, rad = 520 + R() * 160;
    const h = 70 + R() * 130, r = 80 + R() * 90;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMats[k % 3]);
    m.position.set(Math.cos(ang) * rad, h / 2 - 2, Math.sin(ang) * rad); m.rotation.y = R() * 3;
    scene.add(m);
    if (h > 150) { const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.28, h * 0.28, 7), toon(0xffffff)); cap.position.set(m.position.x, h - h * 0.14 - 2, m.position.z); cap.rotation.y = m.rotation.y; scene.add(cap); }
  }
  world.clouds = new THREE.Group();
  const cloudMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toon(0xffffff).gradientMap, emissive: 0x8899bb, emissiveIntensity: 0.35 });
  for (let k = 0; k < 22; k++) {
    const c = new THREE.Group();
    const n = 4 + Math.floor(R() * 4);
    for (let q = 0; q < n; q++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(8 + R() * 10, 14, 10), cloudMat);
      s.position.set(q * 10 - n * 5, R() * 6, (R() - 0.5) * 10); s.scale.y = 0.7;
      c.add(s);
    }
    c.position.set((R() - 0.5) * 1200, 110 + R() * 70, (R() - 0.5) * 1200);
    world.clouds.add(c);
  }
  scene.add(world.clouds);

  /* signal update */
  world.updateSignals = (t) => {
    for (const ix of intersections) {
      if (ix.type !== 'signal') continue;
      for (const h of ix.housings) {
        const st = lightFor(ix, h.axis, t);
        if (st === h.state) continue;
        h.state = st;
        for (const k of ['r', 'y', 'g']) h.lamps[k].material = k === st ? lampOn[k] : signalOff;
      }
    }
  };
  world.setNight = (k) => {
    for (const m of world.nightMats) m.emissiveIntensity = k * 1.15;
    world.lampHeadMat.color.setRGB(1.2 + k * 2.2, 1.1 + k * 1.8, 0.9 + k * 1.0);
    cloudMat.emissive.setHex(k > 0.5 ? 0x334477 : 0x8899bb);
  };
  world.update = (t, dt) => {
    world.updateSignals(t);
    world.clouds.children.forEach((c, k) => { c.position.x += dt * (1.5 + (k % 3)); if (c.position.x > 650) c.position.x = -650; });
    if (world.drinkSpot) world.drinkSpot.ring.material.opacity = 0.55 + Math.sin(t * 4) * 0.3;
    if (world.flag) world.flag.rotation.y = Math.sin(t * 2) * 0.3;
  };

  return world;
}
