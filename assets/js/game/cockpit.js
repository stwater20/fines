// 駕駛座視角：車內（方向盤、儀表、導航螢幕、三面後視鏡、雨刷）和機車龍頭。
// 車內是另一個小場景，用自己的鏡頭疊在街景上畫，所以貼近鏡頭的方向盤不會被裁掉，也不影響遠處標線的深度精度。
// 座標和車子相同：+z 往前、+x 是駕駛的左手邊、y = 0 是路面。
import * as THREE from 'three';
import { bonnet, crashPad, pillar, steeringWheel, wingMirror } from './cockpit-sedan.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { canvasTex, FONT } from './toon.js';
import { part, polished, enamel, leather, createFinish, lightFinish, bake, rounded, slab, beam, oval, pipe, glassOf } from './cockpit-trim.js';

const PADTOP = leather(0x191a20), TRIM = polished(0x717780), SOFT = leather(0x25262c), INK = 0x090b0f, ROOF = leather(0x303138), ACCENT = 0x82c6d4;
const HOOD = { mikan: 0xff9a2e, sky: 0x19aefa, taxi: 0xffc21a, pickup: 0x2f74c8, garbage: 0xffc93a, camper: 0x35b7a6, itasha: 0xffffff, gold: 0xf2b632 };
/** the tall cabs sit higher; the garbage truck is a cab-over, so there is no bonnet to see */
const CAB = { garbage: { lift: 0.62, bonnet: false }, pickup: { lift: 0.12, bonnet: false }, camper: { lift: 0.2, bonnet: false } };
const EYE = { car: new THREE.Vector3(0.36, 1.43, -0.12), scooter: new THREE.Vector3(0, 1.72, -0.2) };
const PITCH = { car: -0.105, scooter: -0.182 };
const WIPE = 1.5; // seconds per wiper stroke, up and back

/* ------------------------------------------------------------------ little builders */
const flat = (color) => new THREE.MeshBasicMaterial({ color });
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
        vec2 f = fract(g) - 0.5 - (vec2(a, b) - 0.5) * 0.5; float R = 0.055 + s * 0.145, r = length(f * vec2(1.0, 0.86)) / R;
        float on = (1.0 - smoothstep(0.86, 1.0, r)) * step(s * 1.25, dry) * step(0.35, b);
        float rim = smoothstep(0.45, 1.0, r), glint = 1.0 - smoothstep(0.1, 0.42, length(f / R - vec2(-0.25, 0.35)));
        return vec4(mix(vec3(0.86, 0.92, 0.97), vec3(0.28, 0.36, 0.46), rim * 0.8) * mix(1.0, 0.42, night) + glint * mix(0.7, 0.5, night), on * (0.08 + rim * 0.16 + glint * 0.39));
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
  const bg = g.createLinearGradient(0,0,0,G_H);
  bg.addColorStop(0,'#080d13'); bg.addColorStop(.56,'#101b26'); bg.addColorStop(.59,'#0c141d'); bg.addColorStop(1,'#03060a');
  g.fillStyle = bg; g.fillRect(0,0,G_W,G_H);
  const cx = G_W/2, cy = 145, over = d.kmh > d.limit + 3;
  const start = Math.PI*.80, sweep = Math.PI*1.40, angle = v => start+sweep*Math.min(v/160,1);
  const arc = (end,width,color) => {
    g.lineWidth = width; g.strokeStyle = color;
    g.beginPath(); g.arc(cx,cy,123,start,angle(end)); g.stroke();
  };
  arc(160,7,'#2f3d4c'); arc(d.kmh,8,over ? '#ff5249' : '#70d6ec');
  const needle = angle(d.kmh);
  g.save();
  g.translate(cx,cy); g.rotate(needle);
  g.fillStyle = over ? '#ff4740' : '#f48e54'; g.beginPath(); g.moveTo(92,-6); g.lineTo(131,0); g.lineTo(92,6); g.fill();
  g.restore();
  for (let v=0;v<=160;v+=5) {
    const a = angle(v), x = Math.cos(a), y = Math.sin(a), major = !(v%20);
    const r = major ? 98 : 107;
    g.strokeStyle = major ? '#b8d9ed' : '#63849c'; g.lineWidth = major ? 4 : 2;
    g.beginPath(); g.moveTo(cx+x*r,cy+y*r); g.lineTo(cx+x*114,cy+y*114); g.stroke();
  }
  const a = angle(d.limit);
  g.fillStyle = '#ffc940'; g.beginPath(); g.arc(cx+123*Math.cos(a),cy+123*Math.sin(a),7,0,7); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = over ? '#ff756e' : '#f9fdff'; g.font = 'bold 111px Arial,sans-serif'; g.fillText(d.kmh,cx,cy-12,178);
  g.fillStyle = '#b8cbdc'; g.font = 'bold 28px Arial,sans-serif'; g.fillText('km/h',cx,cy+44);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(505,113,50,0,7); g.fill();
  g.strokeStyle = '#e72b35'; g.lineWidth = 12; g.beginPath(); g.arc(505,113,44,0,7); g.stroke();
  g.fillStyle = '#111'; g.font = 'bold ' + (d.limit>99 ? 38 : 49) + 'px Arial,sans-serif'; g.fillText(d.limit,505,115);
  g.fillStyle = '#6b7885'; g.font = 'bold 19px Arial,sans-serif'; g.fillText('G E A R',130,74);
  g.font = 'bold 68px Arial,sans-serif'; g.fillStyle = d.gear === 'R' ? '#ff8178' : '#f4f7ff'; g.fillText(d.gear,130,126);
  for (const x of [84,463]) {
    g.fillStyle = '#283d4c'; g.fillRect(x,169,95,2);
  }
  // indicators
  const arrow = (x, s, on) => { g.fillStyle = on ? '#3dff9a' : '#262b37'; g.beginPath(); g.moveTo(x - s * 24, 32); g.lineTo(x, 12); g.lineTo(x, 24); g.lineTo(x + s * 20, 24); g.lineTo(x + s * 20, 40); g.lineTo(x, 40); g.lineTo(x, 52); g.fill(); };
  arrow(196, 1, d.left); arrow(444, -1, d.right);
  // tell-tales
  g.font = `800 25px ${FONT}`;
  const lamp = (x, text, color) => {
    g.fillStyle = color;
    g.fillText(text, x, 197);
    g.beginPath(); g.arc(x - 49,195,5,0,7); g.fill();
  };
  lamp(124, d.scooter ? '安全帽' : '安全帶', d.belt ? '#687686' : '#ff6554');
  lamp(512, '頭燈', d.lights ? '#5bffc0' : d.dark ? '#ffb02e' : '#687686');
}

