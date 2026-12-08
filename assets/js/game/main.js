// 罰單物語 — main game loop
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildWorld, roadInfo, zoneAt } from './world.js';
import { makeCar, setIndicators } from './vehicles.js';
import { Traffic } from './traffic.js';
import { Rules } from './rules.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { BY_SLUG } from '../violations-data.js';

/* ---------------- renderer ---------------- */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 2200);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0xa6c48a, 1.55);
scene.add(hemi);
const sunL = new THREE.DirectionalLight(0xfff1dc, 2.4);
sunL.castShadow = true;
sunL.shadow.mapSize.set(2048, 2048);
Object.assign(sunL.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 300 });
sunL.shadow.bias = -0.0008;
sunL.shadow.normalBias = 0.04;
scene.add(sunL, sunL.target);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 1.35);
composer.addPass(bloom);
composer.addPass(new OutputPass());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

/* ---------------- world ---------------- */
const world = buildWorld(scene);
world.time = 0;
const traffic = new Traffic(scene, world);

/* ---------------- input ---------------- */
const input = {
  keys: { up: false, down: false, left: false, right: false, space: false },
  taps: [],
  tap(code) { this.taps.push(code); },
};
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'space' };
addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) { input.keys[KEYMAP[e.code]] = true; if (state.running) e.preventDefault(); }
  else if (!e.repeat) input.tap(e.code);
  if (e.code === 'Tab') e.preventDefault();
});
addEventListener('keyup', (e) => { if (KEYMAP[e.code]) input.keys[KEYMAP[e.code]] = false; });
addEventListener('blur', () => { for (const k in input.keys) input.keys[k] = false; });

const ui = new UI(document.getElementById('ui'), input);
const sound = new Sound();

/* ---------------- player ---------------- */
const player = {
  x: -100, z: 73, h: Math.PI / 2, vf: 0, vl: 0, steer: 0, steerIn: 0,
  kmh: 0, speed: 0, vx: 0, vz: 0, r: 2.0,
  belt: false, phone: false, sigL: false, sigR: false, drunk: 0, duiReported: false, handbrake: false,
};
const car = makeCar(0xff8fb1, { player: true });
scene.add(car);

/* ---------------- police ---------------- */
const police = { mesh: makeCar(0xffffff, { police: true }), active: false, state: 'idle', x: 0, z: 0, h: 0, v: 0, r: 2.0, timer: 0, still: 0, far: 0, stuck: 0, lastX: 0, lastZ: 0 };
police.mesh.visible = false;
scene.add(police.mesh);

const state = { running: false, paused: false, camMode: 0, clean: 0, shake: 0, zoneId: null, pending: [], dispatchAt: 0 };

