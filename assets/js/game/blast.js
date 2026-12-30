// An explosion is a short-lived set of expanding, rolling gas lobes, a
// ground flash and ballistic embers. No video textures or extra scene render.
import * as THREE from 'three';

const TAU = 2 * Math.PI;
const rand = (a, b) => a + Math.random() * (b - a);
const MAX_BLASTS = 3;
let noise;
function turbulence() {
  if (noise) return noise;
  const raw = new Uint8Array(128 * 128);
  for (let i = 0; i < raw.length; i++) raw[i] = Math.random() * 256;
  noise = new THREE.DataTexture(raw, 128, 128, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

const gasVertex = `
  attribute vec4 motion;
  attribute vec4 life;
  uniform float age;
  varying vec2 q;
  varying vec4 state;
  void main(){
    float t = max(0., age - life.x);
    float u = clamp(t/life.y, 0., 1.);
    float push = 1. - exp(-5.8*t);
    float radius = motion.w * (.25 + .65*push + .47*u) * smoothstep(0., .065, t);
    vec3 p = motion.xyz * push;
    p.x += .65*t*t;
    p.y += .86 + t * (.8 + .68 * life.z) + .42*t*t;
    vec4 eye = modelViewMatrix * vec4(p,1.);
    q = position.xy * 2.;
    eye.xy += q * radius * vec2(1., 1. + u*.26);
    state = vec4(u,life.z,life.w,t);
    gl_Position = projectionMatrix * eye;
  }
`;
const gasFragment = `
  uniform sampler2D field;
  uniform float energy;
  varying vec2 q;
  varying vec4 state;
  float grain(vec2 p) { return texture2D(field, p*(1./128.)).r; }
  float roll(vec2 p) {
    mat2 r = mat2(1.68,1.22,-1.22,1.68);
    float a = grain(p)*.53;
    p = r*p; a += grain(p)*.26;
    p = r*p; a += grain(p)*.14;
    return a + grain(r*p)*.07;
  }
  void main() {
    float r2=dot(q,q);
    if(r2>1. || state.x>=1.) discard;
    float t=state.w, seed=state.y, fire=state.z;
    vec2 p=q*(2.65 + r2*1.7) + seed * vec2(77.,43.);
    p.y-=t*(1.1+seed);
    float w=roll(p*.88+vec2(t*.34,t*.7));
    float n=roll(p*1.68 + vec2(w,1.-w)*3.3 + vec2(.8,-1.)*t);
    float d = 1.-r2 + (n-.5)*.97 + (w-.52)*.64;
    float density = smoothstep(.15,.64,d) * (1.-smoothstep(.42,1.,state.x));
    // The thin exterior cools before the turbulent core, leaving tongues
    // of amber suspended between smoke pockets.
    float temperature = fire*(1.04 + .29*d + 1.64*(n-.49) + .53*(w-.5)
      - 1.52*t - .39*r2 - q.y*.09) - (1.-fire)*.24;
    vec3 soot = mix(vec3(.012,.009,.014),vec3(.20,.18,.18),
      clamp(w*.68 + n*.48 + q.y*.29 - .27,0.,1.));
    vec3 hot = mix(vec3(.25,.012,.002),vec3(2.5,.23,.008),smoothstep(.02,.51,temperature));
    hot = mix(hot, vec3(4.25,1.55,.08),smoothstep(.48,.91,temperature));
    hot = mix(hot, vec3(6.2,4.6,1.74),smoothstep(.92,1.53,temperature));
    vec3 c = mix(soot,hot*energy,smoothstep(-.04,.27,temperature));
    gl_FragColor = vec4(c,density*mix(.84,.99,smoothstep(0.,.45,temperature)));
  }
`;

const emberVertex = `
  attribute vec4 velocity;
  attribute vec2 timing;
  uniform float age;
  varying vec2 vUv;
  varying float power;
  void main() {
    float t=max(0.,age-timing.x);
    vec3 vel=velocity.xyz;
    vec3 p=vel*(1.-exp(-1.6*t))*.625;
    p.y+=.76-6.2*t*t;
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vec3 tangent=mat3(modelViewMatrix)*(vel*exp(-1.6*t)-vec3(0.,12.4*t,0.));
    vec2 dir=normalize(tangent.xy+vec2(.001));
    vec2 right=vec2(-dir.y,dir.x);
    eye.xy+=dir*position.x*min(1.52,.036*length(tangent)) + right*position.y*velocity.w;
    power=step(timing.x,age)*smoothstep(.01,.24,p.y)*(1.-smoothstep(.35,1.,t/timing.y));
    vUv=uv;
    gl_Position=projectionMatrix*eye;
  }
`;

const groundFragment = `
  varying vec2 vUv;
  uniform float age,energy;
  uniform sampler2D field;
  void main() {
    vec2 p=vUv-.5;
    float r=length(p)*2.;
    float grain=texture2D(field,p*.16).r;
    float scorch=(1.-smoothstep(.09,.29,r+.092*grain))*(1.-smoothstep(3.,4.8,age));
    float flash=exp(-4.2*age)*(1.-smoothstep(.0,.87,r));
    float ring=(1.-smoothstep(.0,.065,abs(r-(1.-exp(-4.*age))*.94)))*(1.-smoothstep(.04,.58,age));
    gl_FragColor=vec4(vec3(.016,.011,.012)+vec3(3.9,1.04,.12)*energy*(flash+ring*.38),
        max(scorch*.83, .94*flash+ring*.29));
  }
`;

function sprites(vs, fs, attributes, uniforms, additive) {
  const tile = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = tile.index;
  geo.setAttribute('position', tile.attributes.position);
  geo.setAttribute('uv', tile.attributes.uv);
  for (const [key, values, width] of attributes) {
    geo.setAttribute(key, new THREE.InstancedBufferAttribute(new Float32Array(values), width));
    geo.instanceCount = values.length / width;
  }
  const obj = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: vs, fragmentShader: fs,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  obj.frustumCulled = false;
  obj.renderOrder = additive ? 8 : 7;
  return obj;
}

function effect(x, z, low, calm) {
  const group = new THREE.Group();
  group.position.set(x,0,z);
  const age = {value: 0};
  const uniforms = {age, field: {value:turbulence()}, energy: {value: calm ? .29 : 1}};
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms,
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:groundFragment,
  }));
  ground.position.y = .105;
  ground.rotation.x = -Math.PI / 2;
  ground.renderOrder = 3;
  group.add(ground);
  const motion = [], life = [], count = calm ? 6 : low ? 10 : 17;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, outer = i % 3 === 1, core = i === count-1;
    const r = core ? 0 : outer ? rand(1.7,2.9) : rand(.3,1.67);
    motion.push(Math.cos(a)*r, core ? .5 : outer ? rand(-.55,.5) : rand(.25,2.35), Math.sin(a)*r,
      core ? 2.5 : outer ? rand(.99,1.63) : rand(1.4,2.3));
    life.push(core ? 0 : rand(.015,.23), outer ? rand(1,1.82) : rand(2.2,3.65), Math.random(), outer && i%2 ? 0 : 1);
  }
  // Stagger smaller secondary ignitions along the engine bay. Hot debris
  // keeps glowing underneath the rising smoke after the initial pulse.
  for (let i=0; i<(calm ? 0 : low ? 6 : 12); i++) {
    const side = i%2 ? -1 : 1;
    motion.push(rand(.1,.85)*side,rand(-.58,.1),rand(.72,1.66),rand(.58,1.03));
    life.push(.43+i*(low ? .36 : .18),rand(1.05,1.74),Math.random(),.95);
  }
  group.add(sprites(gasVertex,gasFragment,[['motion',motion,4],['life',life,4]],uniforms,false));
  if (!calm) {
    const velocity = [], timing = [];
    for (let i=0; i<(low ? 60 : 148); i++) {
      const a = rand(0,TAU), r=rand(4,24);
      velocity.push(Math.sin(a)*r, rand(.9,17), Math.cos(a)*r, rand(.014,.069));
      timing.push(i%5 ? rand(0,.24) : rand(.51,1.95),rand(.48,1.68));
    }
    group.add(sprites(emberVertex,`
      varying vec2 vUv;
      varying float power;
      void main(){
        float k=power*(1.-abs(vUv.y*2.-1.))*vUv.x;
        gl_FragColor=vec4(mix(vec3(2.8,.28,.015),vec3(8.,5.,1.),vUv.x*vUv.x),k);
      }`,[['velocity',velocity,4],['timing',timing,2]],uniforms,true));
  }
  return { group, age };
}

