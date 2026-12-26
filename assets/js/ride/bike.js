// 「晴空號」駕駛座。單位公尺，原點在把手中央，-Z 朝前，+X 是右手邊。
// 每個會動的零件各自合併幾何，街燈、車漆、皮革與金屬共用一次著色。
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { offset } from './road.js';

const PI = Math.PI, v = (x, y, z) => new T.Vector3(x, y, z);
function group(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// 漫反射色、鏡面強度、光澤、皮紋
const black = [0x11141d, .12, .55], iron = [0x262834, .35, .82], silver = [0x848c9a, .85, .94],
  alloy = [0x454d5f, .55, .77], brass = [0xc5823d, .46, .8], red = [0xce0c26, .44, .94],
  mint = [0x28d3c4, .18, .73], ivory = [0xe2dcca, .34, .8], leather = [0x161723, .09, .42, 1],
  padding = [0x262636, .16, .52, 1], seam = [0x7a7d85, .07, .2];

function finish() {
  return new T.ShaderMaterial({
    uniforms: { lamp: { value: .5 }, phase: { value: 0 } },
    vertexShader: `
      attribute vec3 pigment, coat;
      varying vec3 n, p, base, surface;
      void main() {
        p = (modelMatrix * vec4(position, 1.)).xyz;
        n = mat3(modelMatrix) * normal;
        base = pigment; surface = coat;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform float lamp, phase;
      varying vec3 n, p, base, surface;
      void main() {
        vec3 N = normalize(n), V = normalize(cameraPosition - p);
        vec3 R = reflect(-V, N);
        float facing = clamp(dot(N,V), 0., 1.);
        float rim = pow(1. - facing, 3.);
        float gloss = surface.y;
        vec3 amber = vec3(1., .57, .24), blue = vec3(.29, .59, 1.);
        vec3 L = normalize(vec3(.42, 1., phase));
        float street = lamp * max(0., dot(N,L));
        // 上方的冷天光與路燈，右側淡藍霓虹和左側的紅色尾燈。
        vec3 light = vec3(.26, .30, .51) * (.62 + .44*N.y) + amber * (.18 + street);
        float spec = max(0., dot(L,R));
        vec3 env = amber * (lamp * (2.4 * pow(spec, 10.+gloss*90.) + .27*pow(spec, 5.)));
        env += amber * (.15 + lamp) * pow(max(0., dot(R, normalize(vec3(-.34,.53,-.74+.17*phase)))), 32.);
        env += blue * pow(max(0., dot(R, vec3(.93,.24,.28))), 8.+gloss*14.);
        env += vec3(.87,.17,.15) * pow(max(0., dot(R, vec3(-.96,.25,.12))), 16.);
        // 路邊的燈帶在不同曲面的反射。
        float strip = abs(R.y - .15 - .13*R.x);
        env += vec3(.66,.81,1.) * (.05 + .8*gloss) * (1. - smoothstep(.0, .31-.27*gloss, strip));
        env += vec3(.25,.79,.87) * pow(max(0., dot(R, vec3(-.45,.78,-.43))), 20.);
        env += vec3(.41,.53,.78) * (.17 + .18*R.y);
        vec3 color = base * light + env * (surface.x * .48 + .36*rim);
        color *= .56 + .44*smoothstep(-.17, .015, p.y + abs(p.x)*.30);
        if (surface.z > .0) {
          vec2 q = fract(gl_FragCoord.xy * vec2(.1031,.1733));
          q += dot(q.xy, q.yx+33.33);
          color *= .84 + .32*fract((q.x+q.y)*q.x);
        }
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`
  });
}

class Batch {
  constructor(node, material) {
    this.node = node; this.material = material;
    this.position = []; this.normal = []; this.pigment = []; this.coat = []; this.index = [];
  }
  part(geo, [hex, spec, gloss, grain = 0], pos, rot, scale) {
    if (scale) geo.scale(...scale);
    if (rot) geo.applyQuaternion(rot.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot)));
    if (pos) geo.translate(...pos);
    const { position, normal } = geo.attributes, start = this.position.length / 3;
    const col = new T.Color(hex);
    for (let i = 0; i < position.count; i++) {
      this.position.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.pigment.push(col.r, col.g, col.b);
      this.coat.push(spec, gloss, grain);
    }
    for (let i = 0, count = geo.index?.count ?? position.count; i < count; i++) this.index.push(start + (geo.index ? geo.index.getX(i) : i));
  }
  box(mat, pos, size, r = .003, rot) {
    this.part(new RoundedBoxGeometry(...size, 1, r), mat, pos, rot);
  }
  oval(mat, pos, scale, rot) {
    this.part(new T.SphereGeometry(1, 16, 10), mat, pos, rot, scale);
  }
  rod(mat, a, b, r, end = r, n = 12) {
    const A = v(...a), B = v(...b), center = A.clone().lerp(B, .5);
    const q = new T.Quaternion().setFromUnitVectors(v(0, 1, 0), B.clone().sub(A).normalize());
    this.part(new T.CylinderGeometry(end, r, A.distanceTo(B), n), mat, center.toArray(), q);
  }
  tube(mat, pts, r) {
    const curve = new T.CatmullRomCurve3(pts.map(p => v(...p)));
    this.part(new T.TubeGeometry(curve, pts.length * 3, r, 7), mat);
  }
  bake() {
    const geo = new T.BufferGeometry();
    for (const attr of ['position', 'normal', 'pigment', 'coat']) geo.setAttribute(attr, new T.Float32BufferAttribute(this[attr], 3));
    geo.setIndex(this.index);
    this.node.add(new T.Mesh(geo, this.material));
  }
}