/* ------------------------------------------------------------------ interiors */
function buildCar(K) {
  const g = new THREE.Group();
  const pad = PADTOP, soft = SOFT, trim = TRIM, ink = INK, roof = ROOF;
  // dashboard: padded top, light band, lower panel
  crashPad(g);
  across(g, [[0.662, 1.032], [0.655, 0.985], [0.7, 0.93], [0.9, 0.93], [0.9, 1.032]], -0.98, 0.98, trim);
  across(g, [[0.7, 0.93], [0.76, 0.55], [1.1, 0.4], [1.1, 0.93]], -0.98, 0.98, soft);
  rounded(g, 1.96, .042, .025, .01, polished(0x1c2330), 0, 1.010, .648);
  slab(g, 1.96, .0023, .006, K.accent, 0, 1.034, .638);

  for (const x of [-.64,.36]) {
    rounded(g, .36,.021,.058,.008, ink, x,1.102,.984);
    for (const z of [.969,.982,.995]) slab(g,.32,.002,.004,soft,x,1.113,z);
  }
  // instrument hood and cluster
  const hood = new THREE.Group();
  hood.position.set(.36,1.09,.64); hood.rotation.x = .27; g.add(hood);
  rounded(hood, .43,.202,.10,.04,pad,0,0,.029);
  rounded(hood, .411,.179,.029,.013,trim,0,0,-.023);
  rounded(hood, .407,.175,.027,.012,ink,0,0,-.026);
  screen(hood,.383,.153,K.gauge,0,0,-.04);
  // centre screen: navigation, or the rear camera while reversing
  const nav = new THREE.Group(); g.add(nav);
  nav.position.set(-.038,1.116,.628); nav.rotation.set(.22,-.37,0,'YXZ');
  rounded(nav,.297,.207,.033,.015,trim,0,0,.002);
  rounded(nav,.292,.202,.028,.013,ink,0,0,-.006);
  K.nav = screen(nav, .27,.176,K.map,0,0,-.021);
  const street = part(K.nav, new THREE.PlaneGeometry(0.27, 0.036), new THREE.MeshBasicMaterial({ map: K.street }), 0, 0.07, 0.001); void street;
  const back = glassOf(0.27, 0.176, 0.22, 0.78, 0, 1, K.rear); back.rotation.y = Math.PI; back.position.z = -0.001; K.nav.parent.add(back); K.reverse = back;
  const guide = part(back, new THREE.PlaneGeometry(0.27, 0.176), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(270, 176, (c) => {
    c.lineWidth = 5; c.lineJoin = 'round';
    for (const [y, w, col] of [[172, 104, '#ff4a40'], [132, 82, '#ffe11a'], [100, 64, '#3dff9a']]) { c.strokeStyle = col; c.beginPath(); c.moveTo(135 - w, y); c.lineTo(135 - w + 14, y - 26); c.moveTo(135 + w, y); c.lineTo(135 + w - 14, y - 26); c.moveTo(135 - w, y); c.lineTo(135 - w + 30, y); c.moveTo(135 + w, y); c.lineTo(135 + w - 30, y); c.stroke(); }
    c.fillStyle = '#000b'; c.fillRect(0, 0, 270, 30); c.fillStyle = '#fff'; c.font = `800 18px ${FONT}`; c.textAlign = 'center'; c.fillText('倒車影像', 135, 21);
  }) })); guide.position.z = 0.001;
  // vents, glovebox, console
  for (const x of [0.766, -.321, -.79]) {
    rounded(g, .21, .056, .025, .01, trim, x, .997, .645);
    rounded(g, .203, .051, .018, .008, ink, x,.997,.636);
    for (const y of [.98,.991,1.002,1.013]) {
      slab(g,.19,.003,.018,0x202329,x,y,.62).rotation.x = .18;
      slab(g,.19,.001,.002,0x67707b,x,y+.002,.611);
    }
    rounded(g,.039,.01,.012,.004,trim,x,.997,.607);
    for (let i=-4; i<=4; i++) slab(g,.001,.006,.002,0x202329,x+i*.003,.997,.601);
  }
  slab(g, 0.5, 0.17, 0.02, 0x303746, -0.6, 0.82, 0.705).rotation.x = -0.16;
  slab(g, 0.3, 0.3, 0.9, soft, 0, 0.55, 0.3); part(g, new THREE.SphereGeometry(0.035, 14, 10), ink, 0, 0.84, 0.22); slab(g, 0.02, 0.14, 0.02, trim, 0, 0.77, 0.24);
  // the lucky green snack every engineer in Taiwan puts on a machine, drawn as our own bag
  const snack = screen(g, 0.094, 0.118, new THREE.MeshBasicMaterial({ map: canvasTex(192, 248, (c) => {
    c.fillStyle = '#17a34a'; c.fillRect(0, 0, 192, 248); c.fillStyle = '#0d7a35'; for (let k = 0; k < 12; k++) { c.fillRect(k * 16, 0, 8, 14); c.fillRect(k * 16, 234, 8, 14); }
    c.fillStyle = '#ffe11a'; c.beginPath(); c.arc(96, 104, 66, 0, 7); c.fill(); c.fillStyle = '#d8232a'; c.font = `900 58px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('平安', 96, 107);
    c.fillStyle = '#fff'; c.font = `800 27px ${FONT}`; c.fillText('一路順行', 96, 204);
  }), side: THREE.DoubleSide }), -0.762, 1.149, 0.838, 0.22, -0.42); K.shade.push(snack.material);
  // body: bonnet, wings, doors, pillars, roof
  if (K.cab.bonnet !== false) bonnet(g,K.paint);
  slab(g, 1.9, 0.02, 0.14, ink, 0, 1.035, 1.2);
  for (const s of [-1, 1]) {
    slab(g, 0.1, 0.56, 2.3, soft, s * 0.98, 0.78, -0.05); slab(g, 0.14, 0.035, 2.3, pad, s * 0.965, 1.065, -0.05); slab(g, 0.09, 0.05, 0.5, trim, s * 0.9, 0.9, 0.12);
    pillar(g,s);
    beam(g, [s * 0.98, 1.04, -0.42], [s * 0.86, 1.8, -0.46], 0.16, 0.06, roof);
    beam(g, [s * 0.85, 1.79, 0.4], [s * 0.86, 1.79, -1.2], 0.06, 0.07, roof);

    const m = new THREE.Group(); m.position.set(s * 1.145, 1.19, s > 0 ? .902 : .98); // door mirror turned to the driver
    m.rotation.y = s > 0 ? 0.36 : -0.52; g.add(m);
    beam(g, [s*.945,1.11,.94], [s*1.10,1.155,m.position.z+.06],.066,.039,ink);
    wingMirror(m,s,K);
    // front seats
    slab(g, 0.5, 0.16, 0.5, soft, s * 0.42, 0.66, -0.1); if (s < 0) { slab(g, 0.5, 0.62, 0.14, soft, s * 0.42, 1.0, -0.42).rotation.x = -0.14; slab(g, 0.27, 0.17, 0.1, soft, s * 0.42, 1.41, -0.49); }
  }
  slab(g, 1.72, 0.05, 1.6, roof, 0, 1.815, -0.42);
  slab(g, 1.72, 0.05, 0.12, roof, 0, 1.79, 0.4);
  slab(g, 0.42, 0.012, 0.17, trim, 0.4, 1.775, 0.28); slab(g, 0.42, 0.012, 0.17, trim, -0.42, 1.775, 0.28);
  // windscreen, rain and wipers share one tilted frame: x across the car, y up the glass
  const glass = new THREE.Group(); glass.position.set(0, 1.055, 1.17); glass.rotation.x = -Math.atan2(0.8, 0.75); g.add(glass);
  // Windshield edge tint. Leave the road itself fully clear.
  for (const top of [false, true]) {
    const tint = canvasTex(768,112,c => {
      const grad = c.createLinearGradient(0,top ? 0 : 112,0,top ? 112 : 0);
      grad.addColorStop(0,top ? '#05234480' : '#0b1b3170');
      grad.addColorStop(.45,top ? '#10365338' : '#20344d18');
      grad.addColorStop(1,'#11254000');
      c.fillStyle = grad; c.fillRect(0,0,768,112);
      if (top) {
        // 黑色陶瓷點狀邊框，向內逐漸淡出。
        for (let j=0;j<6;j++) {
          c.fillStyle = 'rgba(8,16,24,' + (.86-.13*j) + ')';
          for (let x=j%2*2;x<768;x+=4) {
            c.beginPath(); c.arc(x,j*4+3,1.8-j*.2,0,Math.PI*2); c.fill();
          }
        }
      } else {
        c.strokeStyle = 'rgba(196,216,255,.074)';
        c.lineWidth = 3;
        for (const y of [58,65,72]) {
          c.beginPath(); c.moveTo(32,y+17); c.quadraticCurveTo(340,y-22,746,y+14); c.stroke();
        }
      }
    });
    const pane = new THREE.MeshBasicMaterial({map:tint,transparent:true,depthWrite:false});
    screen(glass,top ? 1.76 : 1.9,top ? .27 : .16,pane,0,top ? .945 : .08,.001);
  }
  const rain = rainGlass(1.8, 1.08, K); rain.position.set(0, 0.54, 0); glass.add(rain); K.rain = rain;
  K.wipers = PIVOTS.map(([x, y]) => {
    const w = new THREE.Group(); w.position.set(x, y, 0.012);
    rounded(w,BLADE,.011,.013,.004,ink,-BLADE/2,0,0);
    pipe(w, [[0,0,.012],[-.125,.012,.02],[-.245,.018,.025],[-.36,0,.006]],.006,pad);
    rounded(w,.084,.017,.018,.005,ink,-.335,.005,.013);
    glass.add(w); return w;
  });
  // rear-view mirror, dashcam and the charm hanging from it
  const assembly = K.assembly = new THREE.Group();
  assembly.position.set(.088,1.595,.492); g.add(assembly);
  const mir = new THREE.Group(); mir.rotation.set(-0.1, -0.36, 0, 'YXZ'); assembly.add(mir);
  rounded(mir,.298,.094,.044,.018,ink,0,0,.023);
  rounded(mir,.048,.01,.019,.005,soft,0,-.048,.014);
  slab(mir,.005,.002,.002,K.accent,0,-.048,.004);
  oval(mir,ink,0,.035,.048,.031,.022,.022);
  rounded(mir,.285,.083,.017,.008,polished(0x606873),0,0,.008);
  const face = glassOf(0.28, 0.078, 0.2, 0.8, 0.2, 0.72, K.rear, .009); face.rotation.y = Math.PI; face.position.z = -.001; mir.add(face);
  beam(assembly,[0,.027,.027],[0,.401,-.118],.015,.016,ink);
  beam(assembly,[0,.068,.019],[0,.121,-.009],.032,.025,pad);
  slab(g, 0.075, 0.05, 0.06, ink, -0.24, 1.72, 0.52); K.rec = slab(g, 0.012, 0.012, 0.004, flat(0xff3b30), -0.222, 1.725, 0.488);
  const charm = new THREE.Group(); charm.position.set(0,-.047,-.011); charm.scale.setScalar(.62); assembly.add(charm); K.charm = charm;
  pipe(charm, [[-.012,.004,0],[0,-.062,0],[.012,.004,0]],.00135,0x692821);
  oval(charm, polished(0xffbd42),0,-.059,0,.006,.007,.006);
  const omamori = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canvasTex(96, 144, (c) => {
    const cloth = c.createLinearGradient(0,0,96,0);
    cloth.addColorStop(0,'#480d0a'); cloth.addColorStop(.44,'#a63122'); cloth.addColorStop(1,'#500813');
    c.fillStyle = cloth; c.fillRect(0,0,96,144);
    c.strokeStyle = '#ddb487'; c.lineWidth = 3; c.setLineDash([4,3]); c.strokeRect(7,7,82,130);
    c.fillStyle = '#fcd395'; c.font = `600 35px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('平', 48, 52); c.fillText('安', 48, 97);
  }) }); K.shade.push(omamori);
  rounded(charm,.042,.063,.009,.004,leather(0x750f10),0,-.088,.005).rotation.y = -.4;
  screen(charm,.04,.06,omamori,.001,-.088,-.001,0,-.4);
  oval(charm, polished(0xffb338),0,-.121,0,.006,.007,.006);
  for (let i=-2;i<=2;i++) {
    part(charm,new THREE.CylinderGeometry(.0015,.0022,.025,6),i%2 ? 0x831f1b : 0xbb4f30,i*.0028,-.139,0).rotation.z = i*.083;
  }
  // Flat-bottom three-spoke wheel, stitched rim, floating hub and controls.
  const col = new THREE.Group(); col.position.set(.36,1.085,.405); col.rotation.x = .35; g.add(col);
  K.wheel = steeringWheel(col);
  const stalk = new THREE.Group(); stalk.position.z = .07; col.add(stalk); K.stalk = stalk;
  for (const s of [-1,1]) {
    const host = s > 0 ? stalk : col, z = s > 0 ? 0 : .07;
    rounded(host,.17,.018,.017,.007,ink,s*.13,.018,z);
    rounded(host,.053,.028,.028,.011,soft,s*.217,.018,z);
    for (const x of [.203,.211,.23]) slab(host,.002,.029,.024,trim,s*x,.018,z);
  }
  part(col, new THREE.CylinderGeometry(.045,.06,.24,16), ink,0,-.02,.15).rotation.x = Math.PI/2;
  g.position.y = K.cab.lift || 0;
  return g;
}

