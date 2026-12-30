// Ground and weather effects. Everything here is a handful of instanced draws: contact shadows, headlight pools,
// street-lamp pools, skid marks, tyre smoke / spray, rain and the ripples it makes on the road.
import * as THREE from 'three';
import { ENV } from './env.js';
import { PORTAL, EXIT, BORE, HALF_BORE } from './hsuehshan.js';

const GROUND = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
const PLANE = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // uv.y grows towards −z

class Quads {
  constructor(scene, max, material, order) {
    const geo = PLANE();
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aK', this.data);
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    Object.assign(this.mesh, { frustumCulled: false, count: 0, renderOrder: order, matrixAutoUpdate: false });
    this.max = max; this.n = 0;
    scene.add(this.mesh);
  }
  /** quad centred at (x, y, z), sx wide and sz long, rotated h about y */
  put(x, y, z, h, sx, sz, k) {
    if (this.n >= this.max) return;
    const m = this.mesh.instanceMatrix.array, o = this.n * 16, c = Math.cos(h), s = Math.sin(h);
    m[o] = c * sx; m[o + 1] = 0; m[o + 2] = -s * sx; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = s * sz; m[o + 9] = 0; m[o + 10] = c * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.data.array[this.n++] = k;
  }
  flush() {
    const { mesh, data } = this, im = mesh.instanceMatrix;
    mesh.count = this.n; mesh.visible = this.n > 0;
    if (this.n) {
      im.clearUpdateRanges(); im.addUpdateRange(0, this.n * 16); im.needsUpdate = true;
      data.clearUpdateRanges(); data.addUpdateRange(0, this.n); data.needsUpdate = true;
    }
    this.n = 0;
  }
}
const VERT = 'attribute float aK; varying float vK; varying vec2 vU; void main(){ vK = aK; vU = uv; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }';