export class Blasts {
  constructor(scene) { this.scene = scene; this.live = []; }
  burst(x,z,low,calm,heading=0) {
    if (this.live.length >= MAX_BLASTS) this.remove(0);
    const b = effect(x,z,low,calm);
    b.group.rotation.y = heading;
    this.live.push(b);
    this.scene.add(b.group);
  }
  remove(i) {
    const {group} = this.live.splice(i,1)[0];
    this.scene.remove(group);
    for (const part of group.children) { part.geometry.dispose(); part.material.dispose(); }
  }
  update(dt) {
    for (let i=this.live.length-1; i>=0; i--) {
      if ((this.live[i].age.value += dt) >= 4.8) this.remove(i);
    }
  }
}

// Swap material references rather than tinting the shared fleet paint.
// Cool ash on upward faces and hot seams around the engine.
let shell;
function charredMetal() {
  return shell ??= new THREE.ShaderMaterial({
    uniforms: {field: {value:turbulence()}},
    vertexShader: `
      varying vec3 p, n, eye;
      void main(){
        p=position;
        n=normalMatrix*normal;
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying vec3 p, n, eye;
      uniform sampler2D field;
      void main(){
        vec2 uv=(p.xz+vec2(p.y*.44,p.y*.82))*.081;
        float f=texture2D(field,uv).r*.55+texture2D(field,uv*3.41).r*.45;
        float edge=1.-abs(dot(normalize(n),normalize(eye)));
        vec3 ash=vec3(.083,.074,.069)*(.12+.7*f)*(.5+max(0.,n.y)*.6)+vec3(.13,.16,.21)*pow(edge,4.);
        float embers=smoothstep(.68,.92,f)*smoothstep(-1.1,1.5,p.z);
        gl_FragColor=vec4(ash+vec3(3.,.36,.025)*embers,1.);
      }`,
  });
}
export function scorched(body, on) {
  body.traverse(obj => {
    if (!obj.isMesh) return;
    if (!obj.userData.finish && (obj.material.isShaderMaterial || obj.material.transparent || obj.material.side === THREE.BackSide)) {
      if (on) { obj.userData.lit = obj.visible; obj.visible = false; }
      else if ('lit' in obj.userData) { obj.visible = obj.userData.lit; delete obj.userData.lit; }
      return;
    }
    if (on && !obj.userData.finish) {
      obj.userData.finish = obj.material;
      obj.material = charredMetal();
    } else if (!on && obj.userData.finish) {
      obj.material = obj.userData.finish;
      delete obj.userData.finish;
    }
  });
}