// 油箱、烤漆中線和嵌入式加油蓋
function tank(parent, metal) {
  const b = new Batch(parent, metal);
  // 共用曲面參數，讓雙色拉線沿著油箱隆起。
  const point = (u, angle) => [
    Math.sin(angle) * .196 * Math.sin(u * PI),
    -.209 + .138 * Math.cos(angle) * Math.sin(u * PI),
    .208 - .265 * Math.cos(u * PI),
  ];
  function panel(mat, a, z, segments) {
    const positions = [], indices = [];
    for (let i = 0; i <= 32; i++) for (let j = 0; j <= segments; j++) {
      positions.push(...point(i / 32, a + (z - a) * j / segments));
      if (i && j) {
        const k = positions.length / 3 - 1, h = k - segments - 1;
        indices.push(h - 1, k - 1, k, h - 1, k, h);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices); geo.computeVertexNormals();
    b.part(geo, mat);
  }
  panel(red, -.37, .37, 14);
  for (const d of [-1, 1]) for (const [mat, l, r, n] of [[ivory, .37, .412, 1], [red, .412, .44, 1], [black, .44, .545, 2], [red, .545, PI / 2, 20]]) {
    panel(mat, d > 0 ? l : -r, d > 0 ? r : -l, n);
  }
  b.bake();
  const cap = group(parent, 0, -.074, .141);
  cap.rotation.x = -.133;
  const c = new Batch(cap, metal);
  for (const [mat, y, r] of [[black, .004, .059], [silver, .006, .055], [iron, .007, .043], [alloy, .008, .033]]) {
    c.rod(mat, [0, -.008, 0], [0, y, 0], r, r, 56);
  }
  for (let i = 0; i < 8; i++) {
    const a = PI / 4 * i, x = .049 * Math.cos(a), z = .049 * Math.sin(a);
    c.rod(black, [x, .006, z], [x, .007, z], .0032, .0032, 6);
  }
  c.box(silver, [0, .009, -.022], [.033, .008, .012]);
  c.box(black, [0, .009, .001], [.022, .006, .023]);
  c.box(silver, [0, .012, .002], [.016, .004, .019]);
  c.bake();
}

function mirror(parent, d, rear, metal) {
  const pivot = group(parent, d * .267, .033, -.01);
  const stem = new Batch(pivot, metal);
  stem.rod(iron, [0, 0, 0], [0, .025, 0], .013, .009);
  stem.tube(iron, [[0, .02, 0], [d * .014, .063, 0], [d * .067, .086, -.048], [d * .18, .166, -.072]], .0065);
  stem.rod(silver, [0, .026, 0], [d * .002, .034, 0], .009, .008);
  stem.bake();
  const glass = group(pivot, d * .192, .13, -.019);
  glass.rotation.set(-.28, -d * .39, d * .055, 'YXZ');
  const shape = new T.Shape();
  shape.moveTo(-.107, -.012);
  shape.quadraticCurveTo(-.107, .039, -.061, .05);
  shape.quadraticCurveTo(.007, .067, .074, .061);
  shape.quadraticCurveTo(.117, .058, .102, -.012);
  shape.quadraticCurveTo(.091, -.061, .05, -.061);
  shape.quadraticCurveTo(-.017, -.06, -.079, -.046);
  shape.quadraticCurveTo(-.107, -.04, -.107, -.012);
  if (d < 0) for (const c of shape.curves) for (const k of ['v0', 'v1', 'v2']) if (c[k]) c[k].x *= -1;
  const shell = new Batch(glass, metal);
  for (const [mat, z, r] of [[iron, -.032, .011], [alloy, -.012, .006], [black, -.005, .004]]) {
    const geo = new T.ExtrudeGeometry(shape, { depth: .005, bevelSegments: 3, bevelSize: r, bevelThickness: r, curveSegments: 6 });
    shell.part(geo, mat, [0, 0, z]);
  }
  shell.bake();
  const face = new T.ShapeGeometry(shape, 9);
  const { position, uv } = face.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, .5 - d * .225 - position.getX(i) * 2.42, .5 + position.getY(i) * 7.7);
  const pane = new T.Mesh(face, new T.MeshBasicMaterial({ map: rear, color: 0xe8faff }));
  pane.position.z = .005;
  glass.add(pane);
  return { pivot, glass, d };
}

