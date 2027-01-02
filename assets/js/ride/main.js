import * as T from 'three';
import { AutoQuality, TIERS, TouchBudget, touchSize } from '../game/quality.js';
import { createBike } from './bike.js';
import { bindRidePad } from './controls.js';
import { createWorld } from './world.js';
import { powertrain, RideSound } from './sound.js';
import { Trip, lanes } from './trip.js';
import { FINISH, GATES, lamp, height, offset, yaw, pitch } from './road.js';

const $ = id => document.getElementById(id);
const body = document.body;
const params = new URLSearchParams(location.search);
const forceTouch = params.get('controls') === 'touch';
const mobile = forceTouch || matchMedia('(pointer: coarse)').matches;
const renderer = new T.WebGLRenderer({ canvas: $('scene'), antialias: !mobile, powerPreference: 'high-performance' });
renderer.autoClear = false;
const camera = new T.PerspectiveCamera(60, 1, .16, 850);
const rear = new T.PerspectiveCamera(30, 3.2, .24, 850);
const mirror = new T.WebGLRenderTarget(mobile ? 512 : 768, mobile ? 160 : 240);
mirror.texture.colorSpace = T.SRGBColorSpace;
const world = createWorld(), bike = createBike(mirror.texture);
const sound = new RideSound(), reduce = matchMedia('(prefers-reduced-motion: reduce)');
const quality = mobile ? new TouchBudget() : new AutoQuality();
const store = 'fines.ride.v1';
const read = key => { try { return localStorage.getItem(store + key); } catch { return null; } };
const save = (key, data) => { try { localStorage.setItem(store + key, data); } catch { /* Private browsing. */ } };
let audio = read('.sound') !== 'off', best = Number(read('.best')) || 0;
let tier, frame = 0, dirty = true, previous, noticeEnd = 0, trip = new Trip();
let mode = 'loading';
const held = new Set();
const running = () => mode === 'running';
const gasHeld = () => held.has('gas') || held.has('ArrowUp') || held.has('KeyW');
const brakeHeld = () => held.has('brake') || held.has('ArrowDown') || held.has('KeyS') || held.has('Space');
const arrows = [...$('arrows').children];
const dots = GATES.map(gate => {
  const dot = document.createElement('b');
  dot.style.left = (100 * gate.at / FINISH) + '%';
  $('track').append(dot);
  return dot;
});
const track = $('track').firstElementChild;
const leftBlind = document.querySelector('.blind.left'), rightBlind = document.querySelector('.blind.right');
function set(id, text) {
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
}
function resize() {
  tier = quality.tier;
  const dpr = mobile ? touchSize(innerWidth, innerHeight, tier ? 1.2 : .86)
    : Math.min(TIERS[tier].dpr, Math.sqrt(3600000 / (innerWidth * innerHeight)));
  renderer.setPixelRatio(Math.min(devicePixelRatio, dpr));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  dirty = true;
}
function render(dt) {
  const t = trip, calm = t.calm = reduce.matches;
  const v = t.kmh / 176, s = t.s;
  Object.assign(t, powertrain(t.kmh, t.throttle, t.gear));
  t.lamp = lamp(s);
  world.update(t);
  const roll = calm ? 0 : t.lean;
  const shake = calm ? 0 : t.impact * Math.sin(t.time * 69);
  const y = height(s) + 1.59 + shake * .064 - roll * roll * .28;
  const x = offset(s) + t.x + roll * .47;
  const angle = yaw(s + 6 + v * 13);
  const slope = pitch(s + 6);
  camera.position.set(x,y,-s);
  camera.rotation.set(slope - .068 + (calm ? 0 : .012*t.throttle - .035*t.brake) + .025*shake,
    angle - t.steer*.065, -roll*.51, 'YXZ');
  const fov = 56 + Math.min(17, Math.max(0, (1.36-camera.aspect)*20)) + (calm ? 0 : v*12);
  if (Math.abs(camera.fov-fov)>.02) {
    camera.fov=fov;
    camera.updateProjectionMatrix();
  }
  const mirrorInterval = mobile ? (tier ? 3 : 4) : (tier < 2 ? 4 : 2);
  if (dirty || frame++ % mirrorInterval === 0) {
    rear.position.set(x,y-.22,1.25-s);
    rear.rotation.set(-pitch(s-4) - .065, yaw(s-4)+Math.PI, 0, 'YXZ');
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(world.scene, rear);
    renderer.setRenderTarget(null);
  }
  renderer.clear();
  renderer.render(world.scene, camera);
  bike.update(t, dt, camera.aspect);
  renderer.clearDepth();
  renderer.render(bike.scene, bike.camera);
  body.style.setProperty('--impact', String(t.impact*.84));
  dirty = false;
}
function hud() {
  const t = trip, target = t.gate.lane;
  set('next',t.next);
  set('dir',(target == null ? '直行' : lanes[target]+'車道')+' · '+Math.ceil(t.nextDist)+' m');
  for (const [i,a] of arrows.entries()) {
    const cls = target == null || target === i ? (t.turn ? 'target' : 'here') : '';
    if (a.className !== cls) a.className = cls;
  }
  set('kmh',String(Math.round(t.kmh)));
  $('kmh').classList.toggle('over', t.kmh > t.limit+.5);
  set('limit',String(t.limit));
  $('slow').hidden = !t.lowerLimit;
  if (t.lowerLimit) set('slow', Math.ceil(t.lowerLimit[0]-t.s)+' m 後限速 '+t.lowerLimit[1]);
  set('distance',(t.remaining/1000).toFixed(2)+' km');
  set('passed',t.passed+' / 5　'+t.score+' 分');
  track.style.transform = 'scaleX(' + t.s / FINISH + ')';
  if ($('cruise').getAttribute('aria-pressed') !== String(t.cruise)) $('cruise').setAttribute('aria-pressed', String(t.cruise));
  leftBlind.hidden = t.lane === 0 || !t.blocked(t.lane-1);
  rightBlind.hidden = t.lane === 2 || !t.blocked(t.lane+1);
  if (noticeEnd <= t.time) $('notice').hidden = true;
}
function notice(text,warn=false) {
  $('notice').hidden = false;
  $('notice').className = warn ? 'warn' : '';
  set('notice',text);
  noticeEnd = trip.time + 2.1;
}
function showHelp(open) {
  $('guide').hidden = !open;
  $('help').setAttribute('aria-expanded',String(open));
  set('help',open ? '收起' : '玩法');
  if (open) $('guide').scrollIntoView({block:'nearest'});
  else $('menu').scrollTop = 0;
}
const resetPad = bindRidePad($('pad'), held, running, dir => trip.change(dir));
const touchUI = matchMedia('(any-pointer: coarse), (max-width: 760px), (orientation: landscape) and (max-height: 510px)');
function syncPad() {
  resetPad();
  body.classList.toggle('touch-controls', forceTouch || touchUI.matches);
}
syncPad();
touchUI.addEventListener('change', syncPad);
const hand = $('hand');
hand.value = body.dataset.hand = read('.hand') === 'right' ? 'right' : 'left';
hand.onchange = () => {
  resetPad();
  body.dataset.hand = hand.value;
  save('.hand', hand.value);
};
function release() {
  resetPad();
  held.clear();
}
function menu(next) {
  mode = body.dataset.mode = next;
  body.classList.remove('clean');
  release();
  previous = undefined;
  $('menu').hidden = running();
  $('notice').hidden = true;
  $('reset').hidden = mode !== 'paused';
  $('best').hidden = !best && !trip.done;
  set('best','個人最佳　' + best + ' / 100');
  showHelp(false);
  if (running()) {
    sound.enable(audio);
    sound.pause(false);
    hud();
  } else if (mode === 'paused') {
    sound.pause(true);
    set('start','繼續騎乘');
    document.querySelector('h1').textContent = '暫停中';
    set('summary','剩餘 '+(trip.remaining/1000).toFixed(2)+' km　已通過 '+trip.passed+' / 5');
    set('hint','下一站　'+trip.next+'　'+Math.ceil(trip.nextDist)+' m');
  } else if (mode === 'finished') {
    set('start','再騎一趟');
    document.querySelector('h1').textContent = trip.score + ' 分';
    set('summary','抵達星港碼頭　'+Math.floor(trip.time/60)+' 分 '+Math.floor(trip.time%60)+' 秒');
    set('hint','通過 '+trip.passed+' / 5　超速 '+trip.fines+' 次　碰撞 '+trip.hits+' 次');
    setTimeout(() => { if (mode === 'finished') sound.pause(true); },900);
  }
  dirty = true;
}
function start(reset=false) {
  if (reset || trip.done) {
    trip = new Trip();
    for (const dot of dots) dot.className = '';
    noticeEnd = 0;
  }
  menu('running');
}
function pause() { if (running()) menu('paused'); else if (mode === 'paused') start(); }
function toggleCruise() {
  if (!running()) return;
  if (!trip.cruise && (gasHeld() || brakeHeld())) {
    notice('請先放開油門與煞車', true);
    return;
  }
  trip.cruise = !trip.cruise;
  notice(trip.cruise ? '已開啟巡航跟車' : '手動油門');
}
function toggleSound() {
  audio = !audio;
  $('audio').setAttribute('aria-pressed', String(audio));
  save('.sound',audio ? 'on' : 'off');
  if (running()) sound.enable(audio);
}
async function fullscreen() {
  if (!document.fullscreenEnabled) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('full').hidden = true; }
}

