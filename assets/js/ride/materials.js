import * as T from 'three';
import { GATES, END, random } from './road.js';

function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function noiseMap() {
  const r = random(128899);
  const t = texture(512, 512, c => {
    const im = c.createImageData(512, 512);
    for (let i = 0; i < im.data.length; i += 4) {
      im.data[i] = r() * 256;
      im.data[i + 1] = r() * 256;
      im.data[i + 2] = r() * 256;
      im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  });
  t.colorSpace = T.NoColorSpace;
  return t;
}

export function sky(noise) {
  const mesh = new T.Mesh(new T.SphereGeometry(760, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { noiseTex: { value: noise } },
    vertexShader: `
      varying vec3 v;
      void main(){
        v = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 v;
      uniform sampler2D noiseTex;
      float n(vec2 a){
        vec2 i=floor(a), f=fract(a);
        return texture2D(noiseTex, (i+.5+f*f*(3.-2.*f))/512.).r;
      }
      void main(){
        vec3 d=normalize(v);
        float y=max(0.,d.y);
        vec3 col=mix(vec3(.59,.399,.525),vec3(.158,.217,.41),smoothstep(-.04,.22,y));
        col=mix(col, vec3(.023,.041,.129),smoothstep(.07,.59,y));
        vec2 p=d.xz*vec2(5.,2.6)/(.18+y);
        float cloud=n(p)*.46+n(p*2.1)*.26+n(p*4.2)*.15+n(p*8.4)*.09+n(p*17.)*.04;
        float star=texture2D(noiseTex, d.xy*.88).g;
        col+=smoothstep(.92,1.,star)*smoothstep(.08,.46,y)*.78;
        float moon=length(d-normalize(vec3(.397,.323,-1.)));
        col+=vec3(.63,.8,.99)*(.42*exp(-moon*10.)+.94*(1.-smoothstep(.0335,.0348,moon)));
        col=mix(col,vec3(.16,.135,.28)+.22*(1.-y)*cloud,smoothstep(.455,.78,cloud)*.56);
        gl_FragColor=vec4(col,1.);
      }`,
  }));
  mesh.renderOrder = -1;
  return mesh;
}

// Road-space shading. Asphalt aggregate, rubber, broken streaks of reflected
// street light and the moving low beam all share continuous UVs across chunks.
export function asphalt(noise) {
  return new T.ShaderMaterial({
    uniforms: { noiseTex: { value: noise }, rider: { value: new T.Vector2() } },
    vertexShader: `
      varying vec2 road;
      varying float depth;
      void main(){
        road=uv;
        vec4 mv = modelViewMatrix*vec4(position,1.);
        depth=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec2 road;
      varying float depth;
      uniform sampler2D noiseTex;
      uniform vec2 rider;
      float stripe(float d, float w) {
        float blur=min(.18, max(.008, fwidth(d)*.55));
        return 1.-smoothstep(w-blur,w+blur,abs(d));
      }
      void main(){
        float x=road.x, s=road.y, dz=s-rider.y;
        float dx=x-rider.x;
        vec3 grit=texture2D(noiseTex,road*vec2(.19,.11)).rgb-.5;
        vec3 patches=texture2D(noiseTex,road*vec2(.012,.002)).rgb-.5;
        float wheel=abs(mod(x+1.825,3.65)-1.825);
        float rubber=.038*exp(-pow(abs(wheel-.86)*3.6,2.));
        float tex=grit.r*.16+patches.g*.05+patches.b*.055-rubber;
        float tunnel=smoothstep(3095.,3105.,s)*(1.-smoothstep(3895.,3905.,s));
        float phase=mod(s,64.);
        float left=length(vec2((x+4.)*.84,abs(phase-48.)*.58));
        float right=length(vec2((x-4.)*.84,abs(phase-16.)*.58));
        float pool=exp(-min(left,right)*.19);
        float shine=exp(-abs(abs(x)-3.97+grit.b*.47+patches.g)*1.45);
        vec3 tint=mix(vec3(1.,.60,.31),vec3(.34,.75,1.),tunnel);
        vec3 col = vec3(.132,.143,.189)+tex;
        col+=tint*(pool*.295+shine*(.21+patches.r*.24+grit.g*.16)*(.42+pool));
        col+=tunnel*(vec3(.093,.145,.21)+.044*cos(s*.524));
        // White LED cut-off with a softer spill on either side.
        float beamX=abs(dx+.31*patches.r)/max(1.,3.15+dz*.176);
        float head=smoothstep(.3,5.,dz)*(1.-smoothstep(17.,47.,dz));
        col+=vec3(.224,.246,.26)*head*(1.-smoothstep(.19,1.18,beamX))*(.85+grit.r*.36);
        float dashed=1.-smoothstep(1.9,2.1,abs(mod(s+4.,10.)-5.));
        float lines=max(stripe(abs(x)-1.825,.085)*dashed,stripe(x-5.56,.109));
        lines=max(lines, stripe(x+10.84,.085)*dashed);
        lines=max(lines,stripe(x+15.1,.1));
        float yellow=max(stripe(x+5.56,.102),stripe(x+7.03,.102));
        vec3 paint=mix(vec3(.81,.864,.92),vec3(1.,.66,.11),yellow);
        col+=paint*max(lines,yellow)*(.43+pool*.2+head*.33+tex*1.7);
        col*=1.-.15*stripe(mod(s,32.)-.27,.034);
        col=mix(col,vec3(.24,.255,.39),1.-exp(-depth*depth*.000022));
        gl_FragColor=vec4(col,1.);
      }`,
  });
}