// 把手、三角台、油管、前煞車總泵與開關
function controls(bar, d, metal, b) {
  b.tube(iron, [[0, -.012, .012], [d * .108, -.012, .012], [d * .224, .027, .014], [d * .264, .026, .019], [d * .443, .021, .051]], .016);
  b.tube(black, [[d * .26, .04, .018], [d * .222, .028, -.06], [d * .158, .03, -.14], [d * .13, -.04, -.14]], .004);
  b.tube(black, [[d * .306, .032, .01], [d * .24, -.014, -.022], [d * .143, -.047, -.03], [d * .061, -.062, .02]], .005);
  b.rod(black, [d * .306, .026, .025], [d * .457, .02, .056], .022, .023);
  for (const [x, r, mat] of [[.236,.022,alloy], [.245,.023,black], [.254,.022,brass], [.316,.025,iron], [.433,.023,silver], [.443,.024,iron], [.453,.023,iron]]) {
    const z = .018 + (x - .245)*.2;
    b.rod(mat, [d*x, .024, z], [d*(x+.009), .024, z+.002], r, r);
  }
  b.box(black, [d*.286, .026, .025], [.054, .064, .062], .012);
  b.box(d > 0 ? red : alloy, [d*.286, .043, .057], [.029, .021, .014], .004);
  b.box(mint, [d*.28, .024, .059], [.018, .003, .004]);
  b.rod(brass, [d*.286,.008,.054], [d*.286,.008,.064], .008);
  if (d > 0) {
    b.rod(iron, [.23, .035, -.003], [.23,.078,-.007],.021,.023);
    b.rod(brass, [.23,.078,-.007], [.23,.093,-.007],.022);
    b.rod(black, [.23,.093,-.007], [.23,.103,-.007],.025);
  } else {
    b.box(iron, [-.226,.048,.012], [.052,.052,.031],.006);
    b.box(mint, [-.226,.051,.029], [.024,.006,.003]);
  }
  b.box(iron, [d*.052, -.008, .016], [.038,.046,.064],.007);
  b.rod(black, [d*.098, -.17, .016], [d*.098,-.045,.016], .028,.032);
  b.rod(alloy, [d*.098,-.049,.016], [d*.098,-.023,.016], .028,.028);
  b.rod(brass, [d*.098,-.028,.016], [d*.098,-.018,.016], .021,.021,6);
  for (const z of [-.006,.038]) {
    b.rod(silver, [d*.052, .012, z], [d*.052, .019, z], .006);
    b.rod(black, [d*.052, .018, z], [d*.052, .02, z], .003,.003,6);
  }
  const lever = group(bar, d*.264,.038,-.001);
  const handle = new Batch(lever, metal);
  handle.tube(silver, [[0,0,0], [d*.025,.015,-.036], [d*.117,.016,-.028], [d*.18,.008,-.012]], .006);
  handle.oval(alloy,[d*.18,.008,-.012],[.01,.01,.01]);
  handle.bake();
  return lever;
}