export class Fx {
  constructor(scene, { tunnel = false } = {}) {
    this.scene = scene;
    this.shadows = new Quads(scene, 260, new THREE.ShaderMaterial({
      ...GROUND, vertexShader: VERT,
      fragmentShader: 'varying float vK; varying vec2 vU; void main(){ vec2 d = abs(vU * 2.0 - 1.0); float e = pow(pow(d.x, 3.0) + pow(d.y, 3.0), 0.3333); gl_FragColor = vec4(0.003, 0.004, 0.008, vK * (1.0 - smoothstep(0.52, 1.0, e))); }',
    }), 2.5); // keep contact shadows visible in the wash of a following car
    // light thrown on the road by headlights: a soft double lobe that starts at the bumper
    this.beams = new Quads(scene, 120, new THREE.ShaderMaterial({
      ...GROUND, blending: THREE.AdditiveBlending, vertexShader: VERT,
      fragmentShader: `varying float vK; varying vec2 vU; void main(){
        // clamped: multisampling extrapolates varyings past the edge, and pow/sqrt of a negative is NaN, which bloom spreads
        float v = clamp(1.0 - vU.y, 0.0, 1.0), w = mix(0.2, 0.95, sqrt(v)), x = (vU.x * 2.0 - 1.0) / w;
        float a = smoothstep(1.0, 0.1, abs(x)) * smoothstep(0.0, 0.1, v) * pow(1.0 - v, 1.35);
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a * vK, 1.0); }`,
    }), 2);
    // One batch for both pairs. Face the current camera so the mirrors also
    // show the right end of each car, even when the main view faces away.
    this.lenses = new Quads(scene, 384, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aK; varying vec2 p; varying vec3 colorK;
        void main() {
          vec3 pos = instanceMatrix[3].xyz;
          vec3 eye = cameraPosition - pos;
          float facing = dot(normalize(eye), instanceMatrix[2].xyz) * sign(aK);
          colorK = (aK > 0. ? vec3(.76,.88,1.) : vec3(1.,.019,.004))
                 * smoothstep(.10,.68,facing) * abs(aK);
          p = uv * 2. - 1.;
          vec4 v = viewMatrix * vec4(pos,1.);
          v.xy += p * vec2(.98,.72) * (1. + min(.65,length(eye)*.007));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `varying vec2 p; varying vec3 colorK;
        void main() {
          float r = length(p);
          float v = .45 * exp(-5.1*r) + 1.62 * exp(-19.*r) + .2 * exp(-4.*abs(p.x)-60.*abs(p.y));
          gl_FragColor = vec4(colorK * v * (1. - smoothstep(.7,1.,r)), 1.);
        }`,
    }), 3);
    this.lampK = { value: 0 };
    this.skids(scene); this.puffs(scene); this.rainfall(scene, tunnel);
  }

  blob(x, z, h, hw, hl, k, y = 0.095) { this.shadows.put(x, y, z, h, hw * 2.3, hl * 2.24, k); }
  /** light pool ahead of a vehicle whose bumper is `front` metres from its centre */
  beam(x, z, h, front, size, k) {
    const L = 17 * size, d = front + L / 2 - 0.4;
    this.beams.put(x + Math.sin(h) * d, 0.1, z + Math.cos(h) * d, h, 9 * size, L, k * 0.45);
  }

  runningLights(car, h, lamp, on) {
    const s = Math.sin(h), c = Math.cos(h);
    for (let dir = -1; dir <= 1; dir += 2) {
      const x = car.x + c * dir * lamp.side, z = car.z - s * dir * lamp.side;
      this.lenses.put(x + s * lamp.reach, lamp.head, z + c * lamp.reach, h, 1, 1, on);
      this.lenses.put(x - s * lamp.reach, lamp.tail, z - c * lamp.reach, h, 1, 1, -on * (car.brake ? 1.95 : .76));
    }
  }

  /** Keep both passes tied to the lamp head, including when a collision brings a post down. */
  lamps(list) {
    this.posts = list;
    const light = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    this.flares = new Quads(this.scene, list.length, new THREE.ShaderMaterial({
      ...light,
      vertexShader: `
        attribute float aK; varying vec2 p; varying float energy;
        void main() {
          p = uv * 2.0 - 1.0;
          vec4 v = viewMatrix * instanceMatrix[3];
          energy = aK * (1.0 - smoothstep(80.0, 195.0, -v.z));
          v.xy += p * (2.65 + max(-v.z, 0.0) * 0.024);
          v.z += 0.28;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        varying vec2 p; varying float energy;
        void main() {
          float r = length(p);
          vec3 light = vec3(1.0, 0.38, 0.115) * (0.46 * exp(-3.9*r) + 1.8 * exp(-13.0*r));
          light += vec3(2.2, 1.8, 0.96) * exp(-29.0*r);
          light += vec3(0.66, 0.39, 0.19) * exp(-abs(p.y)*115.0 - abs(p.x)*3.7);
          gl_FragColor = vec4(light * energy * (1.0 - smoothstep(0.64, 1.0, r)), 1.0);
        }`,
    }), 3);
    // h/(h+lamp height) places the specular peak along the line of sight.
    // Stretch a single quad from the reflection to the diffuse pool under each lamp.
    this.pools = new Quads(this.scene, list.length, new THREE.ShaderMaterial({
      ...GROUND, ...light, uniforms: { wet: ENV.wet, noiseTex: ENV.noise },
      vertexShader: `
        attribute float aK; uniform float wet;
        varying vec2 world, delta; varying float energy, peak;
        void main() {
          vec3 head = instanceMatrix[3].xyz;
          vec2 dir = cameraPosition.xz - head.xz;
          float d = max(length(dir), 0.01);
          dir /= d;
          peak = min(d * head.y / (head.y + max(0.1, cameraPosition.y)), 9.0 + 20.0 * wet);
          delta = vec2(position.x * 22.0, position.z * (22.0 + peak) + 0.5 * peak);
          world = head.xz + vec2(dir.y, -dir.x) * delta.x + dir * delta.y;
          energy = aK * (1.0 - smoothstep(40.0, 103.0, d));
          gl_Position = projectionMatrix * viewMatrix * vec4(world.x, 0.088, world.y, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D noiseTex; uniform float wet;
        varying vec2 world, delta; varying float energy, peak;
        void main() {
          vec3 stone = texture2D(noiseTex, world / 8.5).rgb - 0.5;
          vec3 dust = texture2D(noiseTex, world / 3.3).rgb - 0.5;
          float pool = exp(-0.031 * dot(delta, delta)) * (1.0 - smoothstep(8.5, 11.0, length(delta)));
          float across = abs(delta.x + stone.g * 0.96 + dust.r * 0.46);
          float along = delta.y - peak;
          float streak = exp(-across * (1.4 + wet) - 0.014 * along * along);
          streak *= 1.0 - smoothstep(7.0, 11.0, along);
          float textureK = max(0.0, 0.92 + 0.69 * stone.b + 0.59 * dust.b + 0.51 * stone.r);
          vec3 col = vec3(1.0, 0.64, 0.34) * pool * 0.21 * textureK;
          col += vec3(1.0, 0.56, 0.24) * streak * textureK * textureK * (0.088 + 0.48 * wet);
          gl_FragColor = vec4(col * energy, 1.0);
        }`,
    }), 2);
  }

  lightStreet(camera) {
    const { x: cx, z: cz } = camera.position, k = this.lampK.value;
    if (k > 0.02) for (const [x, z, y, prop] of this.posts) {
      const d2 = (x - cx) ** 2 + (z - cz) ** 2;
      if (prop.down || d2 > 195 ** 2) continue;
      this.flares.put(x, y, z, 0, 1, 1, k);
      if (d2 < 103 ** 2) this.pools.put(x, y, z, 0, 1, 1, k);
    }
    this.flares.flush(); this.pools.flush();
  }

  /* ------------------------------------------------------------ skid marks */
  skids(scene) {
    const N = this.skidMax = 420, geo = new THREE.BufferGeometry(), idx = [];
    for (let k = 0; k < N; k++) idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2);
    this.skidP = new THREE.BufferAttribute(new Float32Array(N * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.skidT = new THREE.BufferAttribute(new Float32Array(N * 8).fill(-99), 2).setUsage(THREE.DynamicDrawUsage); // birth time, strength
    geo.setAttribute('position', this.skidP); geo.setAttribute('aT', this.skidT); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      ...GROUND, side: THREE.DoubleSide, uniforms: { uTime: ENV.time },
      vertexShader: 'attribute vec2 aT; uniform float uTime; varying float vA; void main(){ vA = aT.y * clamp(1.0 - (uTime - aT.x - 9.0) / 5.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(0.012, 0.013, 0.022, vA * 0.6); }',
    }));
    m.frustumCulled = false; m.renderOrder = 1; m.visible = false; scene.add(m);
    this.skidMesh = m; this.skidN = 0; this.trail = new Map();
  }
  /** one wheel leaves rubber this frame (on = false lifts it) */
  skid(id, x, z, on, k = 1, w = 0.12) {
    const last = this.trail.get(id);
    if (!on) { this.trail.delete(id); return; }
    if (!last) { this.trail.set(id, { x, z, e: null }); return; }
    const dx = x - last.x, dz = z - last.z, L = Math.hypot(dx, dz);
    if (L < 0.3) return;
    const nx = dz / L * w, nz = -dx / L * w, y = 0.078, i = this.skidN++ % this.skidMax, P = this.skidP.array, T = this.skidT.array;
    const a = last.e || [last.x + nx, last.z + nz, last.x - nx, last.z - nz], b = [x + nx, z + nz, x - nx, z - nz];
    if (L < 6) {
      P.set([a[0], y, a[1], a[2], y, a[3], b[0], y, b[1], b[2], y, b[3]], i * 12);
      for (let q = 0; q < 4; q++) { T[i * 8 + q * 2] = ENV.time.value; T[i * 8 + q * 2 + 1] = k; }
      this.skidP.needsUpdate = this.skidT.needsUpdate = true; this.skidMesh.visible = true;
    }
    this.trail.set(id, { x, z, e: b });
  }

  /* ------------------------------------------------------------ smoke and spray */
  puffs(scene) {
    const N = 90, geo = new THREE.BufferGeometry();
    this.smoke = []; this.smokeMax = N;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); // size, alpha, tint
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { px: { value: 600 }, uNight: ENV.night },
      vertexShader: 'attribute vec3 aS; uniform float px; varying vec2 vS; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.0); vS = aS.yz; gl_PointSize = min(420.0, aS.x * px / max(0.5, -q.z)); gl_Position = projectionMatrix * q; }',
      fragmentShader: `uniform float uNight; varying vec2 vS; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p), a = smoothstep(1.0, 0.72, r) * vS.x;
        vec3 c = mix(vec3(0.72, 0.75, 0.82), vec3(0.96), smoothstep(0.2, -0.4, p.y + p.x * 0.4)); c = vS.y < 0. ? c * .09 : mix(c, vec3(0.6, 0.72, 0.86), vS.y) * mix(1.0, 0.3, uNight); gl_FragColor = vec4(c, a); }`,
    });
    this.puffMesh = new THREE.Points(geo, mat); this.puffMesh.frustumCulled = false; this.puffMesh.renderOrder = 3; this.puffMesh.visible = false;
    scene.add(this.puffMesh);
  }
  puff(x, y, z, vx, vz, { size = 0.7, life = 0.8, alpha = 0.5, water = 0, up = 1.1 } = {}) {
    if (this.smoke.length >= this.smokeMax) this.smoke.shift();
    this.smoke.push({ x, y, z, vx: vx + (Math.random() - 0.5) * 0.8, vz: vz + (Math.random() - 0.5) * 0.8, up: up * (0.7 + Math.random() * 0.6), t: 0, life: life * (0.75 + Math.random() * 0.5), size, alpha, water });
  }

  /* ------------------------------------------------------------ rain */
  rainfall(scene, tunnel) {
    const quad = (n, base) => {
      const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
      const s = new Float32Array(n * 4); for (let k = 0; k < s.length; k++) s[k] = Math.random();
      g.setAttribute('aR', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; return g;
    };
    this.eye = { value: new THREE.Vector3() };
    // Cull by world position so the shower beyond the portal remains visible.
    const u = { uTime: ENV.time, uWet: ENV.wet, uNight: ENV.night, eye: this.eye,
      shelter: { value: new THREE.Vector3(PORTAL, EXIT, BORE + HALF_BORE) } };
    const roof = tunnel ? `uniform vec3 shelter;
      bool sheltered(vec2 p) { return p.x >= shelter.x && p.x <= shelter.y && abs(p.y) <= shelter.z; }` : `bool sheltered(vec2 p) { return false; }`;
    this.drops = new THREE.Mesh(quad(1100, new THREE.PlaneGeometry(1, 1)), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
      vertexShader: `${roof} attribute vec4 aR; uniform float uTime; uniform vec3 eye; varying float vA;
        void main(){ vec3 box = vec3(38.0, 20.0, 38.0), v = vec3(1.6, -23.0 - aR.w * 6.0, 0.7);
          vec3 p = mod(aR.xyz * box + v * uTime - eye, box) - box * 0.5 + eye;
          vec3 dir = normalize(v), side = normalize(cross(dir, eye - p + vec3(0.001)));
          float depth = distance(eye, p);
          p += dir * position.y * min(.76, depth * .075) + side * position.x * .014 * (1.0 + .05 * depth);
          vA = sheltered(p.xz) && p.y < 10.0 ? 0.0 : (1.0 - smoothstep(8., 19., depth)) * smoothstep(1.6, 4.0, depth) * step(0.0, p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'uniform float uWet, uNight; varying float vA; void main(){ gl_FragColor = vec4(mix(vec3(0.82, 0.9, 1.0), vec3(0.5, 0.58, 0.78), uNight), vA * 0.42 * uWet); }',
    }));
    this.rings = new THREE.Mesh(quad(240, PLANE()), new THREE.ShaderMaterial({
      ...GROUND, uniforms: u,
      vertexShader: `${roof} attribute vec4 aR; uniform float uTime; uniform vec3 eye; varying vec2 vU; varying float vT;
        void main(){ float c = uTime * (1.3 + aR.w) + aR.z * 7.0, n = floor(c); vT = fract(c);
          vec2 j = fract(aR.xy + vec2(n * 0.618, n * 0.755)), p = mod(j * 44.0 - eye.xz, 44.0) - 22.0 + eye.xz;
          if (sheltered(p)) vT = 1.0;
          vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * vec4(p.x + position.x * 0.62, 0.1, p.y + position.z * 0.62, 1.0); }`,
      fragmentShader: 'uniform float uWet; varying vec2 vU; varying float vT; void main(){ float r = length(vU), a = smoothstep(0.16, 0.0, abs(r - vT * 0.84)) * (1.0 - vT); gl_FragColor = vec4(0.85, 0.92, 1.0, a * 0.42 * uWet); }',
    }));
    for (const m of [this.drops, this.rings]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); }
  }

  /** end of frame: upload the queued instances. density 0–1 thins the rain on slow machines */
  update(dt, camera, height, density = 1) {
    this.shadows.flush(); this.beams.flush(); this.lenses.flush();
    if (this.posts) this.lightStreet(camera);
    const wet = ENV.wet.value > 0.03;
    this.drops.visible = this.rings.visible = wet;
    if (wet) { this.eye.value.copy(camera.position); this.drops.geometry.instanceCount = 1100 * density | 0; this.rings.geometry.instanceCount = 240 * density | 0; }
    const S = this.smoke, g = this.puffMesh.geometry, P = g.attributes.position, A = g.attributes.aS;
    for (let i = S.length - 1; i >= 0; i--) {
      const p = S[i]; p.t += dt;
      if (p.t > p.life) { S.splice(i, 1); continue; }
      const f = Math.exp(-2.2 * dt); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.up * dt * (p.water > 0 ? 1 - 2.2 * p.t / p.life : 1);
    }
    S.forEach((p, k) => { const u = p.t / p.life; P.setXYZ(k, p.x, Math.max(0.1, p.y), p.z); A.setXYZ(k, p.size * (0.5 + u * 1.3), p.alpha * (1 - u) * Math.min(1, u * 8), p.water); });
    this.puffMesh.visible = S.length > 0; g.setDrawRange(0, S.length);
    if (S.length) { P.needsUpdate = A.needsUpdate = true; this.puffMesh.material.uniforms.px.value = height / 2 / Math.tan(camera.fov * Math.PI / 360); }
  }
}
