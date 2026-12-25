// 駕駛座視角：車內（方向盤、儀表、導航螢幕、三面後視鏡、雨刷）和機車龍頭。
// 車內是另一個小場景，用自己的鏡頭疊在街景上畫，所以貼近鏡頭的方向盤不會被裁掉，也不影響遠處標線的深度精度。
// 座標和車子相同：+z 往前、+x 是駕駛的左手邊、y = 0 是路面。
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { toon, canvasTex, FONT } from './toon.js';

const PADTOP = 0x2a3042, TRIM = 0xdfe3ea, SOFT = 0x4a5268, INK = 0x14161d, ROOF = 0xcfd4dd, YELLOW = 0xffe11a;
const HOOD = { mikan: 0xff9a2e, sky: 0x19aefa, taxi: 0xffc21a, pickup: 0x2f74c8, garbage: 0xffc93a, camper: 0x35b7a6, itasha: 0xffffff, gold: 0xf2b632 };
/** the tall cabs sit higher; the garbage truck is a cab-over, so there is no bonnet to see */
const CAB = { garbage: { lift: 0.62, bonnet: false }, pickup: { lift: 0.12, bonnet: false }, camper: { lift: 0.2, bonnet: false } };
const EYE = { car: new THREE.Vector3(0.36, 1.43, -0.12), scooter: new THREE.Vector3(0, 1.72, -0.2) };
const PITCH = { car: -0.075, scooter: -0.16 };
const WIPE = 1.5; // seconds per wiper stroke, up and back

/* ------------------------------------------------------------------ little builders */
const flat = (color) => new THREE.MeshBasicMaterial({ color });
function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof mat === 'number' ? toon(mat) : mat);
  m.position.set(x, y, z); parent.add(m); return m;
}
const slab = (parent, w, h, d, mat, x, y, z) => part(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
/** a bar of square section from a to b */
function beam(parent, a, b, w, d, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = slab(parent, w, A.distanceTo(B), d, mat, 0, 0, 0);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return m;
}
/** outline in the z–y plane, pulled across the car from x0 to x1 */
function across(parent, pts, x0, x1, mat) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, 0, 0);
  return part(parent, g, mat);
}
/** a picture facing the driver */
function screen(parent, w, h, mat, x, y, z, tilt = 0, turn = 0) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.rotation.set(tilt, turn, 0, 'YXZ');
  const m = part(pivot, new THREE.PlaneGeometry(w, h), mat); m.rotation.y = Math.PI;
  parent.add(pivot); return m;
}
/** mirror glass showing the part u0–u1, v0–v1 of the rear picture, flipped the way a mirror does */
function glassOf(w, h, u0, u1, v0, v1, mat) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u1 + (u0 - u1) * uv.getX(k), v0 + (v1 - v0) * uv.getY(k));
  return new THREE.Mesh(g, mat);
}