// 手套以握把為旋轉中心。每根指頭包住握把，指背、關節護殼與手腕分層。
function rider(bar, d, metal, s) {
  const wrist = group(bar, d*.374,.024,.038);
  const g = new Batch(wrist, metal);
  g.oval(leather, [0,.016,.033], [.064,.037,.077]);
  g.oval(leather, [-d*.046,-.006,.026], [.022,.023,.05], [0,-d*.33,0]);
  g.oval(padding, [0,.032,.047], [.061,.021,.042], [.14,0,0]);
  for (let i = 0; i < 4; i++) {
    const x = d * (.031*i-.046), y = -.003 * Math.abs(i-1.2);
    g.oval(leather, [x,y+.018,-.002], [.0165,.027,.044], [.25,0,0]);
    g.oval(padding, [x,y+.028,-.019], [.015,.013,.019], [.37,0,0]);
    g.box(iron, [x,y+.041,-.019], [.022,.013,.023], .005, [.35,0,0]);
    g.oval(black, [x,y+.047,.019], [.019,.018,.029], [-.06,0,0]);
    g.box(iron, [x,y+.055,.013], [.027,.029,.044], .009, [.05,0,0]);
    g.box(alloy, [x,y+.069,.022], [.017,.003,.003],.001);
  }
  for (const z of [.042,.046]) g.tube(seam, [[-d*.054,.041,z],[0,.054,z+.007],[d*.052,.043,z]], .0009);
  for (const [mat,z,r] of [[leather,.075,.05], [padding,.084,.052], [iron,.089,.053], [mint,.101,.052], [leather,.106,.055]]) {
    g.rod(mat, [d*.009,.002,z], [d*.015,-.002,z+.019], r, r+.002, 22);
  }
  g.box(iron, [d*.015,.048,.098], [.055,.015,.034],.005, [.17,d*.27,0]);
  g.box(mint, [d*.015,.056,.1], [.029,.002,.006],.001,[.17,d*.27,0]);
  g.bake();

  // 從手腕到護肘逐漸變寬，袖套做出反光滾邊與接縫。
  const pt = t => [d*(.391+t*.48), .024-t*.38, .126+t];
  const rings = [[-.018,.054,leather],[0,.053,leather],[.024,.058,padding],[.029,.059,mint],[.035,.06,black],[.043,.062,padding],[.053,.062,leather],[.065,.062,padding],[.074,.069,leather],[.1,.067,leather],[.117,.073,padding],[.123,.073,leather],[.154,.076,leather],[.254,.097,leather],[.268,.098,padding],[.48,.119,leather]];
  for (let i = 1; i < rings.length; i++) {
    const [t,r,mat] = rings[i], [u,q] = rings[i-1];
    s.rod(mat, pt(u), pt(t), q, r, 24);
  }
  for (const [x,r,mat] of [[-.026,.0016,seam],[-.021,.0013,seam],[.027,.003,iron],[.035,.002,mint]]) {
    const pts = rings.slice(9).map(([t,r])=> {
      const [a,b,c] = pt(t);
      return [a + d*x, b + Math.sqrt(r*r - x*x)*.95, c + r*.32 - x*.48];
    });
    s.tube(mat, pts, r);
  }
  return wrist;
}