// Separate office floors, concrete apartments, and blue curtain walls. Each
// panel covers a fixed number of bays so short buildings have normal windows.
export function facades() {
  const rand = random(613);
  return texture(2048, 2048, c => {
    const palettes = [['#ffdeb1','#ffe7cf','#ffc989'], ['#baf2ff','#e6fcff','#7fbbff'],
      ['#b1c8ff','#fbe5c6','#effeff'], ['#ffd5ac','#8bd6ef','#ffe0a8']];
    for (let k = 0; k < 8; k++) {
      const x0 = (k % 4) * 512, y0 = Math.floor(k / 4) * 1024;
      const curtain = k % 2, colors = palettes[k % 4];
      const grad = c.createLinearGradient(0, y0, 0, y0 + 1024);
      grad.addColorStop(0, curtain ? '#243352' : '#444259');
      grad.addColorStop(.7, '#15182b');
      grad.addColorStop(1, '#100e1c');
      c.fillStyle = grad; c.fillRect(x0, y0, 512, 1024);
      for (let i = 0; i < 32; i++) {
        const y = y0 + i * 32, busy = rand() * .9;
        const floor = colors[Math.floor(rand() * 3)];
        c.fillStyle = '#0b0e1d88'; c.fillRect(x0, y + 27, 512, 5);
        for (let j = 0; j < 16; j++) {
          const x = x0 + j * 32, lit = rand() < busy;
          c.fillStyle = lit ? (rand() < .7 ? floor : colors[Math.floor(rand() * 3)]) : '#53688b';
          c.globalAlpha = lit ? .38 + rand() * .62 : rand() * .34;
          c.fillRect(x + 2, y + 3, curtain ? 29 : 23, curtain ? 23 : 17);
          if (lit) {
            c.fillStyle = '#fff'; c.fillRect(x + 2, y + 3, 22, 2);
            c.fillStyle = '#151830aa'; c.fillRect(x + 2, y + 10 + rand() * 6, 24, 8);
            c.fillStyle = '#15183088'; c.fillRect(x + rand() * 20, y + 4, 5, 17);
          }
          c.globalAlpha = 1;
          c.fillStyle = '#080f2299'; c.fillRect(x + 12, y + 3, 1.5, 23);
          if (!curtain && rand() < .45) {
            c.fillStyle = '#5c5f6c'; c.fillRect(x + 2, y + 21, 9, 6);
          }
        }
      }
    }
  });
}

const ads = [
  ['星燈百貨','STARLIGHT','✦','#bc234c'], ['晴空銀行','SKY BANK','◩','#067886'],
  ['極速物流','EXPRESS','»','#2451c5'], ['港灣大飯店','GRAND HOTEL','✧','#8b3cab'],
  ['深夜食堂','OPEN 24H','丸','#e15028'], ['晴空電信','SKY MOBILE','◉','#0468b0'],
  ['海風百貨','OCEAN PLAZA','∿','#007a84'], ['光影影城','CINEMAS','▶','#b6235a'],
];

export function signs() {
  return texture(2048, 2048, c => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const text = (t, size, x, y, col = 'white') => {
      c.font = '900 ' + size + 'px "PingFang TC", "Microsoft JhengHei", sans-serif';
      c.fillStyle = col; c.fillText(t, x, y, 420);
    };
    for (let i = 0; i < 32; i++) {
      const gate = [...GATES, END][i % 6];
      c.save(); c.translate(i % 4 * 512, Math.floor(i / 4) * 256);
      if (i < 12) {
        const active = i < 6;
        c.fillStyle = active ? '#00835e' : '#164958';
        c.fillRect(0, 0, 512, 256);
        c.strokeStyle = '#edfff0'; c.lineWidth = 7;
        c.beginPath(); c.roundRect(9, 9, 494, 238, 14); c.stroke();
        text(active ? gate.name : '晴空高架', 65, 256, 65);
        text(active ? gate.en : 'EXPRESSWAY', 28, 256, 126);
        c.fillStyle = active ? '#ffeb87' : '#c9e5eb';
        c.fillRect(243, 158, 26, 39);
        c.beginPath(); c.moveTo(212, 190); c.lineTo(300, 190); c.lineTo(256, 231); c.fill();
      } else if (i < 20) {
        const [name, en, mark, col] = ads[i - 12];
        c.fillStyle = col; c.fillRect(0, 0, 512, 256);
        c.fillStyle = '#fff2'; c.beginPath(); c.arc(56, 105, 162, 0, 7); c.fill();
        text(mark, 114, 87, 123); text(name, name.length > 4 ? 58 : 70, 323, 102);
        text(en, 31, 318, 174, '#ffe6be');
      } else if (i <= 22) {
        c.fillStyle = '#f5f6f9'; c.fillRect(0, 0, 512, 256);
        c.strokeStyle = '#d52228'; c.lineWidth = 23;
        c.beginPath(); c.arc(256, 128, 111, 0, Math.PI * 2); c.stroke();
        text([70, 80, 90][i - 20], 111, 256, 135, '#121212');
      }
      c.restore();
    }
  });
}

