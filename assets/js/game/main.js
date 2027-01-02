// 罰單物語 — main game loop
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { cityOutput } from './city-output.js';
import { makePhotoMode, photoPose } from './photo.js';
import { buildWorld, roadInfo as cityRoad, zoneAt as cityZone, G } from './world.js';
import * as cityMod from './world.js'; // optional exports: roadNameAt, DISTRICTS
import { Patrol } from './patrol.js';
import { playerName, WALK_ANGLE, withinReach } from './online-protocol.js';
import { animateWalker, makeWalker } from './people.js';
import { makeCar, makeRider, makeLabel, makeSkin, patrolLights, setIndicators, TAIL, HEAD } from './vehicles.js';
import { updateLOD } from './kit.js';
import { ENV } from './env.js';
import { Fx } from './fx.js';
import { brakeOrReverse } from './brake.js';
import { streetReflection } from './road-light.js';
import { TIERS, AutoQuality, TouchBudget, touchSize, tierOf } from './quality.js';
import { Traffic } from './traffic.js';
import { makeShowroom, SHOWROOM } from './showroom.js';
import { Rules } from './rules.js';
import { Chaos } from './chaos.js';
import { streetSession } from './street-session.js';
import { captureTicket, captureFrame } from './casebook.js';
import { releaseTrim, trim } from './trim.js';
import { WINDOW_RANGE } from './street-protocol.js';
import { UI, storeSave, loadSave } from './ui.js';
import { Sound } from './audio.js';
import { Cockpit } from './cockpit.js';
import { ACHIEVEMENTS, SKINS, isUnlocked } from './progress.js';
import { BY_SLUG } from '../violations-data.js';
import { radioLine } from './radio.js';
import { DriveChallenge } from './challenge.js';
import { StarTour } from './tour.js';
import { makeStarMarker } from './star-marker.js';
import { streetRoute, steerPoint } from './chase.js';
import { SPOT, RETURN, BORE, JUNCTION, PORTAL, EXIT, PLAZA, CRUISE, TunnelTrip, mountainRoad as cityTunnel } from './hsuehshan.js';
import { HEAVY } from './knock.js';
import { VehicleDamage, closingSpeed, collision, REPAIR_TIME } from './impact.js';
import { Blasts, scorched } from './blast.js';
import { Checkpoint, TEST } from './checkpoint.js';
import { Roadblock } from './roadblock.js';
import { keepGap } from './rules.js';
import { hookBox, approachOf } from './layout.js';
import { settleDaily } from './daily.js';
import { CONDITIONS, SANBAO, addRecord, conditionOf, patrolTarget } from './conditions.js';

/* ---------------- which map: 晴空市, or the real 信義區 (its page names the map file) ---------------- */
const site = document.body.dataset.map ? await (await import('./xinyi.js')).openXinyi(document.body.dataset.map) : null;
const online = document.body.dataset.online ? (await import('./online.js')).online : null;
const worldMod = site ? { roadNameAt: site.roadNameAt } : cityMod;
const roadInfo = site ? site.roadInfo : cityRoad, zoneAt = site ? site.zoneAt : cityZone, mountainRoad = site ? () => null : cityTunnel;

/* ---------------- renderer ---------------- */
const params = new URLSearchParams(location.search);
const riding = params.get('role') === 'scooter', walking = params.get('role') === 'walk' && !site;
const role = walking ? 'walk' : riding ? 'scooter' : 'car';
const officer = role === 'car' && params.get('role') === 'police';
let citations = 0;
const tunnel = new TunnelTrip();
let assist = !site && !officer && role === 'car' && params.get('mode') === 'tunnel';
const challenge = new DriveChallenge();
const tour = new StarTour();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.getElementById('scene');
const coarse = matchMedia('(pointer: coarse)').matches || params.get('controls') === 'touch';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); // the composer target is multisampled instead
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, site ? 3400 : 2200);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0xa6c48a, 1.55);
scene.add(hemi);
const sunL = new THREE.DirectionalLight(0xfff1dc, 2.4);
sunL.castShadow = true;
Object.assign(sunL.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 300 });
sunL.shadow.bias = -0.0008;
sunL.shadow.normalBias = 0.04;
scene.add(sunL, sunL.target);

let tier = -1, photos, street, lightMode=false;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: coarse ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera));
const cockpit = walking ? null : new Cockpit(role, document.createElement('canvas')); // the driver's-seat view
if (cockpit) { cockpit.from = camera; composer.addPass(cockpit); }
let bloom;
function setBloom(enabled) {
  if (enabled && !bloom) {
    bloom = new UnrealBloomPass(new THREE.Vector2(4,4), .6, .5, 1.35);
    const setSize = bloom.setSize.bind(bloom);
    bloom.setSize = (w,h) => setSize(w*TIERS[tier].bloom,h*TIERS[tier].bloom);
    composer.insertPass(bloom,composer.passes.length-1);
  } else if (!enabled && bloom) {
    composer.removePass(bloom);
    bloom.dispose();
    bloom = null;
  }
}
const output = cityOutput();
composer.addPass(output);
const pulseCenter = new THREE.Vector3();

/* picture quality: a fixed tier or the automatic governor (quality.js) */
const governor = coarse ? new TouchBudget() : new AutoQuality();
const startupQuality=coarse ? loadSave().quality : null;
function applyTier(n) {
  const light=coarse && n<=1;
  if (n === tier && lightMode===light) return;
  tier = n;
  lightMode=light;
  const T = light ? {...TIERS[n],samples:0,bloom:0} : TIERS[n];
  renderer.shadowMap.enabled=!light;
  sunL.castShadow=!light;
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== T.samples) { t.samples = T.samples; t.dispose(); }
  if (sunL.shadow.mapSize.x !== T.shadow) { sunL.shadow.mapSize.set(T.shadow, T.shadow); sunL.shadow.map?.dispose(); sunL.shadow.map = null; }
  setBloom(T.bloom > 0);
  resize();
}
function resize() {
  if (photos?.open) return; // fixed export dimensions until the viewfinder closes
  const dpr = Math.min(devicePixelRatio,lightMode?touchSize(innerWidth,innerHeight,tier===0?.82:1.08):TIERS[tier].dpr);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
}
applyTier(startupQuality&&startupQuality!=='auto'?tierOf(startupQuality):governor.tier);
addEventListener('resize', resize);

/* ---------------- world ---------------- */
const world = site ? site.build(scene) : buildWorld(scene, { walking });
const reflectStreet = streetReflection(scene, world);
const starMarker = makeStarMarker();
scene.add(starMarker);
// knocked-over street furniture: the car loses some speed, the camera shakes, chips fly; leaving a
// knocked-down pole / lamp / tree behind counts as a collision (肇事) like before
world.knock.onKnock = (prop, speed, K, o) => {
  if (o.owner !== player) return;
  player.vf *= K.slow; player.vl *= K.slow;
  if (!reducedMotion.matches) state.shake = Math.max(state.shake, Math.min(0.8, (1 - K.slow) * 2.2 + speed / 60));
  sound.knock(prop.kind, speed);
  stats().knocked = (stats().knocked || 0) + 1;
  if (HEAVY.has(prop.kind) && speed > 5) {
    rules.collision(player.x, player.z);
    pendingImpact = Math.max(pendingImpact, speed * (1 - K.slow) * 1.7);
  }
};
world.time = 0;

const fx = new Fx(scene, { tunnel: !site });
fx.lamps(world.lamps);

/* ---------------- input ---------------- */
const input = {
  touch: coarse, officer,
  keys: { up: false, down: false, left: false, right: false, space: false },
  keyboard: new Set(),
  taps: [],
  tap(code) { this.taps.push(code); },
  read(dt) {
    const pads = this.releaseIndoor || this.releaseTouch;
    const keys = pads ? pads.sample(dt) : this.keys;
    if (!this.keyboard.size) return keys;
    const merged = { ...keys };
    for (const code of this.keyboard) merged[KEYMAP[code]] = true;
    return merged;
  },
  release() {
    this.releaseTouch?.();
    this.releaseActions?.();
    this.releaseIndoor?.();
    this.releaseLook?.();
    this.keyboard.clear();
    for (const k in this.keys) this.keys[k] = false;
    this.taps.length = 0;
  },
};
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'space' };
addEventListener('keydown', (e) => {
  if (photos?.open || street?.sheet.open || state.finish || (online && document.querySelector('.crew-dialog[open]'))) return;
  if (KEYMAP[e.code]) { if (!e.repeat) input.keyboard.add(e.code); e.preventDefault(); }
  else if (!e.repeat) input.tap(e.code);
  if (e.code === 'Tab') e.preventDefault();
});
addEventListener('keyup', e => input.keyboard.delete(e.code));
addEventListener('blur', () => input.release());
addEventListener('pagehide', () => input.release());
document.addEventListener('visibilitychange', () => { if (document.hidden) input.release(); });
matchMedia('(orientation: portrait)').addEventListener?.('change', () => input.release());

const ui = new UI(document.getElementById('ui'), input, role, site);
if (cockpit) cockpit.mapTex.image = ui.el.minimap;
const save = () => ui.save;
const stats = () => ui.save.stats;
const sound = new Sound();
// The first control input on this page can unlock audio even on a direct visit.
function unlockAudio() {
  sound.init();
  if (sound.ctx?.state === 'running') {
    for (const event of audioEvents) removeEventListener(event, unlockAudio, true);
  }
}
const audioEvents = ['keydown', 'pointerdown', 'pointerup'];
for (const event of audioEvents) addEventListener(event, unlockAudio, true);

const SEAT = 3; // state.camMode of the driver's-seat view
const state = { paused: false, menu: false, garageCam: false, camMode: 0, inside: false, clean: 0, shake: 0, zoneId: null, pending: [], dispatchAt: 0, tod: Math.max(0, ['day', 'dusk', 'night', 'rain'].indexOf(params.get('time'))), hornElise: 0, sessionDrive: 0, pullStart: 0, achT: 0 };

/* ---------------- player ---------------- */
const player = {
  role, officer, helmet: false,
  x: -1.5 * G, z: G + (walking ? 9.35 : 3), h: Math.PI / 2, vf: 0, vl: 0, steer: 0, steerIn: 0,
  kmh: 0, speed: 0, vx: 0, vz: 0, r: 2.0,
  belt: false, phone: false, sigL: false, sigR: false, drunk: 0, duiReported: false, handbrake: false,
  lights: riding || assist || (!walking && state.tod > 0), // light the road on evening and rainy starts
};
if (assist) Object.assign(player, SPOT);
if (site) Object.assign(player, site.start);
if (online) await online.spawn(player);
let car = null;
// 玩家車的煞車燈與倒車燈：煞車時尾燈大亮，倒車時亮白燈
const TAIL_ON = new THREE.Color(4.2, 0.32, 0.28);
const PLAYER_TAIL = TAIL.clone(), PLAYER_HEAD = HEAD.clone();
const REV_LAMP = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 2.8) });
const HEAD_OFF = new THREE.Color(0.62, 0.68, 0.76);
const headlight = new THREE.SpotLight(0xfff0d0, 0, 80, 0.6, 0.55, 1.2);
headlight.position.set(0, 1.2, 2.2);
headlight.target.position.set(0, 0, 22);
function setSkin(id, color) {
  const skin = SKINS.find(k => k.id === id);
  if (officer) id = 'police';
  else if (!skin || !isUnlocked(save(), skin)) id = 'sakura';
  if (car) { releaseTrim(car); car.remove(headlight, headlight.target); scene.remove(car); }
  car = riding ? makeRider() : walking ? makeWalker() : makeSkin(id, color);
  car.rotation.order = 'YXZ'; // yaw, then pitch (brake dive) and roll in the car's own frame
  const tails = [];
  car.traverse(o => {
    if (!o.isMesh) return;
    if (o.material === TAIL) { o.material = PLAYER_TAIL; tails.push(o); }
    if (o.material === HEAD) o.material = PLAYER_HEAD;
  });
  if (role === 'car' && tails.length) { // white reversing lamps inside the tail lamps
    const box = new THREE.Box3(); car.updateMatrixWorld(true);
    for (const t of tails) box.union(t.geometry.computeBoundingBox() ?? t.geometry.boundingBox);
    car.userData.revLamps = [-1, 1].map(side => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.05), REV_LAMP);
      m.position.set(side * box.max.x * 0.42, (box.min.y + box.max.y) / 2, box.min.z - 0.01); m.visible = false; car.add(m); return m;
    });
  }
  if(!walking) trim(car,save(),id);
  car.traverse(part => part.layers.enable(SHOWROOM));
  if (cockpit) { cockpit.fit(id, color); state.inside = null; }
  if (!walking) car.add(headlight, headlight.target);
  scene.add(car);
  // footprint: a row of circles (see bodies); cars used to be one 2 m circle that scraped things it never touched
  const vehicle = street?.park || player;
  Object.assign(vehicle, role === 'car' ? { half: id === 'garbage' ? 3.1 : 2.15, width: 1.08, r: 1.12 } : { half: riding ? 0.88 : 0.38, width: riding ? 0.36 : 0.38, r: riding ? 0.62 : 0.38 });
  player.size = role === 'car' ? 2 : car.userData.radius || 1;
  if (role === 'car' && !officer) {
    save().skin = id; save().color = color;
    storeSave(save());
  }
  car.position.set(vehicle.x, 0, vehicle.z); car.rotation.y = vehicle.h;
}
setSkin(save().skin, save().color);