// 黃銅鈴和兩條流蘇，以轉向的側向加速度帶動擺動。
function bell(parent, metal) {
  const pivot = group(parent,-.211,.028,.03);
  const b = new Batch(pivot, metal);
  b.tube(red, [[-.012,0,0],[0,-.041,.017],[.008,.004,0]], .002);
  b.oval(brass,[0,-.059,.019],[.023,.021,.023]);
  b.rod(brass,[0,-.065,.019],[0,-.073,.019],.023,.026);
  b.oval(iron,[0,-.074,.019],[.007,.008,.007]);
  for (const d of [-1,1]) {
    b.rod(mint,[0,-.079,.019],[d*.007,-.095,.024],.004);
    b.rod(red,[d*.007,-.095,.024],[d*.012,-.128,.026],.006,.009);
    b.rod(brass,[d*.007,-.095,.024],[d*.007,-.099,.024],.007);
  }
  b.bake();
  return pivot;
}

function display(node, geo, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  node.add(new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex })));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  return { ctx, tex };
}
function text(g, str, x, y, px, color, w = 400) {
  g.font = 'bold ' + px + 'px Arial, "PingFang TC", sans-serif'; g.fillStyle = color;
  g.fillText(str, x, y, w);
}
function circle(g, x, y, radius, color) {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, radius, 0, PI*2); g.fill();
}
const teal = '#33ffdc', warn = '#ff5748';
function drawTach(g, state) {
  const speed = Math.round(state.kmh), a0 = .76 * PI, sweep = 1.48 * PI;
  const rpm = Math.min(1, (state.rpm ?? 1350) / 11000);
  g.save(); g.translate(192,192);
  g.fillStyle='#080e1b'; g.fillRect(-192,-192,384,384);
  const arc = (start,end,r,w,color) => {
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.arc(0,0,r,a0+sweep*start,a0+sweep*end); g.stroke();
  };
  arc(0,1,178,16,'#203040');
  arc(9/11,1,178,16,'#7f1d29');
  arc(0,rpm,178,16,rpm > 9/11 ? warn : teal);
  for (let i = 0; i <= 55; i++) {
    const a = a0 + sweep*i/55, x = Math.cos(a), y = Math.sin(a);
    const c = i >= 45 ? warn : '#daf7ff', major = i%5 === 0, r = major ? 137 : 150;
    g.strokeStyle = c; g.lineWidth = major ? 5 : 2;
    g.beginPath(); g.moveTo(r*x,r*y); g.lineTo(164*x,164*y); g.stroke();
    if (major) text(g, i/5, 119*x,119*y,22,c);
  }
  g.save(); g.rotate(a0+sweep*rpm);
  g.fillStyle = '#ff763e'; g.beginPath();
  g.moveTo(98,-9); g.lineTo(187,0); g.lineTo(98,9); g.fill(); g.restore();
  text(g, speed, 0, -4, 112, state.kmh > state.limit+.5 ? warn : '#f6feff', 182);
  text(g, 'km/h', 0, 61, 26, '#c7d4ea');
  text(g, 'G' + (state.gear ?? 1), -45, 124, 38, '#fff');
  text(g, state.cruise ? 'ACC' : 'MAN', 36, 124, 27, state.cruise ? teal : '#ffd17e');
  for (const d of [-1,1]) text(g, d > 0 ? '▶' : '◀', d * 44, -69, 35, state.signal === d ? teal : '#25414a');
  g.restore();
}

