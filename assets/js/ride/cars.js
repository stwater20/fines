// 夜騎車流。每款車只畫一次，車燈光暈、照地光和接地陰影共用另一批面片。
// 車頭朝 -Z；長寬、車燈距中線、尾燈高度、頭燈高度（公尺）。
import * as THREE from 'three';

const models = [
  [4.60, 1.84, .636, .86, .73], // 計程車
  [4.60, 1.84, .636, .86, .73],
  [4.45, 1.90, .686, .76, .65],
  [4.80, 1.94, .702, 1.03, .86],
  [6.60, 2.24, .805, .62, .75],
];
const MAX = 48;
const paints = [0xf4f7fc, 0x454e62, 0x235483, 0xab2330, 0xc4cdd9, 0x272836, 0x628683, 0xc8baa8].map(c => new THREE.Color(c));
const taxi = new THREE.Color(0xffbd0c), courier = new THREE.Color(0x06a6ab);
const INK = 0x131624, RUBBER = 0x0e1017, ALLOY = 0xa4aec0, WHITE = 0xffffff;
const PAINT = 1, GLASS = 2, LED = 3, TAIL = 4, STOP = 5, METAL = 6;

// 同一張貼圖容納車牌、車頂燈箱、車門字樣和貨運商標。空白處供純色面取樣。
function decals() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024);
  g.textBaseline = 'middle'; g.textAlign = 'center';
  function label(text, x, y, size, width, color) {
    g.fillStyle = color;
    g.font = `900 ${size}px Arial, "PingFang TC", sans-serif`;
    g.fillText(text, x, y, width);
  }
  // 16 組虛構車牌，依車號取樣
  for (let i = 0; i < 16; i++) {
    const x = i % 4 * 256, y = (i >> 2) * 96;
    g.fillStyle = '#e2ebea'; g.fillRect(x, y, 256, 96);
    g.strokeStyle = '#485264'; g.lineWidth = 4; g.strokeRect(x + 4, y + 4, 248, 88);
    label('SKY-' + (1203 + i * 443), x + 128, y + 55, 74, 228, '#121725');
    for (const h of [48, 208]) g.fillRect(x + h, y + 8, 8, 6);
  }
  g.fillStyle = '#fffdce'; g.fillRect(0, 416, 512, 148);
  label('TAXI', 256, 501, 166, 428, '#19181a');
  g.fillStyle = '#ffd030'; g.fillRect(0, 592, 512, 144);
  label('晴 空 車 隊', 256, 666, 108, 472, '#20202b');
  g.fillStyle = '#007079'; g.fillRect(0, 768, 1024, 256);
  g.fillStyle = '#ffc838';
  for (let x = 40; x < 180; x += 70) {
    g.beginPath(); g.moveTo(x, 196 + 768); g.lineTo(x + 64, 828); g.lineTo(x + 120, 828); g.lineTo(x + 56, 964); g.fill();
  }
  label('晴 空 宅 配', 630, 871, 142, 674, '#fff');
  label('SKYLINE   •   EXPRESS', 630, 970, 51, 660, '#fff');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