// Warm halos with a small diffraction streak. Batched instead of one Sprite
// (and one additional draw call) per lamp.
export function glows() {
  return new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexColors: true,
    vertexShader: `
      varying vec2 p; varying vec3 light;
      void main(){
        vec4 v = modelViewMatrix * vec4(position,1.);
        p = sign(uv);
        light = color * exp(-v.z*v.z*.000027);
        v.xy += uv;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec2 p; varying vec3 light;
      void main(){
        float r=length(p);
        float a=.58*exp(-4.*r)+1.16*exp(-13.*r)+1.45*exp(-46.*r);
        a+=.41*exp(-abs(p.y)*135.-abs(p.x)*3.)+.1*exp(-abs(p.x)*105.-abs(p.y)*5.);
        gl_FragColor=vec4(light*a*(1.-smoothstep(.7,1.,r)),1.);
      }`,
  });
}

// Precast parapets and tiled tunnel walls. UVs carry distance along the
// structure and height, so the lamp pool continues across every panel joint.
export function concrete(noise) {
  return new T.ShaderMaterial({
    side: T.DoubleSide, vertexColors: true, uniforms: { noiseTex: { value: noise } },
    vertexShader: `
      varying vec3 paint;
      varying vec2 coord;
      varying float depth;
      void main(){
        paint=color; coord=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        depth=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec3 paint;
      varying vec2 coord;
      varying float depth;
      uniform sampler2D noiseTex;
      void main(){
        float s=coord.x, h=coord.y;
        float tunnel=step(3099.9,s)*(1.-step(3900.,s));
        vec3 n=texture2D(noiseTex,coord*vec2(.154,.104)).rgb-.5;
        float stain=texture2D(noiseTex,coord*vec2(.009,.0018)).g-.5;
        float glow=.5-.5*cos(s*.19635);
        vec3 shade=mix(vec3(.68,.71,.94)+vec3(.96,.61,.25)*glow,
          vec3(.65,.84,1.12)*(.81-.21*cos(s*.5236)),tunnel);
        shade*=.54+.46*smoothstep(0.,1.2,h);
        float seam=min(mod(s,4.),4.-mod(s,4.));
        float edge=1.-smoothstep(.005,.022+min(.035,fwidth(s)),seam);
        float tile=1.-smoothstep(.002,.009+min(.014,fwidth(h)),abs(mod(h,.28)-.14));
        float grit=stain*.14+n.r*.07+n.g*.04;
        vec3 col=paint*shade*(1.+grit-edge*.31-tile*tunnel*.19);
        col=mix(col,vec3(.06,.06,.14),1.-exp(-depth*depth*.000019));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// A low river plane closes the horizon under both banks of the viaduct.
export function harbor(noise) {
  const water = new T.Mesh(new T.PlaneGeometry(1280,1580), new T.ShaderMaterial({
    uniforms: { noiseTex: { value: noise }, time: { value: 0 } },
    vertexShader: `
      varying vec3 pos;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec3 pos;
      uniform sampler2D noiseTex;
      uniform float time;
      void main(){
        vec3 d=pos-cameraPosition;
        vec2 n=texture2D(noiseTex,pos.xz*vec2(.002,.024)+vec2(time*.0015,0.)).rg;
        float angle=atan(d.x,d.z)+.027*(n.r-.5);
        vec3 lights=texture2D(noiseTex,vec2(angle*.19,.3)).rgb;
        vec3 col=vec3(.048,.106,.19)+pow(lights,vec3(6.))*(.11+n.g*.58);
        col=mix(col,vec3(.27,.27,.405),smoothstep(90.,350.,length(d)));
        gl_FragColor=vec4(col,1.);
      }`,
  }));
  water.rotation.x = -Math.PI/2;
  water.position.y = -14.8;
  return water;
}