function drawRoute(g, state) {
  g.fillStyle = '#111d34'; g.fillRect(0,0,600,300);
  // 地圖永遠朝前，減去此處的道路切線，把下一段彎道投影到畫面上。
  const s = state.s, x = offset(s), slope = (offset(s+1) - offset(s-1)) / 2;
  g.save();
  g.beginPath(); g.rect(0,0,258,300); g.clip();
  g.translate(129,216);
  g.save(); g.rotate(.28);
  g.strokeStyle = '#233453'; g.lineWidth = 5;
  for (let i = -6; i <= 6; i++) {
    const b = 52*i;
    g.beginPath(); g.moveTo(b,-320); g.lineTo(b,320);
    g.moveTo(-320,b+s%52); g.lineTo(320,b+s%52); g.stroke();
  }
  g.restore();
  const route = new Path2D();
  for (let t = -100; t <= 250; t+=8) {
    const xx = offset(s+t) - x - slope*t;
    route.lineTo(xx*1.4, -t);
  }
  for (const [color,w] of [['#060d18',34], ['#e1fbff',22], ['#0099ea',16]]) {
    g.lineWidth = w; g.strokeStyle = color; g.stroke(route);
  }
  g.fillStyle = teal; g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0,-42); g.lineTo(26,18); g.lineTo(0,9); g.lineTo(-26,18); g.closePath();
  g.stroke(); g.fill();
  g.restore();
  circle(g, 63, 63, 49, '#fc4039'); circle(g, 63, 63, 38, '#fff');
  text(g, state.limit, 63, 66, 46, '#081124');
  g.fillStyle = state.turn ? '#ffc15a' : teal; g.fillRect(258,0,342,132);
  text(g, ['↖','↑','↗'][state.turn+1],310,65,90,'#05191f');
  text(g, Math.ceil(state.nextDist) + ' m',467,70,67,'#05191f',219);
  text(g, state.next, 428,186,49,'#fff',314);
  text(g, '剩餘 ' + (state.remaining / 1000).toFixed(2) + ' km',428,255,34,'#9fbde1');
  for (let n = 0; n < 3; n++) {
    g.fillStyle = n === state.lane ? '#fff' : '#617898';
    g.fillRect(44 + 60*n, 264, 50, 11);
  }
}

function instruments(bar, metal) {
  const pod = group(bar, -.111,.063,-.054);
  pod.rotation.set(-.49,.11,0,'YXZ');
  const bezel = new Batch(pod, metal);
  bezel.rod(iron,[0,0,-.07],[0,0,-.005],.076,.091,48);
  bezel.rod(silver,[0,0,-.008],[0,0,-.003],.091,.09,48);
  bezel.rod(black,[0,0,-.004],[0,0,-.001],.087,.087,48);
  bezel.part(new T.TorusGeometry(.084,.0026,8,56),alloy);
  bezel.bake();
  const dial = display(pod,new T.CircleGeometry(.082,64),384,384);
  const phone = group(bar, .105,.064,-.054);
  phone.rotation.set(-.48,-.12,0,'YXZ');
  const mount = new Batch(phone, metal);
  mount.box(iron,[0,0,-.015],[.236,.131,.024],.011);
  mount.box(alloy,[0,0,-.006],[.235,.129,.009],.004);
  mount.box(black,[0,0,-.005],[.233,.127,.009],.004);
  mount.rod(iron,[0,-.041,-.038],[0,-.107,-.02],.026,.016);
  for (const d of [-1,1]) {
    mount.box(iron,[d*.117,0,-.01],[.009,.05,.027]);
    mount.box(black,[0,d*.066,-.019],[.056,.008,.036]);
  }
  mount.bake();
  const nav = display(phone,new T.PlaneGeometry(.218,.109),600,300);
  let lastDial, lastMap;
  return state => {
    const key = [Math.round(state.kmh),Math.round(state.rpm / 100),state.signal,state.gear,state.cruise,state.kmh > state.limit+.5].join();
    if (key !== lastDial) {
      lastDial = key; drawTach(dial.ctx,state); dial.tex.needsUpdate = true;
    }
    const mapKey = [Math.ceil(state.nextDist),state.lane,state.limit,state.next].join();
    if (mapKey !== lastMap) {
      lastMap = mapKey; drawRoute(nav.ctx,state); nav.tex.needsUpdate = true;
    }
  };
}