// 車漆、車窗和鋁圈反射上方的燈和天際線。每台車各自帶入車色、路燈強度與煞車狀態。
function bodyMaterial() {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, map: decals() });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute float kind;
      attribute vec3 paint;
      attribute vec3 state;
      attribute vec2 axle;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      if (axle.x > 0.) {
        float angle = instanceMatrix[3].z * sign(instanceMatrix[2].z) / axle.x;
        float c = cos(angle), s = sin(angle);
        transformed.yz = axle + mat2(c, s, -s, c) * (position.yz - axle);
      }
    `).replace('#include <color_vertex>', `
      #include <color_vertex>
      float lamp = state.x, brake = state.y;
      vec3 warm = vec3(1.0, .66, .38), sky = vec3(.45,.64,1.);
      vec3 n = mat3(instanceMatrix) * normal;
      vec3 view = normalize(cameraPosition - (instanceMatrix * vec4(position,1.)).xyz);
      float edge = pow(max(0.,1. - abs(dot(n,view))), 3.);
      float up = max(n.y, 0.);
      vec3 light = vec3(.18,.21,.31) + sky * (.28*up + .09*abs(n.x)) + warm * lamp * (.35 + .82*up);
      float strip = smoothstep(.3, .86, reflect(-view, n).y);
      light *= .45 + .55 * smoothstep(.16, .73, position.y);
      if (kind == 1.) {
        vColor *= paint * light + sky * (.11*edge + .07*strip) + warm * lamp * .15 * strip;
      } else if (kind == 2.) {
        float horizon = smoothstep(.08,.55,reflect(-view,n).y);
        vColor *= sky * (.012 + .09*edge + .045*strip) + warm * lamp * (.02 + .085*strip)
          + vec3(.096,.093,.155) * horizon * (1.-strip);
      } else if (kind == 4.) {
        vColor *= vec3(.95 + brake*1.8, .35 + brake*3., .35 + brake*2.);
      } else if (kind == 5.) {
        vColor *= .023 + brake;
      } else if (kind == 6.) {
        vColor *= light + sky * (.32*strip + .22*edge);
      } else if (kind == 0.) {
        vColor *= light;
      }
      if (uv.y > .625 && uv.x < .25) {
        vMapUv += vec2(mod(state.z, 4.) * .25, -floor(state.z * .25) * .09375);
      }
    `);
  };
  return mat;
}

// 一次建出所有面，沿著高度取截面，讓車頂、腰線與保桿有不同的收邊。
function body(type) {
  const positions = [], colors = [], kinds = [], uv = [], indices = [], axles = [];
  let axleY = 0, axleZ = 0;
  const tint = new THREE.Color();
  function quad(a, b, c, d, color, kind = 0, rect) {
    const i = kinds.length;
    positions.push(...a, ...b, ...c, ...d); kinds.push(kind, kind, kind, kind);
    tint.setHex(color);
    for (let n = 0; n < 4; n++) {
      colors.push(tint.r, tint.g, tint.b);
      axles.push(axleY, axleZ);
    }
    indices.push(i, i+1, i+2, i, i+2, i+3);
    if (rect) {
      const [x, y, w, h] = rect, l = (x+2)/1024, r = (x+w-2)/1024, t = 1-(y+2)/1024, f = 1-(y+h-2)/1024;
      uv.push(l,f, r,f, r,t, l,t);
    } else for (let n = 0; n < 4; n++) uv.push(.8, .46);
  }
  function face(x, y, z, w, h, color, kind, rect) {
    const l = x-w/2, r = x+w/2, b = y-h/2, t = y+h/2;
    quad([l,b,z], [r,b,z], [r,t,z], [l,t,z], color, kind, rect);
  }
  function side(x, y, z, w, h, color, kind, rect) {
    const l = z+Math.sign(x)*w/2, r = 2*z-l, b = y-h/2, t = y+h/2;
    quad([x,b,l], [x,b,r], [x,t,r], [x,t,l], color, kind, rect);
  }
  function box(x, y, z, w, h, d, color, kind) {
    const a = x-w/2, b = x+w/2, c = z-d/2, e = z+d/2, f = y+h/2;
    face(x,y,c,-w,h,color,kind); face(x,y,e,w,h,color,kind);
    side(a,y,z,d,h,color,kind); side(b,y,z,d,h,color,kind);
    quad([a,f,e],[b,f,e],[b,f,c],[a,f,c],color,kind);
    quad([a,y-h/2,c],[b,y-h/2,c],[b,y-h/2,e],[a,y-h/2,e],color,kind);
  }
  function shell(layers) {
    let prev;
    for (const [y, w, z0, z1, r, color, kind] of layers) {
      const k = r * .3;
      const ring = [[-w+r,z0],[w-r,z0],[w-k,z0+k],[w,z0+r],[w,z1-r],[w-k,z1-k],[w-r,z1],[-w+r,z1],[-w+k,z1-k],[-w,z1-r],[-w,z0+r],[-w+k,z0+k]].map(([x,z])=>[x,y,z]);
      if (prev) for (let i = 0; i < ring.length; i++) {
        const j = (i+1) % ring.length;
        quad(prev[i],ring[i],ring[j],prev[j],color,kind);
      }
      prev = ring;
    }
    const [, , , , , color, kind] = layers.at(-1);
    for (let j = 1; j < prev.length-1; j+=2) quad(prev[0],prev[j+2],prev[j+1],prev[j],color,kind);
  }
  const [length, width, lx, ty, hy] = models[type], w = width / 2, z = length / 2;
  const coupe = type === 2, suv = type === 3, truck = type === 4;
  if (truck) {
    // 貨廂門、絞鏈、雙門把、安全反光條和側邊防護架
    box(0,.51,0,1.74,.52,6.35,INK);
    box(0,1.98,1.04,width,2.22,4.4,0xdde7ec);
    for (const s of [-1,1]) {
      face(s*.545,1.98,3.25,1.06,2.13,0xa6b4bd);
      box(s*.19,2.0,3.272,.038,2.03,.036,ALLOY,METAL);
      box(s*.25,1.62,3.276,.22,.052,.045,INK);
      for (const y of [1.19,1.96,2.76]) box(s*.985,y,3.277,.21,.073,.043,ALLOY,METAL);
      face(s*.552,1.04,3.262,1,.078,0xf84121,LED);
      face(s*.946,3.014,3.26,.14,.046,0xff4423,TAIL);
      side(s*(w+.006),2.02,1.04,4.39,1.1,WHITE,0,[0,768,1024,256]);
      for (const y of [.41,.62]) box(s*1.03,y,-.15,.058,.078,2.13,ALLOY,METAL);
    }
    box(0,.53,3.236,2.19,.37,.12,0x414851);
    shell([[.25, .96,-3.24,-1.26,.1],[.85,1.03,-3.3,-1.26,.12,WHITE,PAINT],
      [1.54,1.01,-3.27,-1.26,.14,WHITE,PAINT],[2.45,.964,-3.02,-1.26,.15,WHITE,GLASS],
      [2.53,.95,-3.01,-1.26,.12,WHITE,PAINT],[2.99,.87,-2.1,-1.28,.12,0xe1e6ef]]);
  } else {
    const roof = suv ? 1.72 : coupe ? 1.31 : 1.49, belt = ty+.13, q = w-.061;
    const rear = suv ? z-.10 : coupe ? 1.85 : 1.77;
    const rz = suv ? 1.95 : coupe ? .87 : 1.02;
    shell([
      [.16,w-.11,-z+.19,z-.17,.29], [.26,w-.051,-z+.05,z-.044,.21,INK],
      [.39,w-.02,-z,z,.21,WHITE,PAINT], [hy-.13,w-.016,-z,z,.18,WHITE,PAINT],
      [hy+.08,w-.014,-z+.013,z-.021,.15,WHITE,PAINT], [ty+.048,w-.024,-z+.16,z-.022,.15,WHITE,PAINT],
      [belt,q,-1.15,rear,.17,WHITE,PAINT],
      [belt+.03,q-.008,-1.12,rear-.02,.17,INK],
      [roof-.113,q-.127,-.46,rz,.18,WHITE,GLASS], [roof-.048,q-.15,-.36,rz-.116,.21,WHITE,PAINT],
      [roof,q-.237,-.196,rz-.24,.21,WHITE,PAINT],
    ]);
    for (const s of [-1,1]) {
      // 車窗框柱、車門把手、側裙與後視鏡
      const xb = s*(q-.004), xt = s*(q-.13), yb = belt+.03, yt = roof-.107;
      for (const [a,b,d,col] of [[-.984,-.326,.053,WHITE],[.27,.28,.088,INK],[rear-.38,rz-.26,.239,WHITE]]) {
        const k = s*d/2;
        quad([xb,yb,a+k],[xb,yb,a-k],[xt,yt,b-k],[xt,yt,b+k],col,col === INK ? 0 : PAINT);
      }
      box(s*(w-.024),.24,0,.057,.101,2.34,INK);
      for (const i of (coupe ? [.32] : [.1,1.14])) box(s*(w-.02),ty-.04,i,.034,.035,.174,ALLOY,METAL);
      for (const i of (coupe ? [-.97,.55] : [-.97,.28,.97])) side(s*(w-.011),ty-.255,i,.009,.43,0x424653);
      if (type === 0) side(s*(w-.009),.639,-.446,.744,.21,WHITE,0,[0,592,512,144]);
    }
    if (type === 0) {
      shell([[roof-.017,.286,-.13,.15,.03],[roof+.025,.28,-.115,.133,.02,INK],
        [roof+.161,.225,-.074,.104,.016,0xfff483,LED]]);
      for (const s of [-1,1]) face(0,roof+.092,s*.132,.434*s,.125,WHITE,LED,[0,416,512,148]);
    } else if (suv) {
      for (const s of [-1,1]) box(s*.605,roof+.013,.618,.047,.052,1.75,ALLOY,METAL);
      box(0,roof-.085,rz,.75*width,.069,.31,WHITE,PAINT);
    }
    if (coupe) box(0,belt-.041,z-.083,1.64,.045,.149,INK);
    face(0,ty,z-.006,1.66,.156,0x231722);
    face(0,ty+.012,z+.002,.77,.02,coupe ? 0xff1524 : ALLOY,coupe ? TAIL : METAL);
    face(0,ty+.012,z+.008,.098,.059,ALLOY,METAL);
    face(0,.36,z+.002,1.39,.105,INK);
    face(0,roof-.122,rz+.055,.426,.032,0xff3630,STOP);
    for (const s of [-1,1]) {
      face(s*.586,.36,z+.005,.213,.065,ALLOY,METAL);
      face(s*.586,.36,z+.01,.19,.046,INK);
      face(s*(w-.204),.478,z+.005,.15,.03,0xce1b22,LED);
    }
  }
  // 水箱護罩、燈具與車牌
  face(0,hy-.045,-z-.005,-.804,.212,INK);
  for (let n = 0; n < 3; n++) face(0,hy-n*.051,-z-.012,-.748,.013,ALLOY,METAL);
  const py = truck ? .57 : coupe ? .543 : .631;
  face(0,py,z+.014,.484,.19,INK);
  face(0,py,z+.018,.446,.167,WHITE,LED,[0,0,256,96]);
  face(0,.433,-z-.011,-.433,.163,WHITE,LED,[0,0,256,96]);
  for (const s of [-1,1]) {
    const x = s*lx;
    box(s*(w+.024),truck?1.89:ty+.195,truck?-2.87:-.893,.238,.097,.169,INK);
    face(x,hy,-z-.015,-.393,.15,INK);
    face(x,hy+.02,-z-.019,-.351,.062,0xe5f6ff,LED);
    face(x+s*.094,hy-.018,-z-.022,-.108,.092,WHITE,LED);
    face(x,ty,z+.005,.433,.163,0x570c19,LED);
    for (const h of [-.034,.04]) face(x,ty+h,z+.008,.405,.033,0xff403d,TAIL);
    face(x+s*.169,ty,z+.009,.056,.12,0xff4742,TAIL);
    face(x,ty,z+.011,.285,.036,0xffc6a5,STOP);
    side(s*(w-.012),ty,z-.235,.192,.041,0xff382c,TAIL);
    // 胎肩、煞車碟和雙色鋁圈
    const r = truck ? .407 : suv ? .368 : .336;
    for (const hub of [z-(truck ? 1.45 : .93),-z+(truck ? .86 : .88)]) {
      axleY = r; axleZ = hub;
      const point = (radius, depth, a) => [s*(w+depth),r+Math.sin(a)*radius,hub+Math.cos(a)*radius];
      const n = 16, step = -s*2*Math.PI/n;
      for (let j = 0; j < n; j++) {
        const a = j*step, b = a+step;
        quad(point(r,-.206,a),point(r,-.206,b),point(r,-.003,b),point(r,-.003,a),RUBBER);
        quad(point(r,-.003,a),point(r,-.003,b),point(.68*r,.003,b),point(.68*r,.003,a),RUBBER);
        quad(point(.68*r,.003,a),point(.68*r,.003,b),point(.595*r,.006,b),point(.595*r,.006,a),ALLOY,METAL);
        quad(point(.595*r,.006,a),point(.595*r,.006,b),point(.168*r,.011,b),point(.168*r,.011,a),j%2 ? 0x343742 : ALLOY,j%2 ? 0 : METAL);
        quad(point(.168*r,.011,a),point(.168*r,.011,b),point(0,.018,b),point(0,.018,a),0x686e7d,METAL);
      }
    }
    axleY = axleZ = 0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  for (const [name, data, stride] of [['position',positions,3],['color',colors,3],['kind',kinds,1],['uv',uv,2],['axle',axles,2]]) {
    geo.setAttribute(name, new THREE.Float32BufferAttribute(data, stride));
  }
  geo.computeVertexNormals();
  return geo;
}

// 同一批光暈含陰影。預乘混合讓 alpha = 0 的燈光只增亮，黑色陰影則壓暗地面。
function pools() {
  const pos = [], index = [];
  // x、y 為單位方形，z 用來選擇貼地陰影、煞車反光、頭燈照地和前後光暈。
  for (const kind of [0,-1,1,-2,2,-3,3,-4,4]) {
    const n = pos.length / 3;
    pos.push(-1,-1,kind, 1,-1,kind, 1,1,kind, -1,1,kind);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec3 size;
      attribute vec3 lamp;
      varying vec2 coord;
      varying vec4 strength;
      void main() {
        float kind = abs(position.z), l = size.x, w = size.y, x = sign(position.z)*size.z;
        float u = position.x, v = position.y, brake = lamp.z;
        vec3 p;
        coord = position.xy;
        if (kind < .5) {
          p = vec3(u*w*1.53, .046, v*l*1.22);
          strength = vec4(0.,0.,0.,.93);
        } else if (kind < 1.5) {
          p = vec3(x+u*.62,.052,l+.52+v*(1.9+brake*1.15));
          strength = vec4(vec3(1.,.036,.009)*(.13+brake*.54),0.);
        } else if (kind < 2.5) {
          p = vec3(x+u*1.63,.044,-l-3.+v*5.);
          strength = vec4(.14,.17,.21,0.);
        } else if (kind < 3.5) {
          p = vec3(x+u*1.12,lamp.x+v*.76,l+.078);
          strength = vec4(vec3(1.,.025,.011)*(.79+brake*1.55),0.);
        } else {
          p = vec3(x+u*1.36,lamp.y+v*.93,-l-.075);
          strength = vec4(.92,1.12,1.38,0.);
        }
        if (kind > 2.5) {
          vec3 view = normalize(cameraPosition - instanceMatrix[3].xyz);
          float facing = dot(view, instanceMatrix[2].xyz) * sign(p.z);
          strength *= smoothstep(.05,.65,facing);
        }
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec2 coord;
      varying vec4 strength;
      void main() {
        float r = dot(coord,coord);
        float fall = strength.a > .0
          ? 1. - smoothstep(.16, 1., dot(coord*coord,coord*coord))
          : pow(max(0.,1. - sqrt(r)), 3.);
        #ifdef FOG_EXP2
          fall *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        #endif
        gl_FragColor = strength;
        #include <colorspace_fragment>
        gl_FragColor *= fall;
      }`,
  });
  mat.forceSinglePass = true;
  return [geo, mat];
}