/* ---------------- violations ---------------- */
const nowStr = () => { const d = new Date(); return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`; };
function chargeFor(v, data) {
  const [a, b] = v.fine;
  let k = 0;
  if (data.excess != null) {
    if (v.slug === 'speeding') k = data.excess < 10 ? 0 : data.excess < 20 ? 0.4 : 0.8;
    else if (v.slug === 'severe-speeding') k = Math.min(1, (data.excess - 40) / 60);
    else k = Math.min(1, data.excess / 60);
  }
  return Math.round((a + (b - a) * k) / 100) * 100;
}

const rules = new Rules(world, traffic, (slug, data) => {
  const v = BY_SLUG[slug];
  if (!v) return;
  state.clean = 0;
  const sub = data.excess != null ? `超速 ${Math.round(data.excess)} km/h` : data.low ? '低於最低速限' : '';
  ui.toast(v, sub);
  sound.alert();
  if (state.pending.some(p => p.v.slug === slug)) return;
  state.pending.push({ v, charge: chargeFor(v, data), place: zoneAt(player.x, player.z).name, time: nowStr() });
  if (police.state === 'idle') state.dispatchAt = world.time + 1.2;
});

/* ---------------- collisions ---------------- */
function collide(o, boxes, circles, onHit) {
  for (const b of boxes) {
    const cx = Math.max(b.x0, Math.min(o.x, b.x1)), cz = Math.max(b.z0, Math.min(o.z, b.z1));
    const dx = o.x - cx, dz = o.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < o.r * o.r) {
      const d = Math.sqrt(d2) || 0.001;
      const nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0;
      o.x += nx * (o.r - d); o.z += nz * (o.r - d);
      onHit && onHit(nx, nz, b);
    }
  }
  for (const c of circles) {
    const dx = o.x - c.x, dz = o.z - c.z, rr = o.r + c.r;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 0.001;
      o.x += dx / d * (rr - d); o.z += dz / d * (rr - d);
      onHit && onHit(dx / d, dz / d, c);
    }
  }
}

/* ---------------- player physics ---------------- */
function updatePlayer(dt) {
  const k = input.keys;
  const p = player;
  const frozen = police.state === 'ticket' || state.paused;
  const up = !frozen && k.up, down = !frozen && k.down;
  p.handbrake = !frozen && k.space;
  let steerT = frozen ? 0 : (k.left ? 1 : 0) - (k.right ? 1 : 0);
  p.steerIn = steerT;
  if (p.drunk > 0) steerT += Math.sin(world.time * 1.7) * 0.45 + Math.sin(world.time * 3.1) * 0.15;
  p.steer += (steerT - p.steer) * Math.min(1, dt * 7);
  const spd = Math.abs(p.vf);
  if (up) p.vf += (p.vf < -0.5 ? 26 : 15 * Math.max(0.12, 1 - p.vf / 54)) * dt;
  if (down) p.vf -= (p.vf > 0.5 ? 28 : 8) * dt;
  p.vf = Math.max(-9, p.vf);
  p.vf -= p.vf * 0.16 * dt;
  if (!up && !down) p.vf -= Math.sign(p.vf) * Math.min(Math.abs(p.vf), 2.2 * dt);
  if (p.handbrake) p.vf -= Math.sign(p.vf) * Math.min(Math.abs(p.vf), 7 * dt);
  if (frozen) p.vf -= Math.sign(p.vf) * Math.min(Math.abs(p.vf), 30 * dt);
  const maxSteer = 0.62 - 0.44 * Math.min(1, spd / 42);
  let yaw = p.vf * Math.tan(p.steer * maxSteer) / 2.7;
  if (p.handbrake) yaw *= 1.6;
  p.h += yaw * dt;
  p.vl += -yaw * p.vf * (p.handbrake ? 0.35 : 0.05) * dt;
  p.vl *= Math.exp(-(p.handbrake ? 1.4 : 8) * dt);
  const fx = Math.sin(p.h), fz = Math.cos(p.h), rx = -Math.cos(p.h), rz = Math.sin(p.h);
  p.vx = fx * p.vf + rx * p.vl; p.vz = fz * p.vf + rz * p.vl;
  const ox = p.x, oz = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt;
  // collisions
  const cars = traffic.cars.concat(police.active ? [police] : []);
  let hit = null;
  collide(p, world.colliders.boxes, world.colliders.circles, (nx, nz, obj) => { hit = hit || { nx, nz, obj }; });
  collide(p, [], cars, (nx, nz, obj) => { hit = { nx, nz, obj, car: true }; });
  if (hit) {
    const impact = Math.abs(p.vx * hit.nx + p.vz * hit.nz);
    if (impact > 3) {
      p.vf *= 0.35; p.vl *= 0.3;
      state.shake = Math.min(1, impact / 20);
      sound.crash();
      if (impact > 5 && (hit.car || hit.obj.kind === 'pole' || hit.obj.kind === 'tree')) rules.collision(p.x, p.z);
    } else p.vf *= 0.92;
  }
  // limit world
  const lim = 760; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
  const moved = Math.hypot(p.x - ox, p.z - oz);
  p.speed = Math.min(moved / dt, Math.hypot(p.vx, p.vz));
  p.kmh = p.speed * 3.6;
  if (p.drunk > 0) { p.drunk -= dt; if (p.drunk <= 0) { p.duiReported = false; ui.info('酒意退了。下次記得：喝酒不開車。'); } }

  car.position.set(p.x, 0, p.z);
  car.rotation.y = p.h;
  car.rotation.z = -p.steer * Math.min(1, spd / 30) * 0.05;
  for (const w of car.userData.wheels) w.rotation.x += p.vf * dt / 0.44;
  car.userData.wheels[0].rotation.y = car.userData.wheels[1].rotation.y = p.steer * 0.4;
}

/* ---------------- police AI ---------------- */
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
  if (police.state === 'idle') {
    if (state.pending.length && state.dispatchAt && world.time > state.dispatchAt) { state.dispatchAt = 0; spawnPolice(); }
    sound.siren(false);
    return;
  }
  const p = player, P = police;
  const dx = p.x - P.x, dz = p.z - P.z, dist = Math.hypot(dx, dz);
  let target = { x: p.x, z: p.z }, want = 0;
  if (P.state === 'chase') {
    target = { x: p.x - Math.sin(p.h) * 7, z: p.z - Math.cos(p.h) * 7 };
    want = dist > 40 ? 52 : Math.max(6, p.speed + dist * 0.5);
    if (dist < 15) { P.state = 'pull'; P.timer = 8; sound.alert(); }
    P.far = dist > 320 ? P.far + dt : 0;
    if (P.far > 12) { mailedTickets(); return; }
  } else if (P.state === 'pull') {
    target = { x: p.x - Math.sin(p.h) * 9, z: p.z - Math.cos(p.h) * 9 };
    want = Math.max(0, Math.min(p.speed + (dist - 9) * 0.8, 50));
    P.timer -= dt;
    P.still = p.kmh < 3 ? P.still + dt : 0;
    ui.prompt('🚨 警察：前方車輛請靠邊停車！', `放開油門並停車（${Math.max(0, P.timer).toFixed(1)} 秒）`, Math.max(0, P.timer) / 8);
    if (P.still > 0.8) { P.state = 'ticket'; ui.hidePrompt(); issueTickets(false); }
    else if (P.timer <= 0) {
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
    if (P.timer < 0 || dist > 140) { P.state = 'idle'; P.active = false; P.mesh.visible = false; if (state.pending.length) state.dispatchAt = world.time + 1.5; }
  }
  // steering
  const tx = target.x - P.x, tz = target.z - P.z;
  const desired = Math.atan2(tx, tz);
  let dh = Math.atan2(Math.sin(desired - P.h), Math.cos(desired - P.h));
  const close = Math.hypot(tx, tz);
  if (close < 2) { dh = Math.atan2(Math.sin(p.h - P.h), Math.cos(p.h - P.h)); }
  P.h += Math.max(-2.2 * dt, Math.min(2.2 * dt, dh * 3 * dt));
  if (Math.abs(dh) > 1.2) want = Math.min(want, 14);
  P.v += Math.sign(want - P.v) * Math.min(Math.abs(want - P.v), (want > P.v ? 20 : 30) * dt);
  P.x += Math.sin(P.h) * P.v * dt; P.z += Math.cos(P.h) * P.v * dt;
  collide(P, world.colliders.boxes, world.colliders.circles);
  // stuck → teleport behind the player out of view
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
  sound.siren(P.state !== 'leave', dist);
}

async function issueTickets(mailed) {
  const list = state.pending.splice(0);
  if (!list.length) { police.state = 'leave'; police.timer = 6; return; }
  state.paused = true;
  if (!mailed) { player.vf = 0; player.vl = 0; }
  for (const t of list) sound.reveal(t.v.rarity);
  await ui.showTickets(list, mailed);
  sound.tick();
  state.paused = false;
  if (!mailed) { police.state = 'leave'; police.timer = 6; police.h = player.h; }
}
function mailedTickets() {
  ui.hidePrompt();
  police.state = 'idle'; police.active = false; police.mesh.visible = false;
  sound.siren(false);
  ui.info('你甩掉了警車……但車牌已被拍下。');
  setTimeout(() => issueTickets(true), 1200);
}

/* ---------------- camera ---------------- */
const camPos = new THREE.Vector3(player.x - 12, 6, player.z), camLook = new THREE.Vector3();
function updateCamera(dt) {
  const p = player, fx = Math.sin(p.h), fz = Math.cos(p.h);
  const modes = [[10.5, 4.6, 4], [6.5, 2.6, 6], [0.01, 42, 0]];
  const [back, up, ahead] = modes[state.camMode];
  const want = new THREE.Vector3(p.x - fx * back, up, p.z - fz * back);
  const k = 1 - Math.exp(-dt * (state.camMode === 2 ? 8 : 5));
  camPos.lerp(want, k);
  camLook.lerp(new THREE.Vector3(p.x + fx * ahead, 1.4, p.z + fz * ahead), 1 - Math.exp(-dt * 10));
  camera.position.copy(camPos);
  if (state.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * state.shake;
    camera.position.y += (Math.random() - 0.5) * state.shake;
    state.shake = Math.max(0, state.shake - dt * 2.5);
  }
  camera.lookAt(camLook);
  const fov = 58 + Math.min(16, p.kmh * 0.09);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
  sunL.position.set(p.x - 60, 110, p.z - 50);
  sunL.target.position.set(p.x, 0, p.z);
  world.sky.position.set(p.x, 0, p.z);
  document.body.classList.toggle('fast', p.kmh > 110);
}

/* ---------------- taps (discrete keys) ---------------- */
function handleTaps() {
  while (input.taps.length) {
    const code = input.taps.shift();
    if (code === 'Tab' || (code === 'Escape' && ui.el.codexM.classList.contains('show'))) { state.paused = ui.toggleCodex(code === 'Escape' ? false : undefined) || police.state === 'ticket'; continue; }
    if (!state.running || state.paused) continue;
    if (code === 'KeyB') { player.belt = !player.belt; ui.info(player.belt ? '已繫上安全帶 ✔' : '解開了安全帶'); sound.tick(); }
    if (code === 'KeyP') { player.phone = !player.phone; sound.tick(); }
    if (code === 'KeyQ') { player.sigL = !player.sigL; player.sigR = false; sound.tick(); }
    if (code === 'KeyE') { player.sigR = !player.sigR; player.sigL = false; sound.tick(); }
    if (code === 'KeyC') state.camMode = (state.camMode + 1) % 3;
    if (code === 'KeyM') { sound.setMuted(!sound.muted); ui.info(sound.muted ? '音效已關閉' : '音效已開啟'); }
    if (code === 'KeyF' && nearDrink()) {
      player.drunk = 45; player.duiReported = false;
      ui.info('🍺 你喝了一杯啤酒……（這是酒駕情境示範）');
      sound.blip([392, 330], 0.2, 'triangle', 0.1);
    }
  }
}
const nearDrink = () => world.drinkSpot && Math.hypot(player.x - world.drinkSpot.x, player.z - world.drinkSpot.z) < 4.5 && player.kmh < 5;

/* ---------------- loop ---------------- */
let last = performance.now(), blinkT = 0, mmT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleTaps();
  if (!state.paused) world.time += dt;
  world.update(world.time, dt);
  if (state.running && !state.paused) {
    updatePlayer(dt);
    traffic.update(dt, world.time, [player, police.active ? police : { x: 1e5, z: 1e5 }]);
    const suppress = police.state === 'pull' || police.state === 'ticket';
    const res = rules.update(dt, player, suppress);
    if (player.cancelSignals) { player.sigL = player.sigR = false; player.cancelSignals = false; }
    updatePolice(dt);
    if (res.zone.id !== state.zoneId) { state.zoneId = res.zone.id; ui.zoneBanner(res.zone); }
    ui.setSpeed(player.kmh, res.zone);
    state.clean += player.speed * dt / 1000;
    ui.setClean(state.clean);
    if (state.clean > (ui.save.best || 0) + 0.01) { ui.save.best = state.clean; }
    if (police.state === 'idle' && nearDrink()) ui.prompt('夜市啤酒攤', '按 F 喝一杯（之後開車就是酒駕）', null, 'interact');
    else if (police.state !== 'pull') ui.hidePrompt();
    sound.engine(player.speed, input.keys.up);
  } else if (!state.running) {
    // attract mode: orbit the city
    const a = world.time * 0.05;
    camera.position.set(Math.cos(a) * 120, 55, Math.sin(a) * 120);
    camera.lookAt(0, 0, 0);
  }
  if (state.running) updateCamera(dt);
  blinkT += dt;
  const blink = (blinkT % 0.8) < 0.4;
  setIndicators(car, player.sigL, player.sigR, blink);
  ui.setStatus({ belt: player.belt, phone: player.phone, sigL: player.sigL, sigR: player.sigR, blink, drunk: player.drunk });
  ui.setDrunk(Math.max(0, player.drunk));
  mmT -= dt;
  if (mmT <= 0 && state.running) { mmT = 0.1; ui.drawMinimap(player, police.active ? police : null, traffic.cars, world.drinkSpot); }
  composer.render();
}
requestAnimationFrame(frame);
window.__fines = { player, police, state, world, traffic, rules };

// persist best record occasionally
setInterval(() => { try { localStorage.setItem('fines.save.v1', JSON.stringify(ui.save)); } catch { /* ignore */ } }, 5000);

ui.startScreen().then(() => {
  sound.init();
  state.running = true;
  camPos.set(player.x - 30, 14, player.z);
  ui.zoneBanner(zoneAt(player.x, player.z));
  setTimeout(() => ui.info('提示：上路前記得按 B 繫安全帶。'), 1500);
});