function buildScooter(K) {
  const g = new THREE.Group(), bar = new THREE.Group();
  bar.position.set(0,1.225,.5); g.add(bar); K.bar = bar;
  // 踏板車前盾、車殼、錶框。儀表與導航共用汽車的即時資料。
  across(g, [[.62,1.12],[.8,.8],[.86,.45],[.74,.45],[.55,1.08]],-.24,.24,K.paint);
  oval(g,INK,0,1.11,.515,.203,.194,.12);
  oval(bar,K.paint,0,.052,.041,.263,.134,.174);
  oval(bar,polished(0x172439),0,.053,.012,.254,.125,.16);
  const panel = new THREE.Group(); bar.add(panel);
  panel.rotation.x = .53; panel.position.set(0,.126,-.069);
  rounded(panel,.425,.145,.089,.037,K.paint,0,0,.014);
  rounded(panel,.41,.137,.042,.019,TRIM,0,0,-.023);
  rounded(panel,.405,.131,.036,.016,INK,0,0,-.029);
  screen(panel,.235,.094,K.gauge,.077,0,-.048);
  const map = screen(panel,.147,.096,K.map,-.119,0,-.048);
  part(map,new THREE.PlaneGeometry(.147,.024),new THREE.MeshBasicMaterial({ map: K.street }),0,.036,.001);
  rounded(panel,.002,.094,.002,.001,TRIM,-.046,0,-.048);
  for (const x of [-.14,0,.14]) {
    rounded(panel,.046,.005,.003,.001,SOFT,x,-.056,-.047);
    slab(panel,.017,.002,.002,K.accent,x,-.056,-.049);
  }
  // 導流罩上緣及點火鎖
  const visor = part(bar,new THREE.CylinderGeometry(.205,.23,.138,28,1,true,-1,2),new THREE.MeshBasicMaterial({
    color: 0x45657b, transparent: true, opacity: .26, side: THREE.DoubleSide, depthWrite: false,
  }),0,.15,.032); visor.rotation.x = .35;
  pipe(bar,Array.from({length:9},(_,i) => [.205*Math.sin(i/4-1),.215-.07*Math.cos(i/4-1),.055+.193*Math.cos(i/4-1)]),.002,TRIM);
  for (const [r,z,mat] of [[.042,-.132,INK],[.036,-.14,TRIM],[.029,-.146,polished(0x191f2d)]]) {
    part(bar,new THREE.CylinderGeometry(r,r,.014,32),mat,0,.032,z).rotation.x = -1.15;
  }
  rounded(bar,.027,.006,.008,.002,TRIM,0,.036,-.155);
  K.mirrors = [];
  K.levers = [];
  for (const s of [-1,1]) {
    // 把手、開關、煞車線
    pipe(bar,[[s*.143,.037,.044],[s*.221,.093,-.007],[s*.282,.107,-.015],[s*.456,.106,-.072]],.017,polished(0x292d35));
    pipe(bar,[[s*.16,.084,.061],[s*.199,.137,.055],[s*.244,.153,.02],[s*.279,.122,-.009]],.004,INK);
    rounded(bar,.069,.076,.074,.014,INK,s*.273,.109,-.031);
    rounded(bar,.029,.021,.016,.005,polished(s>0 ? 0xc9d1dd : 0xd52536),s*.272,.127,-.07);
    rounded(bar,.019,.009,.008,.003,TRIM,s*.271,.098,-.07);
    const grip = part(bar,new THREE.CylinderGeometry(.021,.022,.162,16),INK,s*.382,.108,-.052);
    grip.rotation.set(0,s*.3,Math.PI/2);
    for (const [x,r,mat] of [[.313,.026,TRIM],[.444,.026,TRIM],[.457,.025,INK]]) {
      const end = part(bar,new THREE.CylinderGeometry(r,r,.014,16),mat,s*x,.108,.064-.30*x);
      end.rotation.copy(grip.rotation);
    }
    const lever = new THREE.Group();
    lever.position.set(s*.265,.131,.006); bar.add(lever); K.levers.push(lever);
    pipe(lever,[[0,0,0],[s*.04,.022,.035],[s*.157,.02,.013],[s*.18,.016,.012]],.0065,TRIM);
    oval(lever,TRIM,s*.18,.016,.012,.01,.01,.01);
    // 可內收的後視鏡
    const mount = new THREE.Group(); mount.position.set(s*.242,.121,.002); bar.add(mount);
    pipe(mount,[[0,0,0],[s*.016,.071,.01],[s*.086,.112,.036],[s*.155,.163,.057]],.007,polished(0x222732));
    part(mount,new THREE.CylinderGeometry(.011,.016,.021,10),TRIM,0,.014,0);
    const mirror = new THREE.Group(); mirror.position.set(s*.18,.167,.009); mount.add(mirror);
    wingMirror(mirror,s,K,true);
    K.mirrors.push({mount,mirror,s});
    // 四指蜷入握把，護指與袖口各自分層。右手跟著油門轉。
    const hand = new THREE.Group(); hand.position.set(s*.373,.108,-.05); bar.add(hand);
    if (s < 0) K.throttle = hand;
    oval(hand,leather(0x151a21),0,.017,-.032,.062,.039,.077);
    oval(hand,leather(0x252c39),-s*.052,-.003,-.019,.021,.022,.049).rotation.y = s*.33;
    for (let i=0;i<4;i++) {
      const x = s*(i*.031-.046), y = -.004*Math.abs(i-1.2);
      oval(hand,INK,x,y+.023,0,.016,.027,.045).rotation.x = -.2;
      rounded(hand,.03,.029,.046,.012,0x20242c,x,y+.05,-.013);
      rounded(hand,.023,.022,.034,.009,polished(0x272e39),x,y+.058,-.012);
      rounded(hand,.016,.002,.004,.001,TRIM,x,y+.069,-.02);
    }
    for (const z of [-.048,-.052]) pipe(hand,[[-.052,.042,z],[0,.056,z-.004],[.052,.042,z]],.0009,0x7c7d88);
    for (const [r,z,mat] of [[.052,-.075,0x151a21],[.057,-.089,SOFT],[.055,-.105,K.paint]]) {
      part(hand,new THREE.CylinderGeometry(r,r,.022,24),mat,s*.011,.004,z).rotation.x = Math.PI/2;
    }
    rounded(hand,.045,.014,.028,.005,polished(0x161b27),s*.012,.056,-.098);
    const sleeve = new THREE.Group(); sleeve.position.set(s*.391,.11,-.136);
    sleeve.rotation.set(-.35,-s*.32,0,'YXZ'); bar.add(sleeve);
    for (const [r,q,z,len,mat] of [[.05,.067,.056,.116,leather(0x111521)],[.067,.07,.113,.021,SOFT],[.069,.07,.13,.015,K.paint],[.071,.115,.34,.41,leather(0x1b2230)]]) {
      part(sleeve,new THREE.CylinderGeometry(r,q,len,24),mat,0,0,-z).rotation.x = Math.PI/2;
    }
    for (const x of [-.019,-.014]) pipe(sleeve,[[x,.069,-.145],[x,.081,-.263],[x,.11,-.52]],.0014,0x677181);
  }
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
    this.glow = new THREE.PointLight(0xa1ecff, 0, 1.6, 1.4); this.glow.position.set(0.36, 1.2, 0.45); // instruments at night
    this.street = new THREE.PointLight(0xffc27a, 0, 6, 1.2);                                          // lamps and police lights going by
    this.scene.add(this.hemi, this.sun, this.sun.target, this.glow, this.street);
    this.rt = new THREE.WebGLRenderTarget(640, 200, { type: THREE.UnsignedByteType, samples: 0 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.finish = createFinish(this.rt.texture);
    this.rearCam = new THREE.PerspectiveCamera(27, 3.2, 0.3, 2200);
    const gc = document.createElement('canvas'); gc.width = G_W; gc.height = G_H;
    this.g2 = gc.getContext('2d'); this.gTex = new THREE.CanvasTexture(gc); this.gTex.colorSpace = THREE.SRGBColorSpace; this.gTex.anisotropy = 4;
    this.mapTex = new THREE.CanvasTexture(mapCanvas); this.mapTex.colorSpace = THREE.SRGBColorSpace;
    this.mapTex.repeat.set(1, 0.652); this.mapTex.offset.set(0, 0.174); // the map is square, the screen is wide
    const sc = document.createElement('canvas'); sc.width = 432; sc.height = 58;
    this.s2 = sc.getContext('2d'); this.sTex = new THREE.CanvasTexture(sc); this.sTex.colorSpace = THREE.SRGBColorSpace; this.setStreet('');
    this.look = { yaw: 0, pitch: 0, dragYaw: 0, dragPitch: 0, held: false };
    this.qMount = new THREE.Quaternion();
    this.eye = EYE[role].clone(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.head = new THREE.Vector3(); this.acc = 0; this.lat = 0; this.v = 0; this.h = null; this.swing = [0, 0, 0, 0];
    this.wipe = 0; this.frames = 0; this.key = '';
  }

  /** build the interior for a car skin (or the scooter) */
  fit(id, color) {
    if (this.body) {
      this.scene.remove(this.body);
      this.body.traverse(o => {
        o.geometry?.dispose();
        const m = o.material;
        if (!m || m.vertexColors) return;
        if (m.map && ![this.gTex, this.sTex, this.mapTex, this.rt.texture].includes(m.map)) m.map.dispose();
        m.dispose();
      });
    }
    const paint = enamel(this.role === 'scooter' ? 0x165783 : HOOD[id] ?? color ?? 0xff4238);
    const K = this.K = {
      paint, street: this.sTex, accent: flat(ACCENT), cab: CAB[id] || {}, shade: [],
      gauge: new THREE.MeshBasicMaterial({ map: this.gTex }), map: new THREE.MeshBasicMaterial({ map: this.mapTex }), rear: new THREE.MeshBasicMaterial({ map: this.rt.texture }),
      t: { value: 0 }, wet: { value: 0 }, night: { value: 0 }, air: { value: 0 },
    };
    this.body = this.role === 'scooter' ? buildScooter(K) : buildCar(K);
    this.lift = K.cab.lift || 0;
    this.scene.add(bake(this.body, this.finish));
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
    if (K.wheel) {
      K.wheel.rotation.z = -want * .53;
      const narrow = clamp((1.17-camera.aspect)/.70, 0, 1);
      K.assembly.position.set(.088+.186*narrow,1.595+.018*narrow - .03*clamp((.79-camera.aspect)/.28, 0, 1),.492);
      K.assembly.scale.setScalar(1-.4*narrow);
    }
    if (K.bar) {
      K.bar.rotation.y = want * .18;
      const narrow = clamp((1.2 - camera.aspect)/.73, 0, 1);
      for (const {mount,mirror,s} of K.mirrors) {
        mount.rotation.set(.46*narrow,0,s*1.04*narrow);
        mirror.rotation.set(.22,s*.32,-s*.045,'YXZ');
        mirror.quaternion.premultiply(this.qMount.copy(mount.quaternion).invert());
        mirror.position.y = .167 + narrow*.042;
      }
      K.throttle.rotation.x = clamp(this.acc*.025,-.07,.21);
      const brake = p.handbrake ? 1 : clamp(-this.acc*.12,0,1);
      K.levers[0].rotation.y = -.15*brake;
      K.levers[1].rotation.y = .15*brake;
    }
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
    this.glow.position.set(car4 ? .36 : 0, (car4 ? 1.38 : 1.49) + this.lift, .31);
    this.glow.intensity = s.night * .056;
    if (s.police > 0) {
      const red = t % 0.5 < 0.25;
      this.street.color.setHex(red ? 0xff3030 : 0x3a6cff); this.street.position.set(red ? 0.8 : -0.8, 1.7, -1.4); this.street.intensity = s.police * 5;
    } else if (s.lamp) {
      const dx = s.lamp[0] - p.x, dz = s.lamp[1] - p.z;
      this.street.color.setHex(0xffc27a); this.street.position.set(clamp(dx * ch - dz * sh, -3, 3), 2.6, clamp(dx * sh + dz * ch, -4, 4)); this.street.intensity = s.lamp[2] * 6;
    } else this.street.intensity = 0;
    lightFinish(this, s.night, s.wet);
    K.rear.color.setRGB(.91,.96,.98);
    K.map.color.setScalar(1-s.night*.31);
    const dim = 1 - s.night * 0.55;
    for (const m of K.shade) m.color.setScalar(dim);
    K.accent.color.setHex(ACCENT).multiplyScalar(.21 + s.night * .49);
    // redraw the cluster only when it reads differently
    const d = { kmh: Math.round(p.kmh), limit: s.limit || 50, gear: p.vf < -0.3 ? 'R' : p.kmh < 1 && p.handbrake ? 'P' : 'D', left: p.sigL && s.blink, right: p.sigR && s.blink, belt: car4 ? p.belt : p.helmet, lights: p.lights, dark: s.night > 0.35 || s.wet > 0.5, scooter: !car4 };
    const key = Object.values(d).join();
    if (key !== this.key) { this.key = key; drawGauge(this.g2, d); this.gTex.needsUpdate = true; }
  }

  /** street name along the top of the navigation screen */
  setStreet(name) {
    if (name === this.name) return;
    this.name = name; const g = this.s2;
    g.fillStyle = '#101820'; g.fillRect(0,0,432,58);
    g.fillStyle = '#a1c7d6'; g.beginPath(); g.moveTo(34,9); g.lineTo(50,47); g.lineTo(34,39); g.lineTo(18,47); g.fill();
    for (let i=0;i<4;i++) g.fillRect(372+i*11,36-i*7,7,8+i*7);
    g.fillStyle = '#fff'; g.font = '800 36px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name,216,31,302); this.sTex.needsUpdate = true;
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