export function createFleet(scene) {
  const dynamic = () => new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  function batch(geo, mat, a, b) {
    const first = dynamic(), second = dynamic();
    geo.setAttribute(a, first); geo.setAttribute(b, second);
    const mesh = new THREE.InstancedMesh(geo, mat, MAX);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.matrixAutoUpdate = mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return { mesh, first, second };
  }
  const material = bodyMaterial();
  const cars = models.map((_, n) => batch(body(n), material, 'paint', 'state'));
  const glow = batch(...pools(), 'size', 'lamp');
  const batches = [...cars, glow], frame = new THREE.Object3D();
  return {
    update(traffic) {
      for (const {mesh} of batches) mesh.count = 0;
      for (const car of traffic) {
        if (glow.mesh.count >= MAX) break;
        const {x,y,z,type,yaw,pitch,lamp} = car, brake = car.brake ? 1 : 0, id = Math.abs(car.id);
        const [l,w,lx,ty,hy] = models[type];
        frame.position.set(x,y,z);
        frame.rotation.set(pitch,yaw,0,'YXZ');
        frame.updateMatrix();
        const group = cars[type], i = group.mesh.count++, j = glow.mesh.count++;
        group.mesh.setMatrixAt(i,frame.matrix); glow.mesh.setMatrixAt(j,frame.matrix);
        const c = type === 0 ? taxi : type === 4 ? courier : paints[id % paints.length];
        group.first.setXYZ(i,c.r,c.g,c.b);
        group.second.setXYZ(i,lamp,brake,id % 16);
        glow.first.setXYZ(j,l/2,w/2,lx);
        glow.second.setXYZ(j,ty,hy,brake);
      }
      for (const {mesh,first,second} of batches) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = first.needsUpdate = second.needsUpdate = true;
      }
    },
  };
}