/* ---------------- police ---------------- */
const police = { mesh: makeCar(0xffffff, { police: true }), active: false, state: 'idle', x: 0, z: 0, h: 0, v: 0, r: 1.12, half: 2.16, width: 1.0, timer: 0, still: 0, far: 0, stuck: 0, lastX: 0, lastZ: 0 };
police.mesh.visible = false;
scene.add(police.mesh);

let profiling=false;
function selectMode(mode) {
  profiling=mode==='profile';
  challenge.active = tour.active = false;
  if (mode !== 'tunnel') assist = false;
  if (mode === 'challenge') challenge.start();
  if (mode === 'stars') tour.start();
  ui.setChallenge(challenge);
}
ui.onChangeMode = mode => {
  if (site || online) { location.assign('../play/?mode=' + mode); return; }
  selectMode(mode);
  const url = new URL(location.href);
  if (mode === 'free') url.searchParams.delete('mode');
  else url.searchParams.set('mode', mode);
  history.replaceState(null, '', url);
  ui.toggleMenu(null, false);
  if (tour.active) ui.info('先去星燈夜市！跟著地圖上的星星走。');
  else ui.info(challenge.active ? '守法挑戰開始！繫好安全帶，在速限內前進。' : '已切換為自由探索。');
};
ui.onSkin = (id, color) => {
  if (walking) {
    patrol.count = 0;
    for (const c of patrol.cases) { c.reported = false; c.marker.visible = true; }
  }
  if (role !== 'car') return;
  setSkin(id, color); sound.tick();
};
ui.onMenu = (open, tab) => {
  if (open) { input.release(); ui.syncModeButton(challenge.active, tour.active); }
  state.menu = open; state.paused = open || police.state === 'ticket'; state.garageCam = open && tab === 'garage';
};

/* ---------------- traffic & chaos ---------------- */
const traffic = new (site?.Traffic || Traffic)(scene, world, {
  sanbaoSeen: () => {
    stats().sanbaoSeen++;
    ui.info(officer ? '巡邏通報：靠近紅標車輛，40 公尺內可開單。' : '⚠ 附近出現三寶！靠近後按 R 用行車紀錄器檢舉');
  },
}, player);