$('audio').setAttribute('aria-pressed',String(audio));
$('full').hidden = !document.fullscreenEnabled;
$('start').onclick = () => start();
$('reset').onclick = () => start(true);
$('help').onclick = () => showHelp($('guide').hidden);
$('pause').onclick = pause;
$('full').onclick = fullscreen;
$('audio').onclick = toggleSound;
$('cruise').onclick = toggleCruise;
const drivingKeys = new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space']);
addEventListener('keydown', e => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.target === hand) return;
  const code = e.code;
  if (code === 'Space' && e.target.closest('button,a') && !running()) return;
  if (drivingKeys.has(code)) e.preventDefault();
  if (e.repeat) return;
  if (code === 'KeyM') toggleSound();
  if (code === 'KeyF') fullscreen();
  if (code === 'Escape' || code === 'KeyP') { pause(); return; }
  if (!running() && (code === 'KeyW' || code === 'ArrowUp' ||
      (code === 'Enter' && !e.target.closest('button,a')))) start();
  if (!running()) return;
  if (code === 'KeyC') toggleCruise();
  if (code === 'KeyH') body.classList.toggle('clean');
  if (code === 'ArrowLeft' || code === 'KeyA') trip.change(-1);
  if (code === 'ArrowRight' || code === 'KeyD') trip.change(1);
  if (drivingKeys.has(code)) held.add(code);
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('resize',resize);
matchMedia('(orientation: portrait)').addEventListener('change', resetPad);
function suspend() { if (running()) menu('paused'); }
addEventListener('blur', suspend);
addEventListener('pagehide', suspend);
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
$('scene').addEventListener('webglcontextlost', e => {
  e.preventDefault();
  if (running()) pause();
});
$('scene').addEventListener('webglcontextrestored', () => { dirty = true; });