export function createBike(rearTexture) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(52,1,.05,3);
  const metal = finish(), frame = group(scene), bar = group(frame);
  tank(frame,metal);
  const fork = new Batch(bar,metal);
  fork.box(iron,[0,-.054,.015],[.247,.035,.077],.016);
  fork.rod(alloy,[0,-.044,.049],[0,-.026,.049],.024,.024,6);
  fork.rod(black,[0,-.027,.049],[0,-.023,.049],.016,.016,12);
  fork.rod(iron,[0,-.055,.014],[0,-.142,.023],.055,.076,18);
  for (const side of [-1,1]) {
    for (const y of [-.087,-.099]) fork.rod(alloy,[side*.098,y,.016],[side*.098,y+.004,.016],.029,.029);
    fork.tube(black, [[side*.14,-.018,.014],[side*.16,-.05,.034],[side*.11,-.075,.043],[side*.043,-.105,.058]],.006);
  }
  const mirrors = [], levers = [];
  let hand;
  for (const d of [-1,1]) {
    mirrors.push(mirror(bar,d,rearTexture,metal));
    levers.push(controls(bar,d,metal,fork));
    const glove = rider(bar,d,metal,fork);
    if (d > 0) hand = glove;
  }
  fork.bake();
  const charm = bell(bar,metal), draw = instruments(bar,metal);
  let swing = 0, speed = 0;
  function update(state,dt,aspect) {
    const { steer, lean, lamp, time, kmh, brake, throttle, calm } = state;
    const narrow = T.MathUtils.clamp((1.22 - aspect) / .75,0,1);
    if (camera.aspect !== aspect || !camera.position.z) {
      camera.fov = 52 + narrow * 16;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      // 直式螢幕縮短鏡臂、抬高鏡面，讓路面與儀表都能入鏡。
      for (const { pivot, glass, d } of mirrors) {
        pivot.rotation.set(-.64*narrow, 0, d*narrow*1.17);
        glass.rotation.set(-.28, -d*.39, d*.055, 'YXZ');
        glass.quaternion.premultiply(pivot.quaternion.clone().invert());
        glass.position.y = .13 + narrow*.067;
      }
    }
    const vibration = calm ? 0 : Math.sin(time*49)*.0008 + Math.sin(time*16)*kmh*.000012;
    camera.position.set(calm ? 0 : lean*.036, .5 + vibration, .80 + (calm ? 0 : (throttle - brake)*.014));
    camera.rotation.x = -.323 + narrow*.105;
    frame.rotation.z = calm ? 0 : -.29*lean;
    bar.rotation.y = -.13*steer;
    hand.rotation.x = -.19*throttle;
    levers[1].rotation.y = -.16*brake;
    levers[0].rotation.y = .11*brake;
    const step = Math.min(dt,.04);
    speed += (-swing*64 - speed*4 + lean*39 + steer*18)*step;
    swing += speed*step;
    charm.rotation.set(calm ? 0 : (throttle-brake)*.22,0,calm ? 0 : swing);
    metal.uniforms.lamp.value = lamp;
    metal.uniforms.phase.value = Math.sin((state.s-16)*PI/16);
    draw(state);
  }
  return { scene, camera, update };
}