const nowStr = () => { const d = new Date(); return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`; };
function chargeFor(v, data) {
  const [a, b] = v.fine;
  if (v.slug === 'pedestrian-yield') return riding ? a : b; // Ordinary first case in the simulation.
  let k = 0;
  if (data.excess != null) {
    if (v.slug === 'speeding') k = data.excess < 10 ? 0 : data.excess < 20 ? 0.4 : 0.8;
    else if (v.slug === 'severe-speeding') k = Math.min(1, (data.excess - 40) / 60);
    else k = Math.min(1, data.excess / 60);
  }
  return Math.round((a + (b - a) * k) / 100) * 100;
}
const flashEl = document.createElement('div');
flashEl.className = 'cam-flash';
document.getElementById('ui').append(flashEl);

let chaos = null;
function onViolation(slug, data = {}) {
  const v = BY_SLUG[slug];
  if (!v) return;
  state.clean = 0;
  challenge.violation();
  const tags = [];
  if (chaos && chaos.witness(player)) { tags.push('民眾檢舉'); stats().reportedBy++; }
  if (/speed/.test(slug) && world.cameras.some(c => Math.hypot(c.x - player.x, c.z - player.z) < 45)) {
    tags.push('測速照相'); stats().camFlash++;
    flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); sound.shutter();
  }
  const sub = [data.excess != null ? `超速 ${Math.round(data.excess)} km/h` : data.low ? '低於最低速限' : '', ...tags].filter(Boolean).join(' · ');
  ui.toast(v, sub);
  sound.alert();
  const dup = state.pending.find(p => p.v.slug === slug);
  if (dup) { for (const t of tags) if (!dup.tags.includes(t)) dup.tags.push(t); return; }
  const ticket = { v, charge: chargeFor(v, data), place: zoneAt(player.x, player.z).name, time: nowStr(), tags, when: conditionOf(cur.night, cur.wet) };
  state.pending.push(ticket);
  online?.offer(ticket);
  captureTicket(ticket,player,data);
  if (police.state === 'idle') state.dispatchAt = world.time + 3.5;
}

const rules = new (site?.Rules || Rules)(world, traffic, onViolation, (ev) => {
  if (ev === 'signalTurn') stats().signalTurns++;
  if (ev === 'yield') { stats().yields++; ui.info('🚶 停讓行人，好駕駛！'); }
  if (ev === 'goodStop') { if (++stats().goodStops <= 3) ui.info('🚦 停在線後，把停等區留給機車，漂亮！'); }
  if (ev === 'laneChange') { stats().laneChanges++; ui.info('🛣️ 先打燈再變換車道，安全！'); }
  if (ev === 'hookTurn') { stats().hookTurns++; ui.info('🛵 兩段式左轉完成！'); sound.blip([659, 784], .1, 'triangle', .08); }
});
chaos = new Chaos(scene, {
  report: (slug) => rules.report(slug, { cool: 5 }),
  info: (t) => ui.info(t),
  sound,
  onAmbulanceYield: () => { stats().ambulanceYield++; },
  corner: site?.corner,
  sight: clearView,
});
traffic.amb = chaos.amb;

/* ---------------- collisions ---------------- */
function collide(o, boxes, circles, onHit) {
  if (world.walls && boxes === world.colliders.boxes) world.walls.push(o, onHit);
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i];
    if (o.x + o.r <= b.x0 || o.x - o.r >= b.x1 || o.z + o.r <= b.z0 || o.z - o.r >= b.z1) continue;
    const cx = Math.max(b.x0, Math.min(o.x, b.x1)), cz = Math.max(b.z0, Math.min(o.z, b.z1));
    const dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < o.r * o.r) {
      const d = Math.sqrt(d2) || 0.001;
      const nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0;
      if (!walking && b.prop && world.knock.hit(b.prop, o, nx, nz)) continue;
      o.x += nx * (o.r - d); o.z += nz * (o.r - d);
      onHit && onHit(nx, nz, b);
    }
  }
  for (let i = circles.length - 1; i >= 0; i--) { // backwards: a knocked prop removes its own circle
    const c = circles[i];
    const dx = o.x - c.x, dz = o.z - c.z, rr = o.r + c.r;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 0.001;
      if (!walking && c.prop && world.knock.hit(c.prop, o, dx / d, dz / d)) continue; // knocked over: drive through
      o.x += dx / d * (rr - d); o.z += dz / d * (rr - d);
      onHit && onHit(dx / d, dz / d, c);
    }
  }
}

/* ---------------- walking mission ---------------- */
const patrol = walking ? new Patrol() : null;
const parked = [], parkingBoxes = [];
if (walking) {
  for (const c of [...patrol.cases, { x: -125, z: 104.8, color: 0xe9edf5 }]) {
    const mesh = makeCar(c.color);
    mesh.position.set(c.x, c.z > 106 ? .2 : 0, c.z);
    mesh.rotation.y = Math.PI / 2;
    if (c.label) {
      c.marker = makeLabel(c.label, '#c12835');
      c.marker.position.y = 3.15;
      mesh.add(c.marker);
    }
    scene.add(mesh);
    parked.push({ x: c.x, z: c.z, r: 2.1 });
    parkingBoxes.push({ x0: c.x - 2.2, x1: c.x + 2.2, z0: c.z - 1, z1: c.z + 1 });
  }
  for (const c of traffic.cars) if (c.lane && parked.some(o => Math.hypot(c.x - o.x, c.z - o.z) < 9)) { c.s += 100; c.plan = null; traffic.place(c); }
}

const targetPoint = new THREE.Vector3();
const CAFE_TIP = '按 F 進店，開啟小額贊助頁';
function inPhoto(c) {
  targetPoint.set(c.x, 1.4, c.z).project(camera);
  return Math.abs(targetPoint.x) < .96 && Math.abs(targetPoint.y) < .95 && targetPoint.z < 1;
}
function walkingTarget() { return patrol.focus(player, WALK_ANGLE, inPhoto); }

// The same target drives the on-screen hint, the phone pose and the R key.
// Prefer a reachable marked player, then leave the original NPC actions intact.
function peerTarget() {
  if (street?.seat || !online?.enforce || (!walking && !officer)) return null;
  const from = [player.x, player.z, player.h], now = performance.now();
  let best = null, nearest = Infinity;
  for (const v of convoy.vehicles.values()) {
    if (!v.mark || v.mark.until <= now || v.wrecked || v.peer.role === 'walk') continue;
    const d = Math.hypot(v.x-player.x, v.z-player.z);
    if (!street?.park && street?.patrol?.key===v.mark.key) continue;
    if (street?.park && (d>WINDOW_RANGE || Math.hypot(v.vx||0,v.vz||0)>.8)) continue;
    if (d >= nearest || !withinReach(walking, from, v.peer.state)) continue;
    if (walking && !inPhoto(v)) continue;
    if (clearView(player.x,player.z,v.x,v.z,1.5) !== 1) continue;
    best = v;
    nearest = d;
  }
  return best;
}

function peerHint(v) {
  const verb = walking ? '檢舉' : '開單';
  return playerName(v.peer.id) + '・' + BY_SLUG[v.mark.slug].short + '　' +
    (coarse ? '點「' + verb + '」' : '按 <kbd>R</kbd> ' + verb);
}

function creditOfficer(description) {
  sound.shutter();
  ui.setShift(++citations);
  stats().citations = (stats().citations || 0) + 1;
  storeSave(save());
  ui.info('模擬開單・' + description + '　' + (citations%3 ? citations%3 + '/3' : '本班完成！繼續巡邏'));
}

function reportParking() {
  const focus = walkingTarget();
  if (!patrol.report(focus)) {
    ui.info(focus ? '靠近紅標車，面向車輛再檢舉。' : online?.enforce ? '面向 16 公尺內的紅標車友即可檢舉。' : '本輪已完成！可從選單切換身分。');
    return;
  }
  focus.c.marker.visible = false;
  stats().walkReports++;
  addRecord(save(), conditionOf(cur.night, cur.wet), 'seen', '違規停車');
  flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
  sound.shutter();
  ui.info('模擬檢舉成功！' + focus.c.lesson);
  if (patrol.count === patrol.cases.length) {
    stats().patrols++;
    checkAchievements();
  }
  storeSave(save());
}

function updateWalker(dt, k) {
  const p = player;
  const px = p.x, pz = p.z;
  // On a phone one thumb has to stay free for steering.
  const forward = k.up || (coarse && k.space && !k.down && !input.keyboard.has('Space'));
  const step = ((forward ? 1 : 0) - (k.down ? 1 : 0)) * (k.space ? 5 : 3) * dt;
  p.h += (k.left - k.right) * 1.9 * dt;
  p.x += Math.sin(p.h) * step;
  p.z += Math.cos(p.h) * step;
  collide(p, world.colliders.boxes, world.colliders.circles);
  collide(p, parkingBoxes, traffic.cars.flatMap(Traffic.bodies));
  if(street.park) collide(p,[],Traffic.bodies(street.park));
  if (site) site.clamp(p);
  const edge = site ? 4990 : worldMod.CITY + 3.5;
  p.x = THREE.MathUtils.clamp(p.x, -edge, edge);
  p.z = THREE.MathUtils.clamp(p.z, -edge, edge);
  const distance = Math.hypot(p.x - px, p.z - pz) * Math.sign(step);
  const walker=street.rig();
  animateWalker(walker, distance, dt, !!peerTarget() || (walking && !!walkingTarget()?.ready), reducedMotion.matches);
  walker.position.set(p.x, roadInfo(p.x, p.z).type === 'sidewalk' ? .2 : 0, p.z);
  walker.rotation.y = p.h;
}

function walkingHint() {
  if (nearCafe()) ui.prompt('☕ 晴空咖啡', CAFE_TIP, null, 'interact'); else ui.hidePrompt();
  const peer = peerTarget(), focus = walkingTarget();
  for (const c of patrol.cases) c.marker.visible = !peer && c === focus?.c;
  ui.setPatrol(patrol);
  if (peer) return ui.hint(peerHint(peer));
  if (!focus) return ui.hint(online?.enforce ? '巡查完成！仍可檢舉紅標車友' : '巡查完成！按 <kbd>Tab</kbd> 換身分');
  if (focus.ready) return ui.hint('按 <kbd>R</kbd> · ' + focus.c.label);
  const dir = Math.abs(focus.angle) < .25 ? '往前走' : focus.angle > 0 ? '向左轉' : '向右轉';
  ui.hint(dir + ' · 紅標車距離 ' + focus.distance + ' m');
}

/* ---------------- impact and recovery ---------------- */
const damage = new VehicleDamage(), blasts = new Blasts(scene);
let pendingImpact = 0, warningSmoke = 0, viewBeforeCrash = 0;
function burst(o) {
  const distance = Math.hypot(o.x - player.x, o.z - player.z);
  blasts.burst(o.x, o.z, coarse || tier < 2, reducedMotion.matches, o.h);
  sound.explosion(distance);
  world.knock.blast(o.x, o.z);
  if (!reducedMotion.matches) {
    world.knock.spray(o.x, 1.2, o.z, 0, 0, 0x383130, 24);
    world.knock.spray(o.x, 1.5, o.z, 0, 0, 0xd56425, 10);
    state.shake = Math.max(state.shake, .59 / (1 + distance * .4));
  }
}
function wear(speed) {
  if (role !== 'car' || !damage.hit(speed)) return;
  ui.setHealth(damage.health);
  if (!damage.wrecked) {
    ui.info('車身受損，耐久剩 ' + damage.health + '%' + (damage.health <= 35 ? '，再重撞可能爆車' : ''));
    return;
  }
  input.release();
  street.dash=false;car.visible=true;
  player.wrecked = true;
  player.vf = player.vl = player.vx = player.vz = player.speed = player.kmh = 0;
  player.braking = false;
  viewBeforeCrash = state.camMode;
  state.camMode = 0;
  sitInside(false);
  scorched(car, true);
  burst(player);
}
function repair(dt) {
  if (damage.advance(dt)) {
    player.wrecked = false;
    scorched(car, false);
    car.position.y = 0;
    car.rotation.set(0, player.h, 0, 'YXZ');
    state.camMode = viewBeforeCrash;
    input.release();
    ui.setHealth(100);
    ui.info('修復完成，確認路況再出發。');
  } else if (damage.wrecked) {
    const t = REPAIR_TIME - damage.remaining;
    const lift = reducedMotion.matches ? 0 : Math.max(0, t * (3.8 - 6.8*t));
    car.position.y = .04 + lift;
    car.rotation.set(.07, player.h, -.09 - lift * .18, 'YXZ');
    ui.setDrive(false, false, true);
  } else if (damage.health <= 35 && (warningSmoke -= dt) < 0) {
    warningSmoke = .095;
    const p = player;
    fx.puff(p.x+Math.sin(p.h)*1.4, 1.05, p.z+Math.cos(p.h)*1.4,
      p.vx*.2, p.vz*.2, {size:1.5, life:1.3, alpha:.78, up:1.6, water:-1});
  }
}

/* ---------------- player physics ---------------- */
function updatePlayer(dt, k) {
  const p = player;
  const frozen = police.state === 'ticket' || state.paused;
  const down = !frozen && k.down, up = !frozen && k.up && !down;
  p.handbrake = !frozen && k.space;
  let steerT = frozen ? 0 : k.left - k.right;
  p.steerIn = steerT;
  if (p.drunk > 0) steerT += Math.sin(world.time * 1.7) * 0.45 + Math.sin(world.time * 3.1) * 0.15;
  p.steer += (steerT - p.steer) * Math.min(1, dt * 7);
  const spd = Math.abs(p.vf);
  const assisted = assist && mountainRoad(p.x, p.z);
  const wet = roadWetness(p);
  const grip = 1 - 0.34 * wet; // wet road: longer braking distance, the tail steps out sooner
  const heavy = assisted || officer ? 1 : riding ? .85 : save().skin === 'garbage' ? 0.7 : save().skin === 'pickup' ? 0.85 : 1;
  if (up) {
    const delta = (p.vf < -0.5 ? 26 : 11 * heavy * Math.max(0.12, 1 - p.vf / (54 * heavy))) * dt;
    p.vf = tour.active ? tour.accelerate(p, delta, zoneAt(p.x, p.z)) : p.vf + delta;
  }
  // 煞車：先停住，按住約 0.4 秒後才開始倒車，「煞車」和「倒車」分得清楚
  if (down && k.up) {
    // Overlapping pedals stop in either direction, without engaging reverse.
    p.vf = Math.sign(p.vf) * Math.max(0, spd - 28 * grip * dt);
    p.revHold = 0;
  } else if (down) brakeOrReverse(p, dt, grip);
  else p.revHold = 0;
  if(!site && street.fuel<=0) p.vf=Math.min(p.vf,8);
  p.vf = Math.max(riding ? -1.3 : -9, p.vf);
  p.vf -= p.vf * 0.16 * dt;
  if (assisted) {
    // Slow down after the exit before merging with the ring or arriving.
    const remaining = p.z > 0 ? PLAZA - p.x : p.x - JUNCTION;
    p.vf = Math.min(p.vf, CRUISE, Math.sqrt(36 + 10 * Math.max(0, remaining)));
  }
  if (!up && !down) p.vf -= Math.sign(p.vf) * Math.min(Math.abs(p.vf), 2.2 * dt);
  if (p.handbrake) p.vf -= Math.sign(p.vf) * Math.min(Math.abs(p.vf), (riding ? 26 : 7) * dt);
  if (frozen) p.vf -= Math.sign(p.vf) * Math.min(Math.abs(p.vf), 30 * dt);
  const maxSteer = 0.62 - 0.44 * Math.min(1, spd / 42);
  let yaw = p.vf * Math.tan(p.steer * maxSteer) / (riding ? 2.3 : 2.7 / Math.sqrt(heavy));
  if (p.handbrake && !riding) yaw *= 1.6;
  p.h += yaw * dt;
  const hook = riding && rules.hook;
  if (hook && hook.waited && !up && !down && Math.abs(p.vf) < 0.6) { // waiting box: turn the scooter to face the way it will leave
    const d = Math.atan2(hook.box.hx, hook.box.hz) - p.h;
    p.h += Math.max(-1.7 * dt, Math.min(1.7 * dt, Math.atan2(Math.sin(d), Math.cos(d))));
  }
  const sliding = !riding && p.handbrake;
  p.vl += -yaw * p.vf * (sliding ? 0.35 : 0.05 + 0.1 * wet) * dt;
  p.vl *= Math.exp(-(sliding ? 1.4 : 8 * grip * grip) * dt);
  const fx = Math.sin(p.h), fz = Math.cos(p.h), rx = -Math.cos(p.h), rz = Math.sin(p.h);
  p.vx = fx * p.vf + rx * p.vl; p.vz = fz * p.vf + rz * p.vl;
  const ox = p.x, oz = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt;
  const nearby = convoy ? [...convoy.vehicles.values()].filter(v =>
    v.peer.role !== 'walk' && !v.walk && v.peer.host==null && !v.wrecked && !v.jumped) : [];
  const cars = [...traffic.cars, ...nearby, ...(police.active ? [police] : []), ...(roadblock?.site ? [roadblock.parked] : [])].filter(c => Math.abs(c.x - p.x) < 12 && Math.abs(c.z - p.z) < 12).flatMap(Traffic.bodies);
  let hit = null;
  pendingImpact = 0;
  function contact(nx, nz, obj) {
    const approach = closingSpeed(p, obj.car, nx, nz);
    if (approach > (hit?.approach ?? 0)) hit = { nx, nz, obj, approach };
  }
  for (const b of Traffic.bodies(p)) {
    const x0 = b.x, z0 = b.z, off = (b.x - p.x) * fx + (b.z - p.z) * fz;
    Object.assign(b, { vx: p.vx, vz: p.vz, owner: p });
    collide(b, [], cars, contact);
    collide(b, world.colliders.boxes, world.colliders.circles, contact);
    const mx = b.x - x0, mz = b.z - z0;
    if (!mx && !mz) continue;
    p.x += mx; p.z += mz;
    if (off) p.h += Math.max(-0.05, Math.min(0.05, (mx * fz - mz * fx) / off * 0.35)); // a corner that is pushed aside turns the car
  }
  if (hit) {
    const other = hit.obj.car;
    const impact = collision(p, other, hit.nx, hit.nz);
    if (impact > 3) {
      state.shake = reducedMotion.matches ? 0 : Math.min(.64, impact / 35);
      sound.crash();
      if (impact > 5 && (other || hit.obj.kind === 'pole' || hit.obj.kind === 'tree')) rules.collision(p.x, p.z);
      if (impact > 6) {
        world.knock.spray(p.x-hit.nx, .5, p.z-hit.nz, p.vx*.2, p.vz*.2, 0xb2afad, 7);
        pendingImpact = Math.max(pendingImpact, impact);
      }
    }
  }
  const lim = 760;
  if (site) { if (site.clamp(p)) { p.vf *= 0.4; if (world.time > (state.edgeAt || 0)) { state.edgeAt = world.time + 6; ui.info('🗺️ 地圖到這裡為止，請迴轉往回開'); } } }
  else { p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z)); }
  const moved = Math.hypot(p.x - ox, p.z - oz);
  street.consume(moved);
  p.speed = dt > 0 ? Math.min(moved / dt, Math.hypot(p.vx, p.vz)) : 0;
  p.kmh = p.speed * 3.6;
  if (p.drunk > 0) { p.drunk -= dt; if (p.drunk <= 0) { p.duiReported = false; ui.info('酒意退了。下次記得：喝酒不開車。'); } }

  car.position.set(p.x, 0, p.z);
  car.rotation.y = p.h;
  car.rotation.z = -p.steer * Math.min(1, spd / 30) * (riding ? .32 : .05);
  // 煞車燈、倒車燈、車頭下沉，加上 HUD 與倒車提示音，讓煞車和倒車一眼就看得出來
  const braking = !frozen && ((down && p.vf > 0.3) || (up && p.vf < -0.3) || (p.handbrake && spd > 0.5));
  const reversing = p.vf < -0.3;
  p.braking = braking && down;
  PLAYER_TAIL.color.copy(braking ? TAIL_ON : TAIL.color);
  PLAYER_HEAD.color.copy(p.lights ? HEAD.color : HEAD_OFF);
  for (const m of car.userData.revLamps || []) m.visible = reversing;
  const dive = braking ? 0.05 * Math.min(1, spd / 6) : up && p.vf > 0 && p.vf < 18 ? -0.018 : 0;
  p.pitch = (p.pitch || 0) + (dive - (p.pitch || 0)) * Math.min(1, dt * 7);
  car.rotation.x = p.pitch;
  ui.setDrive?.(braking, reversing, spd < 0.5);
  p.revBeep = reversing ? (p.revBeep ?? 0) - dt : 0;
  if (!riding && reversing && p.revBeep <= 0) { sound.beep(); p.revBeep = 0.8; }
  for (const w of car.userData.wheels) w.rotation.x += p.vf * dt / (car.userData.wheelRadius ?? .44);
  car.userData.wheels[0].rotation.y = p.steer * .4;
  if (!riding) car.userData.wheels[1].rotation.y = p.steer * .4;
  if (pendingImpact) wear(pendingImpact);
}

// Let water carried by the tyres dissipate over the first few metres.
function roadWetness(p) {
  if (!cur.wet || !mountainRoad(p.x, p.z)?.inside) return cur.wet;
  return cur.wet * Math.max(0, 1 - Math.min(p.x - PORTAL, EXIT - p.x) / 12);
}

/** rubber, tyre smoke and spray for this frame */
let spray = 0;
function tyreMarks(dt) {
  const p = player, v = Math.abs(p.vf), wet = roadWetness(p), dry = 1 - wet, car4 = role === 'car';
  const slip = Math.abs(p.vl) > 2.1 || (p.handbrake && v > 5) || (p.braking && v > 13);
  const s = Math.sin(p.h), c = Math.cos(p.h), back = car4 ? 1.32 : 0.6, off = car4 ? 0.93 : 0;
  spray += dt * (wet > 0.4 ? v * 1.5 : slip ? 26 : 0);
  for (const [k, side] of car4 ? [[0, 1], [1, -1]] : [[0, 0]]) {
    const x = p.x - s * back + c * side * off, z = p.z - c * back - s * side * off;
    fx.skid(k, x, z, slip && v > 2, (0.55 + Math.min(0.45, Math.abs(p.vl) * 0.08)) * (0.35 + 0.65 * dry), car4 ? 0.12 : 0.05);
    if (spray > 1 && v > 2) {
      if (wet > 0.4) fx.puff(x, 0.2, z, p.vx * 0.35 + c * side * 1.2, p.vz * 0.35 - s * side * 1.2, { size: 0.5 + v * 0.02, life: 0.45, alpha: 0.22 + Math.min(0.2, v * 0.008), water: 1, up: 1.7 });
      else fx.puff(x, 0.25, z, p.vx * 0.2, p.vz * 0.2, { size: 0.9, life: 0.9, alpha: 0.34 });
    }
  }
  if (spray > 1) spray = Math.random() * 0.4;
}

/* ---------------- breath-test checkpoint (nights) ---------------- */
const checkpoint = new Checkpoint(), roadblock = walking ? null : new Roadblock(scene);
function updateCheckpoint(dt, res) {
  if (site) return null;
  const p = player, ready = cur.night > 0.75 && police.state === 'idle' && !state.pending.length && !tour.active && !challenge.active && !chaos.amb.active && !mountainRoad(p.x, p.z);
  const keep = [world.drinkSpot, world.temple, world.cafe].filter(Boolean);
  const e = checkpoint.advance(dt, p, res.info, ready, keep);
  if (e === 'open') { roadblock.open(checkpoint.site); traffic.extras = roadblock.people; }
  if (e === 'closed') { roadblock.close(); traffic.extras = null; }
  if (roadblock.update(dt, world.time, p)) sound.knock('cone', p.speed);
  if (e === 'sober') { stats().breathTests++; ui.info('🚔 酒測值 0.00，謝謝配合！開車不喝酒。'); sound.blip([784, 1047], .12, 'triangle', .1); }
  if (e === 'drunk') {
    const first = !p.duiReported; p.duiReported = true;
    if (first) rules.report(riding ? 'scooter-dui' : 'drunk-driving', { cool: 0 });
    ui.info('🚔 酒測值超標！當場禁止駕駛，警察幫你叫了計程車。');
    setTimeout(() => issueTickets(false, true).then(() => { p.drunk = 0; p.duiReported = false; ui.info('休息到酒退了才回來開車。下次請先叫車。'); }), 900);
  }
  if (e === 'refused') { rules.report('breath-test-refusal', { cool: 0 }); ui.info('🚔 不停車受檢，等於拒絕酒測！'); }
  const s = checkpoint.site;
  if (!s || police.state !== 'idle') return null;
  if (s.state === 'test') return { title: '🚔 酒測中', sub: '請保持停車，對著儀器吹氣', k: s.t / TEST };
  if (s.state === 'open' && s.seen) {
    const { rel, lat } = checkpoint.at(p);
    return { title: '🚔 酒測攔檢站', sub: rel > -8 ? (lat > 2.4 ? '請靠到黃框所在的車道' : '停進黃框內受檢') : `減速，前方 ${Math.max(1, Math.round(-rel))} 公尺停車受檢`, k: null };
  }
  return null;
}

/** what the driver should know right now, most urgent first */
function streetHint(res) {
  const p = player, hook = rules.hook;
  if (hook?.waited) {
    const lamp = worldMod.lightFor(hook.ix, hook.box.axis, world.time);
    return lamp === 'g' ? '綠燈了，直行通過路口' : `待轉中 · 等前方綠燈${lamp === 'r' ? `（${Math.ceil(worldMod.lightLeft(hook.ix, hook.box.axis, world.time))} 秒）` : ''}`;
  }
  if (hook) return '停進白框待轉區，不用切到對向';
  if (res.dark && !p.lights) return '光線不足，按 <kbd>L</kbd> 開頭燈';
  if (cur.night > 0.35 && !p.lights) return '天快黑了，按 <kbd>L</kbd> 開頭燈';
  if (res.gap < keepGap(p.kmh) && p.kmh > 50) return `與前車 ${Math.round(res.gap)} m · 請保持 ${keepGap(p.kmh)} m`;
  if (riding && p.sigL && res.signal && hookBox(res.signal.ix, approachOf(p.h))) return '機車兩段式左轉：先直行到路口右前方的待轉區';
  return '';
}

/* ---------------- police AI ---------------- */
/** where to steer: straight at the player if nothing is in the way, otherwise along the streets */
function chasePoint(P, tx, tz) {
  if (site) return site.chase(P, tx, tz, world.time);
  const near = Math.hypot(tx - P.x, tz - P.z) < 26, open = clearView(P.x, P.z, tx, tz, 1.5) === 1;
  if (near && open) return { x: tx, z: tz, max: Infinity };
  const way = steerPoint(streetRoute(P.x, P.z, tx, tz, P.h), P.v);
  return open && way.straight ? { x: tx, z: tz, max: Infinity } : way;
}
const PULL_T = 12; // 被攔停後有 12 秒可以靠邊停車
function spawnPolice() {
  const p = player, fx = Math.sin(p.h), fz = Math.cos(p.h);
  let pos = null;
  for (const d of [70, 55, 85, 45, 100]) for (const side of [0, 8, -8, 16, -16]) {
    if (pos) break;
    const x = p.x - fx * d + fz * side, z = p.z - fz * d - fx * side;
    const t = roadInfo(x, z).type;
    if (t === 'road' || t === 'intersection' || t === 'ring') pos = [x, z];
  }
  if (!pos) pos = [p.x - fx * 40, p.z - fz * 40];
  Object.assign(police, { active: true, state: 'chase', x: pos[0], z: pos[1], h: Math.atan2(p.x - pos[0], p.z - pos[1]), v: 20, timer: 0, still: 0, far: 0, stuck: 0, lastX: pos[0], lastZ: pos[1] });
  police.mesh.visible = true;
  ui.info('🚨 警方已出動！');
}

function updatePolice(dt) {
  // Never tell the player to pull over in a tunnel. Resolve any pending
  // notices after the crossing, before starting another trip.
  if (mountainRoad(player.x, player.z)) {
    if (police.active) {
      police.active = police.mesh.visible = false;
      police.state = 'idle';
      ui.hidePrompt();
      sound.siren(false);
    }
    if (state.pending.length) state.dispatchAt = world.time + 1;
    return false;
  }
  // Deliver a player citation without adding a second AI ticket or asking
  // the driver to stop in the tunnel. Leave unrelated offences in the queue.
  if (!damage.wrecked && !checkpoint.busy && !state.mailQueued &&
      state.pending.some(t => t.enforced && performance.now() >= t.deliverAt)) {
    const list = state.pending.filter(t => t.enforced);
    state.pending = state.pending.filter(t => !t.enforced);
    if (!state.pending.length) {
      state.dispatchAt = 0;
      police.active = police.mesh.visible = false;
      police.state = 'idle';
      sound.siren(false);
      ui.hidePrompt();
    }
    issueTickets(true, false, list);
    return true;
  }
  if (street.inStop && !checkpoint.busy && !state.mailQueued) {
    police.active=police.mesh.visible=false;police.state='idle';
    state.dispatchAt=world.time+1;
    ui.prompt('警察玩家要求攔查', player.kmh<2?'已停妥，等候員警開單':'請在安全處靠邊停車', Math.max(0,(street.call.until-performance.now())/20000));
    return true;
  }
  if (police.state === 'idle') {
    if (state.pending.length && state.dispatchAt && world.time > state.dispatchAt) { state.dispatchAt = 0; spawnPolice(); }
    sound.siren(false);
    return false;
  }
  const p = player, P = police;
  const dist = Math.hypot(p.x - P.x, p.z - P.z);
  let target = { x: p.x, z: p.z }, want = 0, prompting = false;
  if (P.state === 'chase') {
    target = chasePoint(P, p.x - Math.sin(p.h) * 7, p.z - Math.cos(p.h) * 7);
    // 警車比玩家慢一點：遠處最多 30 m/s（108 km/h），靠近時只比玩家快一些
    want = Math.min(target.max, dist > 40 ? 30 : Math.min(30, Math.max(5, p.speed * 0.9 + dist * 0.25)));
    if (dist < 13) { P.state = 'pull'; P.timer = PULL_T; state.pullStart = world.time; sound.alert(); }
    P.far = dist > 320 ? P.far + dt : 0;
    if (P.far > 12) { mailedTickets(); return false; }
  } else if (P.state === 'pull') {
    prompting = true;
    target = { x: p.x - Math.sin(p.h) * 9, z: p.z - Math.cos(p.h) * 9 };
    want = Math.max(0, Math.min(p.speed + (dist - 9) * 0.8, 50));
    P.timer -= dt;
    P.still = p.kmh < 3 ? P.still + dt : 0;
    ui.prompt('🚨 警察：前方車輛請靠邊停車！', `放開油門並停車（${Math.max(0, P.timer).toFixed(1)} 秒）`, Math.max(0, P.timer) / PULL_T);
    if (P.still > 0.8) {
      if (world.time - state.pullStart < 3.2) stats().quickStop++;
      P.state = 'ticket'; ui.hidePrompt(); issueTickets(false);
    } else if (P.timer <= 0) {
      rules.report('evading-police', { cool: 2 });
      P.state = 'chase'; ui.hidePrompt();
    }
    if (dist > 60) { P.state = 'chase'; ui.hidePrompt(); }
  } else if (P.state === 'ticket') {
    target = { x: p.x - Math.sin(p.h) * 9, z: p.z - Math.cos(p.h) * 9 };
    want = Math.max(0, Math.hypot(target.x - P.x, target.z - P.z) - 0.5) * 1.5;
  } else if (P.state === 'leave') {
    target = { x: P.x + Math.sin(P.h) * 50, z: P.z + Math.cos(P.h) * 50 };
    want = 25;
    P.timer -= dt;
    if (P.timer < 0 || dist > 140) { P.state = 'idle'; P.active = false; P.mesh.visible = false; if (state.pending.length) state.dispatchAt = world.time + 4; }
  }
  const tx = target.x - P.x, tz = target.z - P.z;
  const desired = Math.atan2(tx, tz);
  let dh = Math.atan2(Math.sin(desired - P.h), Math.cos(desired - P.h));
  if (Math.hypot(tx, tz) < 2) dh = Math.atan2(Math.sin(p.h - P.h), Math.cos(p.h - P.h));
  P.h += Math.max(-1.8 * dt, Math.min(1.8 * dt, dh * 2.6 * dt));
  if (Math.abs(dh) > 1.2) want = Math.min(want, 6);
  P.v += Math.sign(want - P.v) * Math.min(Math.abs(want - P.v), (want > P.v ? 11 : 26) * dt);
  P.x += Math.sin(P.h) * P.v * dt; P.z += Math.cos(P.h) * P.v * dt;
  collide(P, world.colliders.boxes, world.colliders.circles);
  P.stuck += dt;
  if (P.stuck > 2) {
    const moved = Math.hypot(P.x - P.lastX, P.z - P.lastZ);
    if (moved < 4 && dist > 25 && P.state === 'chase') spawnPolice();
    P.stuck = 0; P.lastX = P.x; P.lastZ = P.z;
  }
  P.mesh.position.set(P.x, 0, P.z);
  P.mesh.rotation.y = P.h;
  for (const w of P.mesh.userData.wheels) w.rotation.x += P.v * dt / 0.44;
  const b = P.mesh.userData.beacon, f = (world.time * 6 | 0) % 2;
  b.red.visible = !!f; b.blue.visible = !f;
  sound.siren(P.state === 'chase' || P.state === 'pull', dist); // 停車開單時只閃燈不鳴笛
  return prompting;
}

async function issueTickets(mailed, here = false, list = state.pending.splice(0)) {
  // Local issuance drains the whole queue. Player-only deliveries leave other marks up.
  if (list.some(t => t.key && !t.enforced)) online?.seal();
  if (!list.length) { if (!here) { police.state = 'leave'; police.timer = 6; } return; }
  if (photos?.open) photos.close();
  if (here) state.dispatchAt = 0;
  stats().maxBatch = Math.max(stats().maxBatch, list.length);
  state.paused = true;
  input.release();
  if (!mailed) { player.vf = 0; player.vl = 0; }
  for (const t of list) { sound.reveal(t.v.rarity); window.journey?.ticket(t.charge); }
  await ui.showTickets(list, mailed);
  sound.tick();
  state.paused = state.menu;
  if (!mailed && !here) { police.state = 'leave'; police.timer = 6; police.h = player.h; }
  checkAchievements();
}
function mailedTickets() {
  ui.hidePrompt();
  police.state = 'idle'; police.active = false; police.mesh.visible = false;
  sound.siren(false);
  stats().mailed++;
  ui.info('你甩掉了警車……但車牌已被拍下。');
  state.mailQueued = true;
  setTimeout(() => { state.mailQueued = false; issueTickets(true); }, 1200);
}

/* ---------------- achievements ---------------- */
function checkAchievements() {
  const s = save();
  for (const a of ACHIEVEMENTS) {
    if (s.ach[a.id] || !a.check(s)) continue;
    s.ach[a.id] = Date.now();
    if (a.id === 'clean-run' || a.id === 'star-tour') continue; // Saved and announced in finishRun.
    ui.achievement(a);
    sound.fanfare();
    if (a.reward) {
      const sk = SKINS.find(k => k.id === a.reward);
      const hint = role === 'car' ? '按 Tab 到車庫換車' : '開車時可至車庫換車';
      setTimeout(() => ui.info(`🎁 解鎖新造型「${sk.name}」！${hint}`), 1200);
    }
    storeSave(s);
  }
  for (const m of settleDaily(s)) {
    ui.info(`📅 今日任務達成：${m.name}（集章 ${s.stats.stamps}）`);
    sound.blip([659, 784, 988], .12, 'triangle', .12); storeSave(s);
  }
}

/* ---------------- time of day ---------------- */
const TOD = [
  { name: '白天', top: 0x134e9a, mid: 0x65aeed, hor: 0xfff2dd, fog: 0xc6d8e6, hs: 0xe1f0ff, hg: 0xb6bbd7, sc: 0xffebc9, lit: 0xfff9f1, dim: 0x9ab3d8, glow: 0xffeccc, hi: 1.52, si: 2.86, night: 0, wet: 0, cover: 0.195, sun: [58, 76, -44] },
  { name: '黃昏', top: 0x39418c, mid: 0xd56c91, hor: 0xffc062, fog: 0xe6a392, hs: 0xffd1ba, hg: 0x8483ae, sc: 0xffad58, lit: 0xffd0a0, dim: 0x745889, glow: 0xff9245, hi: 1.35, si: 2.95, night: 0.45, wet: 0, cover: 0.49, sun: [-88, 29, -46] },
  { name: '夜晚', top: 0x040d24, mid: 0x122953, hor: 0x846079, fog: 0x343c5c, hs: 0x91ace1, hg: 0x697390, sc: 0xb2cbff, lit: 0x586181, dim: 0x16203b, glow: 0x92c8ff, hi: 0.99, si: 0.67, night: 1, wet: 0, cover: 0.23, sun: [6, 26, 94] },
  { name: '雨天', top: 0x425576, mid: 0x7c94ac, hor: 0xc2d4dd, fog: 0x879caf, hs: 0xdfe9f2, hg: 0x8b99a8, sc: 0xdfe8f0, lit: 0xc2cfd6, dim: 0x526583, glow: 0xc8d2da, hi: 1.68, si: 0.62, night: 0.22, wet: 1, cover: 1, sun: [-60, 88, -52] },
];
const TOD_COLORS = ['top', 'mid', 'hor', 'fog', 'hs', 'hg', 'sc', 'lit', 'dim', 'glow'], TOD_VALUES = ['hi', 'si', 'night', 'wet', 'cover'];
const cur = { hi: 1.55, si: 2.4, night: 0, wet: 0, cover: 0.4, sun: new THREE.Vector3(-60, 88, -52) };
for (const key of TOD_COLORS) cur[key] = new THREE.Color();
const tmpC = new THREE.Color(), tmpV = new THREE.Vector3();
let settled = -1;
function applyTod(dt, snap = false) {
  const T = TOD[state.tod];
  if (!snap && settled === state.tod) return;
  const k = snap ? 1 : 1 - Math.exp(-dt * 1.6);
  for (const key of TOD_COLORS) cur[key].lerp(tmpC.setHex(T[key]), k);
  for (const key of TOD_VALUES) cur[key] += (T[key] - cur[key]) * k;
  cur.sun.lerp(tmpV.set(...T.sun), k);
  settled = Math.abs(cur.hi - T.hi) + Math.abs(cur.night - T.night) + Math.abs(cur.wet - T.wet) + cur.sun.distanceTo(tmpV) * 0.01 < 0.004 ? state.tod : -1;
  const u = world.sky.material.uniforms;
  for (const key of ['top', 'mid', 'hor', 'lit', 'dim', 'glow']) u[key].value.copy(cur[key]);
  u.cover.value = cur.cover; u.sun.value.copy(cur.sun).normalize();
  ENV.night.value = cur.night; ENV.wet.value = cur.wet; ENV.sheen.value.copy(cur.mid).lerp(cur.hor, 0.4);
  scene.fog.color.copy(cur.fog);
  scene.fog.near = 14 - cur.wet * 9;
  scene.fog.far = (site ? 1120 : 590) * (1 - cur.wet * 0.45 - cur.night * 0.22);
  hemi.color.copy(cur.hs); hemi.groundColor.copy(cur.hg); hemi.intensity = cur.hi;
  sunL.color.copy(cur.sc); sunL.intensity = cur.si;
  fx.lampK.value = Math.max(cur.wet * 0.65, (cur.night - 0.16) / 0.84);
  world.setNight(cur.night);
  document.body.classList.toggle('night', cur.night > 0.6);
  ui.setNight?.(cur.night > 0.5);
  ui.condition = conditionOf(T.night, T.wet);
}
/** keep the shadow box on the player, moved in whole shadow texels so that edges do not crawl */
const sunX = new THREE.Vector3(), sunY = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function placeSun(x, z) {
  const d = tmpV.copy(cur.sun).normalize(), texel = 140 / sunL.shadow.mapSize.x;
  sunX.crossVectors(UP, d).normalize(); sunY.crossVectors(d, sunX);
  const a = Math.round((x * sunX.x + z * sunX.z) / texel) * texel, b = Math.round((x * sunY.x + z * sunY.z) / texel) * texel, c = x * d.x + z * d.z;
  sunL.target.position.set(0, 0, 0).addScaledVector(sunX, a).addScaledVector(sunY, b).addScaledVector(d, c);
  sunL.position.copy(sunL.target.position).addScaledVector(d, 150);
}
applyTod(0, true);

/* ---------------- camera ---------------- */
let showroom, orbit = 0;
/** how far (0–1) the straight line from a to b runs before it enters a building */
function clearView(ax, az, bx, bz, y) {
  if (world.walls) {
    const hit = world.walls.ray(ax, az, bx, bz, y);
    // A clear ray must remain 1. Shortening it every frame pulls the camera
    // into the player and breaks the line of sight check for a police chase.
    return hit === 1 ? 1 : Math.max(.25, hit - .06);
  }
  let best = 1;
  const dx = bx - ax, dz = bz - az;
  for (const b of world.colliders.boxes) {
    if (b.kind === 'wall' || (b.top ?? 99) < y) continue;
    const m = 0.5, x0 = b.x0 - m, x1 = b.x1 + m, z0 = b.z0 - m, z1 = b.z1 + m;
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) continue;
    if (ax > x0 && ax < x1 && az > z0 && az < z1) continue; // hugging the wall: nothing to gain
    const tx0 = (x0 - ax) / (dx || 1e-6), tx1 = (x1 - ax) / (dx || 1e-6), tz0 = (z0 - az) / (dz || 1e-6), tz1 = (z1 - az) / (dz || 1e-6);
    const near = Math.max(Math.min(tx0, tx1), Math.min(tz0, tz1)), far = Math.min(Math.max(tx0, tx1), Math.max(tz0, tz1));
    if (near < far && near > 0 && near < best) best = near;
  }
  return Math.max(0.25, best);
}
/* the seats you can watch from; C goes round in this order */
const VIEWS = walking ? [0] : [0, SEAT, 1, 2], VIEW_NAMES = ['後方遠', '後方近', '俯視', riding ? '騎士視角' : '駕駛座'];
function setView(mode, say = true) {
  if(street?.busy||street?.park)return;
  if(street?.dash){street.dash=false;car.visible=true;}
  state.camMode = VIEWS.includes(mode) ? mode : 0;
  if (!site) { save().view = state.camMode === SEAT ? 'seat' : 'chase'; storeSave(save()); } // 信義區 always starts in the seat
  if (say) ui.info(`🎥 ${VIEW_NAMES[state.camMode]}${state.camMode === SEAT ? (coarse ? '，在畫面上滑動可以左右看' : '，按住滑鼠拖曳可以左右看') : ''}`);
}
/** hide the outside of the car (not its lamps) while the camera sits in it */
function sitInside(on) {
  if (state.inside === on) return;
  const was = state.inside;
  state.inside = on;
  cockpit.enabled = on;
  car.traverse(o => { if (o.isMesh || o.isSprite) { if (on) o.layers.disable(0); else o.layers.enable(0); } });
  document.body.classList.toggle('cockpit', on);
  sound.inside = on;
  if (on) cockpit.reset();
  else if (was) {
    input.releaseLook?.();
    const ahead = riding ? 4 : 6, back = riding ? 4 : 7.5;
    camPos.set(player.x - Math.sin(player.h) * back, 3, player.z - Math.cos(player.h) * back);
    camLook.set(player.x + Math.sin(player.h) * ahead, 1.4, player.z + Math.cos(player.h) * ahead);
  }
}
let nearLamp = null, lampT = 0;
function seatCamera(dt) {
  if ((lampT -= dt) < 0) { // the street lamp whose light falls into the car
    lampT = 0.08; nearLamp = null;
    if (cur.night > 0.3) { let best = 11; for (const [x, z, , prop] of world.lamps) { if (prop.down) continue; const d = Math.hypot(x - player.x, z - player.z); if (d < best) { best = d; nearLamp = [x, z, (1 - d / 11) * cur.night]; } } }
  }
  const pd = police.active ? Math.hypot(police.x - player.x, police.z - player.z) : 99;
  cockpit.update(dt, { p: player, car, camera, hemi, sun: sunL, sunDir: tmpV.copy(cur.sun).normalize(), night: cur.night, wet: mountainRoad(player.x, player.z) && player.x > PORTAL && player.x < EXIT ? 0 : cur.wet,
    blink: (blinkT % 0.8) < 0.4, limit: zoneAt(player.x, player.z).limit, shake: state.shake, lamp: nearLamp, police: Math.max(0, 1 - pd / 26) * (0.35 + cur.night * 0.65), calm: reducedMotion.matches });
  state.shake = Math.max(0, state.shake - dt * 2.5);
}
if (cockpit) { // look around by dragging on the picture
  let id = null, x = 0, y = 0;
  canvas.addEventListener('pointerdown', (e) => { if (!state.inside || state.paused || id != null || e.button !== 0) return; id = e.pointerId; x = e.clientX; y = e.clientY; cockpit.look.held = true; canvas.setPointerCapture?.(id); });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const k = 2.6 / Math.max(500, innerWidth), L = cockpit.look;
    L.dragYaw = THREE.MathUtils.clamp(L.dragYaw + (e.clientX - x) * k, -1.35, 1.35); L.dragPitch = THREE.MathUtils.clamp(L.dragPitch + (e.clientY - y) * k * 0.7, -0.5, 0.35);
    x = e.clientX; y = e.clientY;
  });
  input.releaseLook = () => { id = null; cockpit.look.held = false; };
  const drop = (e) => { if (e.pointerId === id) input.releaseLook(); };
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, drop);
}
const camPos = new THREE.Vector3(player.x - 9.5, 3.8, player.z);
const camLook = new THREE.Vector3(player.x + 6, 1.4, player.z);
function updateCamera(dt) {
  const p = player, fx = Math.sin(p.h), fz = Math.cos(p.h);
  if (cockpit) sitInside(state.camMode === SEAT && !state.garageCam && !street.foot && !street.seat);
  if(!state.garageCam && street.driveView(camera))return;
  if (state.garageCam) {
    if (!showroom) {
      showroom = makeShowroom();
      scene.add(showroom);
    }
    camera.layers.set(SHOWROOM);
    const vehicle=street.park || p;
    showroom.position.set(vehicle.x, 0, vehicle.z);
    showroom.rotation.y = vehicle.h;
    orbit = reducedMotion.matches ? 0 : orbit + dt * .42;
    const a = vehicle.h - .73 - orbit;
    const r = (p.size / 2) * 7.1 * Math.max(1, .80 / camera.aspect);
    camera.position.set(vehicle.x + Math.sin(a) * r, 1 + r * .32, vehicle.z + Math.cos(a) * r);
    camera.lookAt(vehicle.x, 1.1, vehicle.z);
    return;
  }
  if (state.inside) return seatCamera(dt);
  const modes = street.foot ? [[4.02, 2.72, 3.6]]
    : riding ? [[6, 3.25, 4.5], [3.5, 2.55, 5], [.01, 36, 0]]
    : [[9.5, 3.8, 6], [6.5, 2.6, 6], [0.01, 42, 0]];
  // Ease the chase camera under the arch before entering either tube.
  const covered = !site && p.x > PORTAL - 22 && p.x < EXIT + 22 && Math.abs(p.z) < 17;
  const cam = covered && state.camMode === 2 ? 0 : modes[state.camMode] ? state.camMode : 0;
  let [back, up, ahead] = modes[cam];
  const narrow = camera.aspect < 0.8 && state.camMode !== 2; // 直向手機：鏡頭拉高拉遠
  if (narrow) {
    back *= coarse && cam === 1 ? 1.55 : 1.3;
    // Keep the portal name below the compact HUD on portrait screens.
    up = mountainRoad(p.x, p.z) ? Math.min(up, 4) : up * 1.25;
  }
  if (damage.wrecked) {
    back += narrow ? 3 : 1.65;
    up += 1.1;
    ahead = 2;
  }
  if (covered) {
    up = Math.min(up, 3.85);
    back = Math.min(back, 9);
  }
  // The close chase camera needs extra room around the rear bumper on a narrow tablet.
  if (!narrow && !riding && !walking && cam === 1 && camera.aspect < 1.25) back += (1.25 - camera.aspect) * 3;
  const want = new THREE.Vector3(p.x - fx * back, up, p.z - fz * back);
  if (covered) {
    const center = Math.sign(p.z) * BORE;
    want.z = THREE.MathUtils.clamp(want.z, center - 4.8, center + 4.8);
  }
  const k = 1 - Math.exp(-dt * (state.camMode === 2 ? 8 : 5));
  camPos.lerp(want, k);
  if (!covered && state.camMode !== 2) { // never look through a building: pull the camera in front of the wall
    const free = clearView(p.x, p.z, camPos.x, camPos.z, camPos.y);
    if (free < 1) { camPos.x = p.x + (camPos.x - p.x) * free; camPos.z = p.z + (camPos.z - p.z) * free; camPos.y = Math.max(camPos.y, up + (1 - free) * 1.6); }
  }
  const offset = street.foot ? (narrow ? .84 : .55) : 0;
  camLook.lerp(new THREE.Vector3(p.x + fx * ahead + fz * offset, 1.4, p.z + fz * ahead - fx * offset), 1 - Math.exp(-dt * 10));
  camera.position.copy(camPos);
  if (reducedMotion.matches) state.shake = 0;
  if (state.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * state.shake;
    camera.position.y += (Math.random() - 0.5) * state.shake;
    state.shake = Math.max(0, state.shake - dt * 2.5);
  }
  camera.lookAt(camLook);
  const fov = 58 + (narrow ? 8 : 0) + Math.min(16, p.kmh * 0.09);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
}

// 讓車子落在沒被 HUD／車庫面板蓋住的區域中央
const viewOff = { x: 0, y: 0 };
function frameCamera(dt) {
  const W = innerWidth, H = innerHeight;
  const g = state.garageCam ? ui.garageViewOffset?.() : null; // {x,y} px or null
  const tx = g?.x || 0;
  // Keep the rear bumper clear of the touch strip, even on short phones.
  let lift = W / H < .8 ? .12 : 0;
  if (coarse && !state.inside) {
    if (W / H < .8) lift = Math.max(.12, 91 / H);
    else if (H <= 520) lift = .055;
  }
  const ty = g ? g.y || 0 : state.camMode === 2 ? 0 : H * lift;
  const k = 1 - Math.exp(-dt * 6);
  viewOff.x += (tx - viewOff.x) * k; viewOff.y += (ty - viewOff.y) * k;
  if (!tx && !ty && Math.abs(viewOff.x) < 0.5 && Math.abs(viewOff.y) < 0.5) {
    viewOff.x = viewOff.y = 0;
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    return;
  }
  camera.setViewOffset(W, H, viewOff.x, viewOff.y, W, H);
}

/* ---------------- taps (discrete keys) ---------------- */
function handleTaps() {
  while (input.taps.length) {
    const code = input.taps.shift();
    if ((damage.wrecked && code !== 'KeyV') || state.finish || (state.paused && !state.menu)) continue;
    if (street?.room) { if(code==='Escape')street.exit();else if(code==='KeyF')street.sheet.counter();continue; }
    if (!state.paused && !convoy?.open) {
      if (code==='KeyZ'){street.sheet.home();return;}
      if (code==='KeyX'){street.seat?street.leave():street.toggleFoot();continue;}
      if (code==='KeyY' && online){street.sheet.chat();return;}
      if (street.seat)continue;
      if (code==='KeyJ' && officer && online){street.pull();continue;}
      if (code==='KeyF' && street.stop){street.visit(street.stop);continue;}
    }
    if (code === 'Tab') { ui.toggleMenu(null); continue; }
    if (code === 'Escape' && ui.isMenuOpen()) { ui.toggleMenu(null, false); continue; }
    if (state.paused) continue;
    if (code === 'KeyV') { openCamera(); return; }
    if (code === 'KeyR' && convoy?.open) continue;
    if (code === 'KeyR' && (officer || walking) && online?.enforce) {
      if (performance.now() < online.nextAction) { ui.info('請稍候再處理下一件。'); continue; }
      const target = peerTarget();
      if (target) {
        if (!convoy.act(target,street.rig())) ui.info('連線忙碌，請稍後重試。');
        continue;
      }
    }
    if (street.park && !['KeyN','KeyM','KeyF'].includes(code)) {
      if (code==='KeyR' && officer) ui.info('請靠近已停妥的紅標車友，距離需在 5 公尺內。');
      continue;
    }
    if (walking && code !== 'KeyM' && code !== 'KeyN') {
      if (code === 'KeyR') reportParking();
      if (code === 'KeyF') interact();
      continue;
    }
    if (riding && code === 'KeyB') {
      player.helmet = !player.helmet;
      car.userData.setHelmet(player.helmet);
      sound.tick();
      ui.info(player.helmet ? '已戴好安全帽' : '已取下安全帽，上路前記得戴好。');
      continue;
    }
    if (code === 'KeyB') {
      player.belt = !player.belt; sound.tick();
      ui.info(player.belt ? '已繫上安全帶 ✔' : '解開了安全帶');
      if (player.belt && state.sessionDrive < 3) stats().beltFirst = true;
    }
    if (code === 'KeyP') { player.phone = !player.phone; sound.tick(); }
    if (code === 'KeyQ') { player.sigL = !player.sigL; player.sigR = false; sound.tick(); }
    if (code === 'KeyE') { player.sigR = !player.sigR; player.sigL = false; sound.tick(); }
    if (code === 'KeyC') { setView(VIEWS[(VIEWS.indexOf(state.camMode) + 1) % VIEWS.length]); sound.tick(); }
    if (code === 'KeyM') { ui.onMute(); ui.info(sound.muted ? '音效已關閉' : '音效已開啟'); }
    if (code === 'KeyL') { player.lights = !player.lights; sound.tick(); ui.info(player.lights ? '頭燈已開啟' : '頭燈已關閉'); }
    if (code === 'KeyN') changeTod();
    if (code === 'KeyH') {
      if (online?.status === 'live') online.send('horn');
      if (!officer && !riding && save().skin === 'garbage') state.hornElise = 6; else sound.horn();
    }
    if (code === 'KeyR') {
      const r = traffic.report(player);
      if (officer) {
        if (r === 'none') ui.info('請靠近紅標車輛，40 公尺內才能開單。');
        else if (r === 'dup') ui.info('這輛車已經開過單了。');
        else creditOfficer(SANBAO[r.sanbao.type].name);
        continue;
      }
      if (r === 'none') ui.info('📹 附近沒有可以檢舉的三寶');
      else if (r === 'dup') ui.info('📹 這位三寶你已經檢舉過了');
      else { stats().reports++; addRecord(save(), conditionOf(cur.night, cur.wet), 'seen', SANBAO[r.sanbao.type].name); storeSave(save()); sound.shutter(); ui.info(`📹 模擬檢舉成功（累計 ${stats().reports} 件）`); }
    }
    if (code === 'KeyG' && site) { site.nav.next(player); guide(0); sound.tick(); ui.info(`🧭 目的地：${site.nav.goal.name}`); }
    if (code === 'KeyF') interact();
  }
}
/** next time of day or weather, with what usually goes wrong in it */
ui.getScene = () => ({ times: TOD.map(t => t.name), active: state.tod, muted: sound.muted });
ui.onTime = index => changeTod(index);
ui.onMute = () => sound.setMuted(!sound.muted);
function changeTod(index = (state.tod + 1) % TOD.length) {
  if (!TOD[index] || index === state.tod) return;
  const before = conditionOf(TOD[state.tod].night, TOD[state.tod].wet);
  state.tod = index;
  const T = TOD[state.tod], now = conditionOf(T.night, T.wet), c = CONDITIONS.find(q => q.id === now);
  ui.info(`🕒 切換為${T.name}${T.wet && !walking ? '，路面濕滑，煞車距離變長' : ''}`);
  if (now !== before) ui.info(`${c.icon} ${c.name}要小心：${c.watch.join('、')}`);
}
/** F, or the touch button: whatever the player is standing at */
function interact() {
  if (state.paused || state.finish) return;
  if (nearCafe()) visitCafe();
  else if (!walking && nearDrink()) {
    player.drunk = 45; player.duiReported = false;
    ui.info('🍺 你喝了一杯啤酒……（這是酒駕情境示範）');
    sound.blip([392, 330], 0.2, 'triangle', 0.1);
  }
}
ui.onInteract = interact;
/** 晴空咖啡: the author's 小額贊助 page in a new tab, with the game paused behind a small dialog */
async function visitCafe() {
  state.paused = state.finish = true;
  player.vf = player.vl = player.vx = player.vz = player.speed = player.kmh = 0;
  input.release();
  sound.engine(0, false);
  sound.blip([784, 988, 1175], .12, 'triangle', .1);
  await ui.cafe();
  state.paused = state.finish = false;
}
function nearCafe() {
  if (!world.cafe) return false;
  const c = walking ? world.cafe.door : world.cafe;
  return police.state === 'idle' && Math.hypot(player.x - c.x, player.z - c.z) < (walking ? 4 : 4.5) && player.kmh < (walking ? 20 : 5);
}
const nearDrink = () => world.drinkSpot && Math.hypot(player.x - world.drinkSpot.x, player.z - world.drinkSpot.z) < 4.5 && player.kmh < 5;

/* ---------------- progress tracking ---------------- */
function track(dt, res) {
  const s = stats(), d = player.speed * dt;
  s.drive += d; state.sessionDrive += d;
  if (!document.hidden && !damage.wrecked && player.speed > .1) {
    window.finesStats?.play(dt);
    if (!officer) window.journey?.drive(site?'taipei':'city', dt, d, player.kmh<=res.zone.limit);
  }
  s.maxKmh = Math.max(s.maxKmh, player.kmh);
  if (cur.night > 0.7) { s.nightDrive += d; if (player.lights) s.nightLit += d; }
  if (cur.wet > 0.6 && player.lights) s.rainLit += d;
  if (res.zone.id === 'market') s.market = true;
  if (res.zone.id === 'oldst') s.oldst = true;
  if (world.temple && Math.hypot(world.temple.x - player.x, world.temple.z - player.z) < 40) s.temple = true;
  if (res.info.type === 'ring' && !res.info.mountain) {
    const side = Math.abs(player.z) >= Math.abs(player.x) ? (player.z < 0 ? 'N' : 'S') : (player.x < 0 ? 'W' : 'E');
    if (!s.ringSides.includes(side)) s.ringSides.push(side);
  }
  const g = traffic.garbage;
  const gd = Math.hypot(g.x - player.x, g.z - player.z);
  if (gd < 25) s.garbage += dt;
  sound.elise(true, state.hornElise > 0 ? 6 : gd);
  if (state.hornElise > 0) state.hornElise -= dt;
}

/* ---------------- open-world HUD ---------------- */
// 通緝星等：每筆待開罰單依稀有度加星（★3→1、★4→2、★5→3），最多 5 顆
function wantedLevel() {
  let n = 0;
  for (const p of state.pending) n += Math.max(1, (p.v.rarity || 3) - 2);
  if (!n && police.active && (police.state === 'chase' || police.state === 'pull')) n = 1;
  return Math.min(5, n);
}
let streetT = 0;
function updateStreet(dt) {
  streetT -= dt;
  if (streetT > 0) return;
  streetT = 0.25;
  const rn = worldMod.roadNameAt ? worldMod.roadNameAt(player.x, player.z, player.h) : null;
  if (!rn) return; // 離開道路時保留上一條街名，避免閃爍
  const key = rn.zh + '|' + (rn.en || '');
  if (key !== state.street) { state.street = key; ui.setStreet?.(rn); cockpit?.setStreet(rn.zh); }
}

// Only show a countdown for the signal straight ahead on the current street.
function nextSignal(info) {
  if (info.type !== 'road' || info.spur) return '';
  const vertical = info.axis === 'v';
  const along = vertical ? Math.cos(player.h) : Math.sin(player.h);
  if (Math.abs(along) < .8) return '';
  const pos = (vertical ? player.z : player.x) / G;
  const next = (along > 0 ? Math.ceil(pos) : Math.floor(pos)) * G;
  const ix = vertical ? worldMod.getIx(info.c, next) : worldMod.getIx(next, info.c);
  if (ix?.type !== 'signal') return '';
  const lamp = worldMod.lightFor(ix, info.axis, world.time);
  const seconds = Math.ceil(worldMod.lightLeft(ix, info.axis, world.time));
  return ({ r: '紅燈', g: '綠燈', y: '黃燈' })[lamp] + ' ' + seconds + ' 秒';
}

async function finishRun(reward) {
  state.paused = state.finish = true;
  if (reward === 'mikan') stats().starTrips++;
  else stats().cleanRun = true;
  checkAchievements();
  storeSave(save());
  sound.engine(0, false);
  sound.fanfare();
  player.vf = player.vl = 0;
  input.release();
  const choice = await ui.showFinish(reward);
  if (choice === reward) setSkin(reward, save().color);
  ui.setChallenge(challenge);
  state.paused = state.finish = false;
}

/* ---------------- 信義區 navigation ---------------- */
function guide(dt, res) {
  const n = site.nav.update(dt, player);
  if (!n) return;
  ui.setNav(n, site.lightText(res?.signal, world.time));
  if (n.arrived && player.kmh < 45) {
    stats().taipei = (stats().taipei || 0) + 1;
    sound.blip([659, 784, 988, 1319], .13, 'triangle', .12);
    site.nav.after(player);
    ui.info(`🏁 抵達${n.goal.name}！下一站：${site.nav.goal.name}`);
    storeSave(save());
  }
}

/* ---------------- Route 5 ---------------- */
let mountainHUD = false, lastCrossing;
function driveTunnel(info) {
  if (site) return '';
  const p = player;
  const lead = traffic.lead;
  const gap = lead.mesh.visible && (lead.x - p.x) * lead.dir > 0 && Math.abs(p.z - lead.z) < 2.45
    ? Math.max(0, Math.floor((lead.x - p.x) * lead.dir - lead.half - p.half)) : Infinity;
  const progress = tunnel.advance(p, info, wantedLevel(), gap);
  const show = progress && !tour.active && !challenge.active;
  if (show) ui.setTunnel(progress, gap, assist);
  else if (mountainHUD && !tour.active && !challenge.active) ui.setChallenge(challenge);
  mountainHUD = !!show;
  if (progress?.result) {
    lastCrossing = progress.result;
    if (!lastCrossing.mistake) {
      stats().tunnelTrips++;
      window.journey?.stamp("tunnel");
      window.finesStats?.finish();
      ui.info('平安通過雪山隧道！');
      sound.blip([523, 659, 784], .15, 'triangle', .1);
      checkAchievements();
      storeSave(save());
    } else ui.info('已出隧道 · ' + lastCrossing.mistake);
  }
  if (progress?.entering) lastCrossing = null;
  if (info.mountain && p.x >= PLAZA && p.z > 0 && !state.paused) reachToucheng();
  if (!progress) return '';
  if (progress.leaving) return progress.dir > 0 ? '前方抵達頭城' : '前方接環線 · 減速慢行';
  if (!p.lights) return '進隧道前按 <kbd>L</kbd> 開頭燈';
  if (progress.entering) return !p.belt ? '雪隧試駕 · 小型車距至少 50 m' : '頭燈已開啟 · 入隧道後禁止變換車道';
  if (progress.warning) return progress.warning;
  if (gap < Infinity && lead.brake) return '前車減速 · 留意車距';
  return progress.meters > 180 ? '紅色消防栓箱相隔 50 m' : '小型車距 50 m 以上 · 禁止變換車道';
}

async function reachToucheng() {
  state.paused = state.finish = true;
  player.vf = player.vl = player.vx = player.vz = player.speed = player.kmh = 0;
  input.release();
  sound.engine(0, false);
  if (state.pending.length) {
    stats().mailed++;
    await issueTickets(true);
    state.paused = true;
  }
  const choice = await ui.arrival(lastCrossing, riding);
  checkAchievements();
  if (choice === 'city') {
    location.assign('?role=scooter');
    return;
  }
  Object.assign(player, choice === 'again' ? SPOT : RETURN, { steer: 0, sigL: false, sigR: false });
  const { x, z, h } = player;
  car.position.set(x, 0, z);
  car.rotation.y = h;
  camPos.set(x - Math.sin(h)*10.5, 4.6, z);
  camLook.set(x + Math.sin(h)*4, 1.4, z);
  tunnel.reset();
  lastCrossing = null;
  traffic.resetLead();
  rules.prev = null;
  streetT = 0;
  updateStreet(0);
  state.finish = state.paused = false;
}

const convoy = online ? (await import('./convoy.js')).connectWorld(scene, ui, player, sound, input, burst) : null;

if (online) {
  online.enforced = ({key,slug,by}) => {
    const t = state.pending.find(t => t.key === key && t.v.slug === slug);
    if (!t || t.enforced) return;
    t.deliverAt = performance.now() + 1000;
    const label = by === 'walk' ? '行人玩家檢舉' : '警察玩家開單';
    t.enforced = label;
    ui.info(label + '・' + t.v.short + '　NT$ ' + t.charge.toLocaleString('zh-TW'));
  };
  online.result = ({ok,id,slug,amount}) => {
    if (!ok) { ui.info('目標已處理、逾時或離開範圍。'); return; }
    const v = BY_SLUG[slug];
    const text = playerName(id) + '・' + v.short + '　NT$ ' + amount.toLocaleString('zh-TW');
    if (officer) creditOfficer(text);
    else if (walking) {
      stats().walkReports++;
      addRecord(save(), conditionOf(cur.night,cur.wet), 'seen', v.name);
      storeSave(save());
      flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go');
      sound.shutter();
      ui.info('檢舉成立・' + text);
    }
  };
}

// Reuse the live scene and postprocessing. During a photo there is no local
// simulation, and the socket can still receive updates from the public map.
function openCamera() {
  if (street.seat || street.room || state.finish || police.state === 'ticket' || convoy?.open || photos?.open) return;
  if (state.menu) ui.toggleMenu(null, false);
  if(street.dash){street.dash=false;car.visible=true;}
  input.release();
  photos ??= makePhotoMode({
    paint: renderPhoto, lightDevice: () => tier < 2, click: () => sound.shutter(),
    leave() {
      state.paused = false;
      camera.fov = previousFov;
      resize();
      last = performance.now();
    },
  });
  previousFov = camera.fov;
  const roadLabel = worldMod.roadNameAt?.(player.x, player.z, player.h)?.zh;
  photos.start({
    city: site ? '台北信義區' : '晴空市', taipei: !!site,
    street: mountainRoad(player.x, player.z) ? zoneAt(player.x, player.z).name : roadLabel || zoneAt(player.x, player.z).name,
    light: TOD[state.tod].name,
  });
  state.paused = true;
  sound.engine(0, false); sound.siren(false); sound.cabin(0, 0);
}
let previousFov;
ui.onPhoto = openCamera;
function renderPhoto(w, h, pose) {
  if (cockpit) sitInside(false);
  camera.layers.set(0);
  if (camera.view?.enabled) camera.clearViewOffset();
  if (renderer.getPixelRatio() !== 1 || canvas.width !== w || canvas.height !== h) {
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    composer.setPixelRatio(1); composer.setSize(w, h);
  }
  camera.aspect = w / h;
  const shot = photoPose(player, pose, camera.aspect, !site, clearView);
  camera.position.set(shot.x, shot.y, shot.z);
  camera.lookAt(player.x, shot.target, player.z);
  camera.fov = shot.fov;
  camera.updateProjectionMatrix();
  placeSun(player.x, player.z);
  world.sky.position.set(player.x, 0, player.z);
  drawStreet(0, (blinkT % .8) < .4);
  reflectStreet(renderer, camera, tier);
  composer.render(0);
  return canvas;
}

street=streetSession({
  player,online,convoy,world,scene,car:()=>car,save,ui,officer,walking,riding,site,input,damage,sound,state,traffic,zoneAt,
  calm:reducedMotion,commit:()=>storeSave(save()),peer:peerTarget,lights:patrolLights,photo:openCamera,
  repairGauge:()=>ui.setHealth(100),tunnel:()=>!!mountainRoad(player.x,player.z),
  exterior:()=>{if(cockpit)sitInside(false);car.visible=true;},
  repaint:color=>{setSkin('sakura',color);},
  blocked:()=>checkpoint.busy || police.active && police.state!=='leave' || !!mountainRoad(player.x,player.z) || roadInfo(player.x,player.z).type==='ring',
  resolve:q=>collide(q,world.colliders.boxes,world.colliders.circles),
  parkShadow:q=>fx.blob(q.x,q.z,q.h,q.width+.2,q.half+.2,.67,.09)
});

/* ---------------- loop ---------------- */
let last = performance.now(), blinkT = 0, blinkOn = false, mmT = 0, frames = 0;
let rendered=false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  if (street.sheet.open) { last=now; return; }
  const choice = save().quality || 'auto';
  if (choice !== 'auto') applyTier(tierOf(choice)); else if (!state.paused && !document.hidden) applyTier(governor.frame(now - last));
  last = now;
  handleTaps();
  if (photos?.open) { photos.render(); return; }
  const keys = input.read(dt);
  if (street.room) {
    street.room.frame(renderer,dt,keys);street.sheet.roomTick();return;
  }
  ENV.time.value += dt; frames++;
  const driving = !state.paused && !convoy?.open;
  if (online?.status === 'live') world.time = Math.max(0, (now - online.started) / 1000);
  else if (driving) world.time += dt;
  if (!driving) sound.cabin(0, 0);
  world.update(world.time, dt);
  world.knock.update(driving ? dt : 0, player);
  if (driving) blasts.update(dt);
  applyTod(dt);
  headlight.intensity = street.foot || street.seat || damage.wrecked || !player.lights ? 0 : mountainRoad(player.x, player.z) ? 38 : Math.max(cur.night * 46, cur.wet * 14);
  if (!state.garageCam && camera.layers.isEnabled(SHOWROOM)) {
    camera.layers.set(0);
    orbit = 0;
  }
  if(street.seat && driving) {
    street.follow();traffic.update(dt,world.time,street.park?[street.park]:[],player);
  } else if (street.foot && driving) {
    updateWalker(dt, keys);
    if (player.speed>.1) window.finesStats?.play(dt);
    traffic.update(dt, world.time, street.park?[street.park]:[player, ...parked], player);
    sound.engine(0,false);
  } else if (driving) {
    repair(dt);
    if (!damage.wrecked) updatePlayer(dt, keys);
    traffic.condition = conditionOf(cur.night, cur.wet);
    traffic.update(dt, world.time, [player, police.active ? police : { x: 1e5, z: 1e5 }], player);
    // stopping where the police (or an officer at the checkpoint) tell you to is never a parking offence
    const suppress = street.inStop || damage.wrecked || police.active || state.dispatchAt > 0 || checkpoint.busy;
    rules.env.night = cur.night; rules.env.wet = cur.wet; rules.env.checkpoint = !!checkpoint.site && checkpoint.site.state !== 'done';
    const res = rules.update(dt, player, suppress);
    if (player.cancelSignals) { player.sigL = player.sigR = false; player.cancelSignals = false; }
    const policePrompt = updatePolice(dt);
    const ambPrompt = chaos.update(dt, world.time, player, res.info);
    const testPrompt = updateCheckpoint(dt, res);
    tyreMarks(dt);
    // 區域名稱：新區域要停留 1.5 秒才顯示，避免在邊界來回跳通知
    if (res.zone.id !== state.zoneId) {
      if (state.zoneCand !== res.zone.id) { state.zoneCand = res.zone.id; state.zoneCandT = 0; }
      state.zoneCandT += dt;
      if (state.zoneCandT > 1.5 || state.zoneId == null) {
        // On portrait screens the zone and mission notes use the same slot.
        if (state.zoneId != null || (!profiling && !officer)) ui.zoneBanner(res.zone);
        state.zoneId = res.zone.id;
        state.zoneCand = null;
      }
    } else state.zoneCand = null;
    updateStreet(dt);
    if (site) guide(dt, res);
    ui.setWanted?.(wantedLevel(), police.active && (police.state === 'chase' || police.state === 'pull'));
    ui.setSpeed(player.kmh, res.zone);
    state.clean += (player.speed * dt / 1000) || 0;
    if (state.clean > (save().best || 0)) save().best = state.clean;
    ui.setClean(state.clean, profiling ? window.journey?.seconds : null);
    track(dt, res);
    if (damage.wrecked) {
      ui.prompt('車輛損毀', '修復中 · ' + Math.ceil(damage.remaining) + ' 秒', 1 - damage.remaining / REPAIR_TIME, 'repair');
    } else if (!policePrompt) {
      if (testPrompt) ui.prompt(testPrompt.title, testPrompt.sub, testPrompt.k);
      else if (ambPrompt) ui.prompt(ambPrompt.title, ambPrompt.sub, null, 'amb');
      else if (nearCafe()) ui.prompt('☕ 晴空咖啡', CAFE_TIP, null, 'interact');
      else if (police.state === 'idle' && nearDrink()) ui.prompt('夜市啤酒攤', '按 F 模擬飲酒，酒後勿駕車', null, 'interact');
      else ui.hidePrompt();
    }
    const { target, distance, inRange } = patrolTarget(traffic.cars, player);
    const routeHint = driveTunnel(res.info);
    let duty = '';
    if (officer) {
      const action = coarse ? '點「開單」' : '按 R 開單';
      const message = !target ? '尋找紅標車輛' : inRange ? action : '雷達紅點 ' + Math.ceil(distance) + ' m';
      const peer = peerTarget();
      duty = peer ? peerHint(peer) : '巡邏 ' + citations % 3 + '/3 ・ ' + message;
    }
    ui.hint(damage.wrecked ? '' : routeHint || duty || streetHint(res) || (inRange ? '⚠ 三寶就在附近！按 <kbd>R</kbd> 用行車紀錄器檢舉' : ''));
    sound.engine(player.speed, !damage.wrecked && keys.up && !keys.down);
    sound.cabin(state.inside ? player.speed : 0, state.inside ? cur.wet : 0);
    if (state.inside && blinkOn !== ((blinkT % 0.8) < 0.4)) { blinkOn = !blinkOn; if (player.sigL || player.sigR) sound.relay(blinkOn); }
    state.radioT = (state.radioT ?? 25) - dt;
    if (!res.info.mountain && state.radioT < 0) { state.radioT = 50 + Math.random() * 30; ui.radio(radioLine(save(), { clean: state.clean, night: TOD[state.tod].night > 0.5, wet: cur.wet > 0.5, drunk: player.drunk > 0 })); }
    state.achT -= dt;
    if (state.achT < 0) { state.achT = 0.5; checkAchievements(); }
    if (challenge.active && !state.paused) {
      const finished = challenge.advance(dt, player, res, wantedLevel());
      ui.setChallenge(challenge, nextSignal(res.info));
      if (finished) finishRun('sky');
    } else if (tour.active && !state.paused) {
      const collected = tour.advance(player, res, wantedLevel());
      if (!tour.active) finishRun('mikan');
      else {
        ui.setTour(tour, nextSignal(res.info));
        if (collected) {
          sound.blip([659, 784, 988], .12, 'triangle', .12);
          ui.info(tour.index === 1 ? '第一顆到手！下一站是中正商圈。' : '剩一顆！轉進復興路前記得打方向燈。');
        }
      }
    }
  }
  if (state.camOverride) { if (cockpit) sitInside(false); state.camOverride(camera, dt); } // debug / key-art camera (window.__fines)
  else updateCamera(dt);
  frameCamera(dt);
  const p = player;
  placeSun(p.x, p.z);
  world.sky.position.set(p.x, 0, p.z);
  starMarker.update(tour, reducedMotion.matches ? 0 : world.time);
  document.body.classList.toggle('fast', p.kmh > 110);
  blinkT += dt;
  const blink = (blinkT % 0.8) < 0.4;
  if (officer && !damage.wrecked) patrolLights(car, world.time, reducedMotion.matches);
  if (!damage.wrecked) setIndicators(car, player.sigL, player.sigR, blink);
  convoy?.update(now, dt, street.rig(), blink, state.paused && !state.garageCam && frames % 4 ? null : fx);
  if (car.userData.underglow) car.userData.underglow.material.color.setHSL((performance.now() / 5000) % 1, 1, 0.75);
  street.tick(now,dt);
  if(street.seat)ui.hint('副駕駛 · '+playerName(street.host));
  else if(street.park) {
    const v=peerTarget();
    ui.hint(v?peerHint(v):officer?'步行巡邏 · 靠近停妥的紅標車友':'步行中 · 回到車旁即可上車');
  }
  else if (walking) walkingHint();
  else ui.setStatus({ belt: riding ? player.helmet : player.belt, phone: player.phone, sigL: player.sigL, sigR: player.sigR, blink, drunk: player.drunk, lights: player.lights, dark: cur.night > 0.35 || cur.wet > 0.5 });
  ui.setDrunk(Math.max(0, player.drunk));
  mmT -= dt;
  if (mmT <= 0) {
    mmT = lightMode ? .16 : .1;
    ui.drawMinimap(player, police.active ? police : null, traffic.cars, walking ? null : world.drinkSpot, { crew: convoy?.vehicles, tour, cases: patrol?.cases, amb: chaos.amb.active ? chaos.amb.mesh.position : null, temple: world.temple, cafe: world.cafe, reporters: chaos.reporters, route: site?.nav.route, districts: worldMod.DISTRICTS });
    cockpit?.mapChanged();
  }
  if (state.paused && !state.garageCam && frames % 4) return; // a dialog covers the street: redraw it now and then
  drawStreet(dt, blink);
  if (state.inside && !state.garageCam) cockpit.rearView(renderer, scene, car, lightMode ? (tier ? 5 : 7) : [4, 3, 2, 2][tier]);
  reflectStreet(renderer, camera, state.garageCam ? 0 : tier);
  composer.render();
  if (!rendered) { rendered=true; window.finesStats?.ready(); }
  captureFrame(canvas);
}
const viewDir = new THREE.Vector3();
/** queue this frame's instances: traffic, people, contact shadows and light pools */
function drawStreet(dt, blink) {
  const p = player, night = cur.night;
  const pulse = output.uniforms.pulse.value;
  pulse[2] = -1;
  const blast = blasts.live.at(-1);
  if (blast && blast.age.value < .5 && !reducedMotion.matches && !photos?.open && !state.garageCam) {
    camera.updateMatrixWorld();
    pulseCenter.copy(blast.group.position); pulseCenter.y = 1.2; pulseCenter.project(camera);
    if (Math.abs(pulseCenter.z) < 1) {
      pulse[0] = .5 + pulseCenter.x*.5; pulse[1] = .5 + pulseCenter.y*.5;
      pulse[2] = blast.age.value; pulse[3] = camera.aspect;
    }
  }
  const on = mountainRoad(p.x, p.z)?.inside ? 0.62 : Math.max(night, cur.wet * 0.8);
  camera.getWorldDirection(viewDir);
  const L = Math.hypot(viewDir.x, viewDir.z);
  const view = L > 0.05 ? { x: camera.position.x, z: camera.position.z, fx: viewDir.x / L, fz: viewDir.z / L } : { x: p.x, z: p.z, fx: 0, fz: 0 };
  if (lightMode && !photos?.open && L>.2) {
    view.light=true;view.spread=Math.max(.58,camera.aspect*.91);view.far=tier?158:118;
  }
  if (!state.garageCam && !street.seat) {
    fx.blob(p.x, p.z, p.h, p.width + 0.25, p.half + 0.25, street.foot ? 0.38 : riding ? 0.53 : 0.76, car.position.y + 0.095);
    if (!street.foot && !p.wrecked && on > 0.2 && p.lights) fx.beam(p.x, p.z, p.h, p.half, riding ? 0.7 : 1.15, on * 0.8);
    if (police.active) { fx.blob(police.x, police.z, police.h, 1.25, 2.4, 0.44); if (on > 0.2) fx.beam(police.x, police.z, police.h, 2.16, 1, on); }
  }
  if (state.inside) view.back = 95; // the mirrors look behind
  updateLOD(view.x, view.z, TIERS[tier].reach);
  traffic.draw(view, { night, rain: cur.wet, blink, t: world.time, fx });
  fx.update(dt, camera, innerHeight, TIERS[tier].rain);
}
requestAnimationFrame(frame);
window.__fines = { player, police, state, world, traffic, rules, chaos, ui, camera, renderer, composer, cockpit, setView, site, get car() { return car; } };

setInterval(() => storeSave(save()), 5000);
addEventListener('pagehide', () => storeSave(save()));

// A missing or unrecognized mode leaves both missions off (free drive).
if (officer) {
  ui.setShift(0);
  traffic.sbTimer = 2;
  ui.info(online?.enforce ? '警察巡邏・靠近紅標車友，40 公尺內可開單。每班 3 件。'
    : '警察巡邏開始！每班開 3 張模擬罰單，警車也要守法。');
} else if (role === 'car' && !site) selectMode(params.get('mode'));
if (params.get('mode')==='profile') {
  const secs=Math.floor(window.journey?.data.sample.seconds||0);
  ui.info('駕駛人格 · 再行駛 '+(180-secs)+' 秒，先繫好安全帶。');
}
document.addEventListener('fines:style',event=>{
  profiling=false;
  ui.info(event.detail+'！在選單的「更多」查看環島護照。');
});
if (site) site.nav.set(0, player);
if (cockpit && (params.get('view') === 'seat' || ((site || save().view === 'seat') && !params.has('view')))) setView(SEAT, false);

// 開發用：?debug 可從主控台觸發事件
if (params.has('debug')) window.__game = { tunnel, patrol, rules, ui, state, challenge, tour, onViolation, issueTickets, police, radioLine, player, camera, scene, renderer, world, traffic, composer, fx, cur, ENV, governor, applyTod, checkpoint, roadblock, chaos, sound, drawStreet, get tier() { return tier; } };