function advance(dt) {
  const before=trip.s;
  const tap = dt > 0 && resetPad.takeTap();
  const gas = gasHeld() || tap === 'gas', brake = brakeHeld() || tap === 'brake';
  for (let left=dt;left>0;left-=1/90) trip.step(Math.min(left,1/90),gas,brake);
  if (trip.s>before) {
    window.finesStats?.play(dt);
    window.journey?.drive('ride',dt,trip.s-before,trip.kmh<=trip.limit);
  }
  for (const [kind,text] of trip.events.splice(0)) {
    if (kind !== 'warn' && kind !== 'miss') sound.cue(kind);
    if (text) notice(text, kind !== 'gate');
    if (kind === 'gate' || kind === 'miss') {
      dots[trip.checked-1].className = kind === 'gate' ? 'pass' : 'miss';
    }
    if (kind === 'finish') {
      window.finesStats?.finish();
      window.journey?.stamp('ride');
      best = Math.max(best,trip.score);
      save('.best',String(best));
      menu('finished');
    }
  }
}
function loop(now) {
  if (running()) {
    const ms = previous == null ? 0 : Math.max(0,now-previous);
    previous = now;
    if (ms && quality.frame(ms) !== tier) resize();
    const dt = Math.min(.12, ms/1000);
    advance(dt);
    render(dt);
    if (running()) {
      hud();
      sound.update(trip,dt);
    } else sound.update({kmh:0,throttle:0,brake:0,near:0}, dt);
  } else if (dirty) render(0);
  requestAnimationFrame(loop);
}
resize();
render(0);
menu('ready');
requestAnimationFrame(loop);
if (params.has('debug')) {
  window.__ride = { get trip(){return trip;}, advance, render, hud, start, pause, renderer };
}