/* ------------------------------------------------------------------ rain on the windscreen */
const PIVOTS = [[0.6, 0.02], [-0.16, 0.02]], BLADE = 0.66;
function rainGlass(w, h, k) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: k.t, wet: k.wet, night: k.night, size: { value: new THREE.Vector2(w, h) }, air: k.air },
    vertexShader: 'varying vec2 p; uniform vec2 size; void main(){ p = (uv - vec2(0.5, 0.0)) * size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 p; uniform float t, wet, night, air;
      float h1(vec2 c){ return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
      // seconds since a blade last passed this spot; 99 where no blade reaches
      float since(vec2 q, vec2 o){
        vec2 d = vec2(o.x - q.x, q.y - o.y); float r = length(d), a = atan(d.y, d.x) / 1.75;
        if (r > ${BLADE.toFixed(2)} || r < 0.07 || a < 0.0 || a > 1.0) return 99.0;
        float u = mod(t, ${WIPE.toFixed(1)}), u1 = acos(1.0 - 2.0 * a) * ${(WIPE / 2 / Math.PI).toFixed(5)};
        return min(mod(u - u1, ${WIPE.toFixed(1)}), mod(u + u1, ${WIPE.toFixed(1)}));
      }
      vec4 drops(float n, float seed, float dry){
        vec2 g = p * n; g.y -= t * air * 0.4 * step(0.5, seed); vec2 c = floor(g);
        float a = h1(c + seed), b = h1(c + seed + 7.3), s = h1(c + seed + 3.1);
        vec2 f = fract(g) - 0.5 - (vec2(a, b) - 0.5) * 0.5; float R = 0.1 + s * 0.2, r = length(f * vec2(1.0, 0.86)) / R;
        float on = smoothstep(1.0, 0.86, r) * step(s * 1.25, dry) * step(0.35, b);
        float rim = smoothstep(0.45, 1.0, r), glint = smoothstep(0.42, 0.1, length(f / R - vec2(-0.25, 0.35)));
        return vec4(mix(vec3(0.86, 0.92, 0.97), vec3(0.28, 0.36, 0.46), rim * 0.8) * mix(1.0, 0.42, night) + glint * mix(0.7, 0.5, night), on * (0.2 + rim * 0.35 + glint * 0.5));
      }
      void main(){
        float dry = min(since(p, vec2(${PIVOTS[0].join(', ')})), since(p, vec2(${PIVOTS[1].join(', ')})));
        dry = min(dry, 1.4);
        vec4 a = drops(34.0, 0.2, dry), b = drops(19.0, 0.8, dry * 0.8);
        vec4 q = b.a > a.a ? b : a; q.a *= wet;
        if (q.a < 0.01) discard; gl_FragColor = q; }`,
  }));
}

/* ------------------------------------------------------------------ instruments */
const G_W = 640, G_H = 256;
function drawGauge(g, d) {
  g.fillStyle = '#0b0c11'; g.fillRect(0, 0, G_W, G_H);
  const cx = G_W / 2, cy = 142, over = d.kmh > d.limit + 3;
  g.lineCap = 'butt'; g.lineWidth = 15;
  g.strokeStyle = '#2b303d'; g.beginPath(); g.arc(cx, cy, 112, Math.PI * 0.86, Math.PI * 2.14); g.stroke();
  g.strokeStyle = over ? '#ff5a50' : '#fff11d'; g.beginPath(); g.arc(cx, cy, 112, Math.PI * 0.86, Math.PI * (0.86 + 1.28 * Math.min(1, d.kmh / 160))); g.stroke();
  g.fillStyle = over ? '#ff8178' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 112px ${FONT}`; g.fillText(d.kmh, cx, cy - 12);
  g.font = `700 25px ${FONT}`; g.fillStyle = '#aab2c4'; g.fillText('km/h', cx, cy + 52);
  // limit sign
  g.fillStyle = '#fff'; g.beginPath(); g.arc(545, 98, 50, 0, 7); g.fill();
  g.strokeStyle = '#d8232a'; g.lineWidth = 13; g.beginPath(); g.arc(545, 98, 43, 0, 7); g.stroke();
  g.fillStyle = '#111'; g.font = `900 ${d.limit > 99 ? 36 : 46}px ${FONT}`; g.fillText(d.limit, 545, 101);
  // gear
  g.font = `900 78px ${FONT}`; g.fillStyle = d.gear === 'R' ? '#ff8178' : '#fff'; g.fillText(d.gear, 95, 98);
  // indicators
  const arrow = (x, s, on) => { g.fillStyle = on ? '#3dff9a' : '#262b37'; g.beginPath(); g.moveTo(x - s * 24, 32); g.lineTo(x, 12); g.lineTo(x, 24); g.lineTo(x + s * 20, 24); g.lineTo(x + s * 20, 40); g.lineTo(x, 40); g.lineTo(x, 52); g.fill(); };
  arrow(196, 1, d.left); arrow(444, -1, d.right);
  // tell-tales
  g.font = `800 25px ${FONT}`;
  const lamp = (x, text, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x - 58, 196, 116, 42, 9); g.fill(); g.fillStyle = color === '#262b37' ? '#7d869b' : '#111'; g.fillText(text, x, 218); };
  lamp(95, d.scooter ? '安全帽' : '安全帶', d.belt ? '#262b37' : '#ff5a50');
  lamp(545, '頭燈', d.lights ? '#3dff9a' : d.dark ? '#ffb02e' : '#262b37');
}

/* ------------------------------------------------------------------ interiors */
function buildCar(K) {
  const g = new THREE.Group();
  const pad = toon(PADTOP), soft = toon(SOFT), trim = toon(TRIM), ink = toon(INK), roof = toon(ROOF);
  // dashboard: padded top, light band, lower panel
  across(g, [[1.24, 1.06], [0.74, 1.13], [0.66, 1.1], [0.66, 1.03], [1.24, 1.0]], -0.98, 0.98, pad);
  across(g, [[0.662, 1.032], [0.655, 0.985], [0.7, 0.93], [0.9, 0.93], [0.9, 1.032]], -0.98, 0.98, trim);
  across(g, [[0.7, 0.93], [0.76, 0.55], [1.1, 0.4], [1.1, 0.93]], -0.98, 0.98, soft);
  slab(g, 1.96, 0.012, 0.012, K.accent, 0, 1.034, 0.656);
  // instrument hood and cluster
  const hood = part(g, new THREE.CylinderGeometry(0.215, 0.235, 0.2, 24, 1, false, -Math.PI / 2, Math.PI), pad, 0.36, 1.085, 0.75);
  hood.rotation.x = Math.PI / 2; hood.scale.z = 0.46;
  slab(g, 0.4, 0.168, 0.03, ink, 0.36, 1.084, 0.642).rotation.x = 0.22;
  screen(g, 0.385, 0.154, K.gauge, 0.36, 1.086, 0.623, 0.22);
  // centre screen: navigation, or the rear camera while reversing
  const nav = new THREE.Group(); g.add(nav);
  slab(nav, 0.29, 0.196, 0.022, ink, -0.03, 1.13, 0.632).rotation.set(0.14, -0.3, 0, 'YXZ');
  K.nav = screen(nav, 0.27, 0.176, K.map, -0.026, 1.13, 0.617, 0.14, -0.3);
  const street = part(K.nav, new THREE.PlaneGeometry(0.27, 0.036), new THREE.MeshBasicMaterial({ map: K.street }), 0, 0.07, 0.001); void street;
  const back = glassOf(0.27, 0.176, 0.22, 0.78, 0, 1, K.rear); back.rotation.y = Math.PI; back.position.z = -0.001; K.nav.parent.add(back); K.reverse = back;
  const guide = part(back, new THREE.PlaneGeometry(0.27, 0.176), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(270, 176, (c) => {
    c.lineWidth = 5; c.lineJoin = 'round';
    for (const [y, w, col] of [[172, 104, '#ff4a40'], [132, 82, '#ffe11a'], [100, 64, '#3dff9a']]) { c.strokeStyle = col; c.beginPath(); c.moveTo(135 - w, y); c.lineTo(135 - w + 14, y - 26); c.moveTo(135 + w, y); c.lineTo(135 + w - 14, y - 26); c.moveTo(135 - w, y); c.lineTo(135 - w + 30, y); c.moveTo(135 + w, y); c.lineTo(135 + w - 30, y); c.stroke(); }
    c.fillStyle = '#000b'; c.fillRect(0, 0, 270, 30); c.fillStyle = '#fff'; c.font = `800 18px ${FONT}`; c.textAlign = 'center'; c.fillText('倒車影像', 135, 21);
  }) })); guide.position.z = 0.001;
  // vents, glovebox, console
  for (const x of [0.78, -0.33, -0.8]) { slab(g, 0.2, 0.05, 0.02, ink, x, 0.995, 0.66); for (const y of [0.984, 1.004]) slab(g, 0.19, 0.005, 0.024, soft, x, y, 0.655); }
  slab(g, 0.5, 0.17, 0.02, toon(0x59627a), -0.6, 0.82, 0.705).rotation.x = -0.16;
  slab(g, 0.3, 0.3, 0.9, soft, 0, 0.55, 0.3); part(g, new THREE.SphereGeometry(0.035, 14, 10), ink, 0, 0.84, 0.22); slab(g, 0.02, 0.14, 0.02, trim, 0, 0.77, 0.24);
  // the lucky green snack every engineer in Taiwan puts on a machine, drawn as our own bag
  const snack = screen(g, 0.12, 0.155, new THREE.MeshBasicMaterial({ map: canvasTex(192, 248, (c) => {
    c.fillStyle = '#17a34a'; c.fillRect(0, 0, 192, 248); c.fillStyle = '#0d7a35'; for (let k = 0; k < 12; k++) { c.fillRect(k * 16, 0, 8, 14); c.fillRect(k * 16, 234, 8, 14); }
    c.fillStyle = '#ffe11a'; c.beginPath(); c.arc(96, 104, 66, 0, 7); c.fill(); c.fillStyle = '#d8232a'; c.font = `900 58px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('平安', 96, 107);
    c.fillStyle = '#fff'; c.font = `800 27px ${FONT}`; c.fillText('一路順行', 96, 204);
  }), side: THREE.DoubleSide }), -0.62, 1.185, 0.82, 0.12, -0.42); K.shade.push(snack.material);
  // body: bonnet, wings, doors, pillars, roof
  if (K.cab.bonnet !== false) {
    across(g, [[1.18, 1.0], [1.7, 1.0], [2.05, 0.93], [2.14, 0.84], [2.14, 0.7], [1.18, 0.7]], -0.9, 0.9, K.paint);
    for (const s of [-1, 1]) { slab(g, 0.05, 0.016, 0.78, K.paint, s * 0.5, 1.004, 1.5); slab(g, 0.16, 0.12, 1.0, K.paint, s * 0.94, 0.94, 1.62).rotation.x = 0.05; }
  }
  slab(g, 1.9, 0.02, 0.14, ink, 0, 1.035, 1.2);
  for (const s of [-1, 1]) {
    slab(g, 0.1, 0.56, 2.3, soft, s * 0.98, 0.78, -0.05); slab(g, 0.14, 0.035, 2.3, pad, s * 0.965, 1.065, -0.05); slab(g, 0.09, 0.05, 0.5, trim, s * 0.9, 0.9, 0.12);
    beam(g, [s * 0.97, 1.04, 1.2], [s * 0.84, 1.8, 0.36], 0.075, 0.05, toon(0x8b93a5));
    beam(g, [s * 0.98, 1.04, -0.42], [s * 0.86, 1.8, -0.46], 0.16, 0.06, roof);
    beam(g, [s * 0.85, 1.79, 0.4], [s * 0.86, 1.79, -1.2], 0.06, 0.07, roof);
    slab(g, 0.02, 0.09, 0.05, ink, s * 0.95, 1.12, 0.98);
    const eye = EYE.car, m = new THREE.Group(); m.position.set(s * 1.16, 1.17, s > 0 ? 0.86 : 0.98); // door mirror turned to the driver
    m.rotation.y = s > 0 ? 0.36 : -0.52; g.add(m); void eye;
    slab(m, 0.27, 0.18, 0.09, K.paint, 0, 0, 0.055); slab(m, 0.255, 0.165, 0.02, ink, 0, 0, 0.004);
    const face = glassOf(0.235, 0.145, s > 0 ? 0.52 : 0.06, s > 0 ? 0.94 : 0.48, 0.05, 0.95, K.rear); face.rotation.y = Math.PI; face.position.z = -0.012; m.add(face);
    // front seats
    slab(g, 0.5, 0.16, 0.5, soft, s * 0.42, 0.66, -0.1); if (s < 0) { slab(g, 0.5, 0.62, 0.14, soft, s * 0.42, 1.0, -0.42).rotation.x = -0.14; slab(g, 0.27, 0.17, 0.1, soft, s * 0.42, 1.41, -0.49); }
  }
  slab(g, 1.72, 0.05, 1.6, roof, 0, 1.815, -0.42);
  slab(g, 1.72, 0.05, 0.12, roof, 0, 1.79, 0.4);
  slab(g, 0.42, 0.012, 0.17, trim, 0.4, 1.775, 0.28); slab(g, 0.42, 0.012, 0.17, trim, -0.42, 1.775, 0.28);
  // windscreen, rain and wipers share one tilted frame: x across the car, y up the glass
  const glass = new THREE.Group(); glass.position.set(0, 1.055, 1.17); glass.rotation.x = -Math.atan2(0.8, 0.75); g.add(glass);
  const rain = rainGlass(1.8, 1.08, K); rain.position.set(0, 0.54, 0); glass.add(rain); K.rain = rain;
  K.wipers = PIVOTS.map(([x, y]) => {
    const w = new THREE.Group(); w.position.set(x, y, 0.012);
    slab(w, BLADE, 0.014, 0.012, ink, -BLADE / 2, 0, 0); slab(w, BLADE * 0.55, 0.02, 0.016, ink, -BLADE * 0.3, 0, 0.012);
    glass.add(w); return w;
  });
  // rear-view mirror, dashcam and the charm hanging from it
  const mir = new THREE.Group(); mir.position.set(0.06, 1.625, 0.62); mir.rotation.set(-0.1, -0.36, 0, 'YXZ'); g.add(mir);
  slab(mir, 0.3, 0.094, 0.03, ink, 0, 0, 0.018);
  const face = glassOf(0.28, 0.078, 0.2, 0.8, 0.2, 0.72, K.rear); face.rotation.y = Math.PI; mir.add(face);
  beam(g, [0.06, 1.65, 0.64], [0.06, 1.8, 0.44], 0.018, 0.018, ink);
  slab(g, 0.075, 0.05, 0.06, ink, -0.24, 1.72, 0.52); K.rec = slab(g, 0.012, 0.012, 0.004, flat(0xff3b30), -0.222, 1.725, 0.488);
  const charm = new THREE.Group(); charm.position.set(0.06, 1.578, 0.61); g.add(charm); K.charm = charm;
  slab(charm, 0.004, 0.06, 0.004, flat(0xffe11a), 0, -0.03, 0);
  const omamori = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canvasTex(96, 144, (c) => {
    c.fillStyle = '#d8232a'; c.fillRect(0, 0, 96, 144); c.strokeStyle = '#ffd54a'; c.lineWidth = 7; c.strokeRect(7, 7, 82, 130);
    c.fillStyle = '#ffd54a'; c.font = `900 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('平', 48, 52); c.fillText('安', 48, 97);
  }) }); K.shade.push(omamori);
  screen(charm, 0.04, 0.06, omamori, 0, -0.088, 0, 0, -0.4); slab(charm, 0.007, 0.036, 0.007, toon(0xffc21a), 0, -0.134, 0);
  // steering wheel
  const col = new THREE.Group(); col.position.set(0.36, 1.066, 0.41); col.rotation.x = 0.38; g.add(col);
  const wheel = new THREE.Group(); col.add(wheel); K.wheel = wheel;
  part(wheel, new THREE.TorusGeometry(0.192, 0.015, 12, 48), ink);
  for (const a of [0.35, Math.PI - 0.35]) { const t = part(wheel, new THREE.TorusGeometry(0.192, 0.017, 12, 12, 0.5), soft); t.rotation.z = a - 0.25; }
  slab(wheel, 0.365, 0.03, 0.016, soft, 0, -0.004, 0.012); slab(wheel, 0.045, 0.16, 0.016, soft, 0, -0.09, 0.012);
  const hub = part(wheel, new THREE.CylinderGeometry(0.066, 0.075, 0.04, 28), ink, 0, -0.004, 0); hub.rotation.x = Math.PI / 2;
  const logo = part(wheel, new THREE.CircleGeometry(0.037, 28), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#fff11d'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#101014'; c.font = `900 84px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('罰', 64, 69); }) }), 0, -0.004, -0.0215); logo.rotation.y = Math.PI; K.shade.push(logo.material);
  for (const s of [-1, 1]) for (const y of [0.008, -0.014]) slab(wheel, 0.026, 0.013, 0.008, trim, s * 0.108, y, -0.0);
  const stalk = new THREE.Group(); stalk.position.set(0, -0.0, 0.07); col.add(stalk); K.stalk = stalk;
  slab(stalk, 0.17, 0.016, 0.016, ink, 0.13, 0.01, 0); slab(stalk, 0.035, 0.022, 0.022, trim, 0.215, 0.01, 0);
  const wip = slab(col, 0.17, 0.016, 0.016, ink, -0.13, 0.01, 0.07); void wip;
  part(col, new THREE.CylinderGeometry(0.045, 0.06, 0.24, 16), ink, 0, -0.02, 0.15).rotation.x = Math.PI / 2;
  g.position.y = K.cab.lift || 0;
  return g;
}

function buildScooter(K) {
  const g = new THREE.Group(), ink = toon(INK), soft = toon(SOFT), trim = toon(TRIM);
  // leg shield and front mudguard stay with the frame
  across(g, [[0.62, 1.12], [0.8, 0.8], [0.86, 0.45], [0.74, 0.45], [0.55, 1.08]], -0.24, 0.24, K.paint);
  const bar = new THREE.Group(); bar.position.set(0, 1.2, 0.5); g.add(bar); K.bar = bar;
  // cowl with the instrument on top
  const cowl = part(bar, new THREE.SphereGeometry(0.2, 26, 14), K.paint, 0, 0.0, 0.08); cowl.scale.set(1.12, 0.62, 0.95);
  slab(bar, 0.3, 0.02, 0.14, ink, 0, 0.112, 0.0).rotation.x = -0.62;
  screen(bar, 0.27, 0.108, K.gauge, 0, 0.126, -0.012, 0.95);
  const visor = part(bar, new THREE.CylinderGeometry(0.17, 0.2, 0.12, 22, 1, true, -1.0, 2.0), new THREE.MeshBasicMaterial({ color: 0x9fd4ee, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }), 0, 0.17, 0.05); visor.rotation.x = 0.35;
  for (const s of [-1, 1]) {
    const from = [s * 0.15, 0.02, 0.0], to = [s * 0.31, 0.055, -0.07];
    beam(bar, from, to, 0.034, 0.034, ink);
    const grip = part(bar, new THREE.CylinderGeometry(0.021, 0.021, 0.15, 16), ink, s * 0.385, 0.066, -0.11); grip.rotation.set(0, s * 0.5, Math.PI / 2 + s * 0.12);
    const end = part(bar, new THREE.CylinderGeometry(0.025, 0.025, 0.022, 16), trim, s * 0.457, 0.075, -0.15); end.rotation.copy(grip.rotation);
    slab(bar, 0.075, 0.056, 0.07, ink, s * 0.29, 0.066, -0.055); slab(bar, 0.022, 0.014, 0.012, s > 0 ? flat(0xffb02e) : flat(0xe8343a), s * 0.285, 0.076, -0.093);
    beam(bar, [s * 0.3, 0.075, 0.0], [s * 0.45, 0.07, -0.03], 0.013, 0.018, trim); // brake lever
    beam(bar, [s * 0.265, 0.08, -0.02], [s * 0.37, 0.27, 0.02], 0.013, 0.013, ink);
    const m = new THREE.Group(); m.position.set(s * 0.42, 0.31, 0.02); m.rotation.set(0.22, s * 0.3, 0, 'YXZ'); bar.add(m);
    slab(m, 0.2, 0.125, 0.03, ink, 0, 0, 0.018);
    const face = glassOf(0.184, 0.11, s > 0 ? 0.5 : 0.04, s > 0 ? 0.96 : 0.5, 0.05, 0.95, K.rear); face.rotation.y = Math.PI; m.add(face);
  }
  void soft;
  return g;
}

/* ------------------------------------------------------------------ */
export class Cockpit extends Pass {
  constructor(role, mapCanvas) {
    super();
    this.needsSwap = false; this.enabled = false; this.role = role;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.04, 9);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.6);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.5);
    this.glow = new THREE.PointLight(0xffe9a0, 0, 1.6, 1.4); this.glow.position.set(0.36, 1.2, 0.45); // instruments at night
    this.street = new THREE.PointLight(0xffc27a, 0, 6, 1.2);                                          // lamps and police lights going by
    this.scene.add(this.hemi, this.sun, this.sun.target, this.glow, this.street);
    this.rt = new THREE.WebGLRenderTarget(640, 200, { type: THREE.HalfFloatType, samples: 0 });
    this.rearCam = new THREE.PerspectiveCamera(27, 3.2, 0.3, 2200);
    const gc = document.createElement('canvas'); gc.width = G_W; gc.height = G_H;
    this.g2 = gc.getContext('2d'); this.gTex = new THREE.CanvasTexture(gc); this.gTex.colorSpace = THREE.SRGBColorSpace; this.gTex.anisotropy = 4;
    this.mapTex = new THREE.CanvasTexture(mapCanvas); this.mapTex.colorSpace = THREE.SRGBColorSpace;
    this.mapTex.repeat.set(1, 0.652); this.mapTex.offset.set(0, 0.174); // the map is square, the screen is wide
    const sc = document.createElement('canvas'); sc.width = 432; sc.height = 58;
    this.s2 = sc.getContext('2d'); this.sTex = new THREE.CanvasTexture(sc); this.sTex.colorSpace = THREE.SRGBColorSpace; this.setStreet('');
    this.look = { yaw: 0, pitch: 0, dragYaw: 0, dragPitch: 0, held: false };
    this.eye = EYE[role].clone(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.head = new THREE.Vector3(); this.acc = 0; this.lat = 0; this.v = 0; this.h = null; this.swing = [0, 0, 0, 0];
    this.wipe = 0; this.frames = 0; this.key = '';
  }

  /** build the interior for a car skin (or the scooter) */
  fit(id, color) {
    this.scene.remove(this.body);
    this.body?.traverse(o => o.geometry?.dispose());
    const paint = toon(this.role === 'scooter' ? 0x098dcc : HOOD[id] ?? color ?? 0xff4238);
    const K = this.K = {
      paint, street: this.sTex, accent: flat(YELLOW), cab: CAB[id] || {}, shade: [],
      gauge: new THREE.MeshBasicMaterial({ map: this.gTex }), map: new THREE.MeshBasicMaterial({ map: this.mapTex }), rear: new THREE.MeshBasicMaterial({ map: this.rt.texture }),
      t: { value: 0 }, wet: { value: 0 }, night: { value: 0 }, air: { value: 0 },
    };
    this.body = this.role === 'scooter' ? buildScooter(K) : buildCar(K);
    this.lift = K.cab.lift || 0;
    this.scene.add(this.body);
    this.key = '';
  }

  /** forget accelerations after a teleport or when the view is switched on */
  reset() { this.h = null; this.head.set(0, 0, 0); this.acc = this.lat = 0; this.swing.fill(0); this.look.dragYaw = this.look.dragPitch = 0; this.first = true; }

  /**
   * move the driver's head and every instrument, then put the street camera at the driver's eye.
   * s: { p, car, camera, hemi, sun, sunDir, night, wet, blink, limit, shake, lamp: [x, z, k] | null, police: k, calm }
   */
  update(dt, s) {
    const { p, car, camera } = s, K = this.K, car4 = this.role === 'car';
    // what the head feels: braking pushes it forwards, corners push it outwards
    if (this.h == null) { this.h = p.h; this.v = p.vf; }
    const turn = Math.atan2(Math.sin(p.h - this.h), Math.cos(p.h - this.h)), k6 = 1 - Math.exp(-dt * 6), clamp = THREE.MathUtils.clamp;
    if (dt > 0) {
      this.acc += (clamp((p.vf - this.v) / dt, -30, 14) - this.acc) * k6;
      this.lat += (clamp(turn / dt * p.vf, -14, 14) - this.lat) * k6;
    }
    this.h = p.h; this.v = p.vf;
    const calm = s.calm ? 0 : 1, buzz = calm * Math.min(1, p.speed / 30), t = K.t.value += dt;
    this.head.set(-this.lat * 0.0045 * calm, Math.sin(t * 17) * 0.0012 * buzz + Math.sin(t * 7.3) * 0.002 * buzz, -this.acc * 0.0032 * calm);
    if (s.shake > 0 && calm) { this.head.x += (Math.random() - 0.5) * s.shake * 0.05; this.head.y += (Math.random() - 0.5) * s.shake * 0.06; }
    // look into the corner; dragging on the picture looks around, letting go looks ahead again
    const L = this.look, back = 1 - Math.exp(-dt * 5);
    if (!L.held) { L.dragYaw -= L.dragYaw * back; L.dragPitch -= L.dragPitch * back; }
    L.yaw += (p.steer * 0.2 * Math.min(1, 0.35 + p.speed / 9) - L.yaw) * (1 - Math.exp(-dt * 3.5));
    this.eye.copy(EYE[this.role]).add(this.head); this.eye.y += this.lift;
    this.e.set(PITCH[this.role] + this.acc * 0.0012 * calm + L.dragPitch, Math.PI + L.yaw + L.dragYaw, 0);
    this.q.setFromEuler(this.e);
    car.updateMatrixWorld();
    camera.position.copy(this.eye).applyMatrix4(car.matrixWorld);
    camera.quaternion.copy(car.quaternion).multiply(this.q);
    const tall = camera.aspect < 1 ? 1 : 0, fov = (car4 ? 60 : 62) + tall * 16 + Math.min(7, p.kmh * 0.045);
    if (Math.abs(camera.fov - fov) > 0.03) { camera.fov += (fov - camera.fov) * (this.first ? 1 : k6); camera.updateProjectionMatrix(); }
    this.first = false;
    // instruments
    const want = clamp(p.steer, -1.2, 1.2);
    if (K.wheel) K.wheel.rotation.z = -want * 1.9;
    if (K.bar) K.bar.rotation.y = want * 0.3;
    if (K.stalk) K.stalk.rotation.z += ((p.sigR ? 0.16 : p.sigL ? -0.16 : 0) - K.stalk.rotation.z) * Math.min(1, dt * 16);
    if (K.reverse) { const rev = p.vf < -0.3; K.reverse.visible = rev; K.nav.visible = !rev; }
    if (K.rec) K.rec.visible = t % 1.4 < 0.8;
    if (K.charm) { // two damped pendulums
      const w = this.swing, n = Math.min(dt, 0.033);
      w[1] += (-w[0] * 62 - w[1] * 1.9 + this.lat * 3.4) * n; w[0] = clamp(w[0] + w[1] * n, -0.9, 0.9);
      w[3] += (-w[2] * 62 - w[3] * 1.9 + this.acc * 2.6) * n; w[2] = clamp(w[2] + w[3] * n, -0.8, 0.8);
      K.charm.rotation.set(w[2], 0, w[0]);
    }
    // rain and wipers
    K.wet.value = s.wet; K.night.value = s.night; K.air.value = Math.min(1, p.speed / 20);
    if (K.wipers) {
      const on = s.wet > 0.25, u = t % WIPE;
      if (on || this.wipe > 0.02) this.wipe = 0.5 - 0.5 * Math.cos(u / WIPE * Math.PI * 2);
      if (!on && this.wipe < 0.05) this.wipe = 0;
      for (const w of K.wipers) w.rotation.z = -this.wipe * 1.75;
      K.rain.visible = s.wet > 0.02;
    }
    // light: the street's own, seen from inside the car
    const h = p.h, sd = s.sunDir, ch = Math.cos(h), sh = Math.sin(h);
    this.hemi.color.copy(s.hemi.color); this.hemi.groundColor.copy(s.hemi.groundColor); this.hemi.intensity = s.hemi.intensity * 0.92;
    this.sun.color.copy(s.sun.color); this.sun.intensity = s.sun.intensity * (car4 ? 0.62 : 1);
    this.sun.position.set(sd.x * ch - sd.z * sh, sd.y, sd.x * sh + sd.z * ch).multiplyScalar(4);
    this.glow.intensity = s.night * 0.16;
    if (s.police > 0) {
      const red = t % 0.5 < 0.25;
      this.street.color.setHex(red ? 0xff3030 : 0x3a6cff); this.street.position.set(red ? 0.8 : -0.8, 1.7, -1.4); this.street.intensity = s.police * 5;
    } else if (s.lamp) {
      const dx = s.lamp[0] - p.x, dz = s.lamp[1] - p.z;
      this.street.color.setHex(0xffc27a); this.street.position.set(clamp(dx * ch - dz * sh, -3, 3), 2.6, clamp(dx * sh + dz * ch, -4, 4)); this.street.intensity = s.lamp[2] * 6;
    } else this.street.intensity = 0;
    const dim = 1 - s.night * 0.55;
    for (const m of K.shade) m.color.setScalar(dim);
    K.accent.color.setHex(YELLOW).multiplyScalar(1 - s.night * 0.35);
    // redraw the cluster only when it reads differently
    const d = { kmh: Math.round(p.kmh), limit: s.limit || 50, gear: p.vf < -0.3 ? 'R' : p.kmh < 1 && p.handbrake ? 'P' : 'D', left: p.sigL && s.blink, right: p.sigR && s.blink, belt: car4 ? p.belt : p.helmet, lights: p.lights, dark: s.night > 0.35 || s.wet > 0.5, scooter: !car4 };
    const key = Object.values(d).join();
    if (key !== this.key) { this.key = key; drawGauge(this.g2, d); this.gTex.needsUpdate = true; }
  }

  /** street name along the top of the navigation screen */
  setStreet(name) {
    if (name === this.name) return;
    this.name = name; const g = this.s2;
    g.fillStyle = '#101014'; g.fillRect(0, 0, 432, 58); g.fillStyle = '#fff'; g.font = `800 35px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, 216, 31, 410); this.sTex.needsUpdate = true;
  }
  /** the map canvas was redrawn */
  mapChanged() { if (this.enabled) this.mapTex.needsUpdate = true; }

  /** what the mirrors show: the street behind, drawn small and not every frame */
  rearView(renderer, scene, car, every) {
    if (this.frames++ % every) return;
    const c = this.rearCam;
    c.position.set(0, 1.45 + this.lift, this.role === 'car' ? -2.35 : -0.9).applyMatrix4(car.matrixWorld);
    c.quaternion.copy(car.quaternion); c.rotateX(-0.045); c.updateMatrixWorld();
    const auto = renderer.shadowMap.autoUpdate, old = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c);
    renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = auto;
  }

  /** composer pass: draw the interior over the street */
  render(renderer, writeBuffer, readBuffer) {
    const from = this.from, c = this.cam;
    c.fov = from.fov; c.aspect = from.aspect; c.view = from.view; c.updateProjectionMatrix();
    c.position.copy(this.eye); c.quaternion.copy(this.q);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    renderer.render(this.scene, c);
    renderer.autoClear = auto;
  }
}
