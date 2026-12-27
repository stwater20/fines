// Instanced crowds: all cars of a model (and all people) are drawn with one call per part instead of ~30 per car.
// Also bakes one-off vehicles (police car, garbage truck, the player's car) from many small meshes into a few.
import * as THREE from 'three';
import { toon, OUTLINE } from './toon.js';

/* ------------------------------------------------------------------ materials */
const LIMB_PARS = 'attribute vec2 aLimb;\nattribute float iSwing;\n';
// rotate legs and arms about a hinge on the x axis at height aLimb.y
const LIMB_MOVE = `
  if (aLimb.x != 0.0) { float a = aLimb.x * iSwing, c = cos(a), s = sin(a), y = transformed.y - aLimb.y, z = transformed.z;
    transformed.y = aLimb.y + y * c - z * s; transformed.z = y * s + z * c; }`;
const SLOT_PARS = 'attribute float aSlot;\nattribute vec3 iC1;\nattribute vec3 iC2;\nattribute vec3 iC3;\n';
const SLOT_COLOR = `
  if (aSlot > 2.5) vColor *= iC3; else if (aSlot > 1.5) vColor *= iC2; else if (aSlot > 0.5) vColor *= iC1;`;
// A cheap vertex highlight for instanced car paint. Only the player's car
// needs to sample the city panorama at fragment resolution.
const GLOSS = `
  if (aSlot > .5 || uv.x < -.5) {
    vec3 n = normalize(mat3(instanceMatrix) * normal);
    vec3 v = normalize(cameraPosition - (instanceMatrix * vec4(position,1.)).xyz);
    float rim = 1. - clamp(dot(n,v),0.,1.);
    float strip = smoothstep(.52,.93,reflect(-v,n).y);
    vColor.rgb *= .68 + .32*smoothstep(.26,.98,position.y);
    vColor.rgb += vec3(.68,.78,1.) * (.11*rim*rim + .09*strip);
    if (uv.x < -.5) vColor.rgb += vec3(.045,.078,.126)*(.24+uv.y);
  }`;
const LAMP_PARS = 'attribute float aSlot;\nattribute vec4 iLamp;\nvarying vec3 lens;\n';
const LAMP_COLOR = `
  lens = vec3(uv,aSlot);
  vColor *= aSlot > 3.5 ? iLamp.w : aSlot > 2.5 ? iLamp.z : aSlot > 1.5 ? iLamp.y : aSlot > 0.5 ? iLamp.x : 1.0;`;
const LED = `
  if (abs(lens.z - 2.) < .1) {
    vec2 d = abs(lens.xy-.5);
    float relief = smoothstep(.12,.31,max(d.x,d.y));
    float farFade = 1. - smoothstep(.018,.085,gl_FragCoord.w);
    diffuseColor.rgb *= mix(.24 + 1.32*relief,1.,farFade);
  }`;

function patch(mat, key, pars, color, move) {
  mat.onBeforeCompile = (sh) => {
    let v = sh.vertexShader.replace('#include <common>', '#include <common>\n' + pars);
    if (color) v = v.replace('#include <color_vertex>', '#include <color_vertex>\n' + color);
    if (move) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + move);
    if (key === 'fleet-lamp') sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 lens;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + LED);
    sh.vertexShader = v;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
let MATS;
function materials() {
  if (MATS) return MATS;
  const gradientMap = toon(0xffffff).gradientMap;
  const body = (swing) => patch(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap }), 'fleet-body' + swing, SLOT_PARS + (swing ? LIMB_PARS : ''), SLOT_COLOR, swing ? LIMB_MOVE : '');
  const edge = (swing) => { const m = OUTLINE.clone(); return swing ? patch(m, 'fleet-edge', LIMB_PARS, '', LIMB_MOVE) : m; };
  MATS = {
    body: [body(false), body(true)], edge: [edge(false), edge(true)],
    car: patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x4e5d78, shininess: 42 }), 'fleet-car', SLOT_PARS, SLOT_COLOR + GLOSS),
    lamp: patch(new THREE.MeshBasicMaterial({ vertexColors: true }), 'fleet-lamp', LAMP_PARS, LAMP_COLOR, ''),
  };
  return MATS;
}

/* ------------------------------------------------------------------ instanced fleet */
const WHITE = [1, 1, 1], LAMPS_OFF = [0.85, 0.55, 0.4, 0.4];
const colors = new Map();
/** hex → linear rgb triple */
export function rgb(hex) { let c = colors.get(hex); if (!c) { const k = new THREE.Color(hex); colors.set(hex, c = [k.r, k.g, k.b]); } return c; }

export class Fleet {
  constructor(scene, model, max, tex = null) {
    const M = materials(), swing = model.swing ? 1 : 0;
    const attr = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.max = max; this.n = 0; this.half = model.half;
    this.matrix = attr(16); this.c1 = attr(3); this.c2 = attr(3); this.c3 = attr(3); this.lamp = attr(4); this.swing = attr(1);
    this.all = [this.matrix, this.c1, this.c2, this.c3, this.lamp, this.swing];
    this.meshes = [];
    const add = (geo, mat, shadow, receive) => {
      const m = new THREE.InstancedMesh(geo, mat, 0);
      m.instanceMatrix = this.matrix; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = receive; m.matrixAutoUpdate = false;
      scene.add(m); this.meshes.push(m);
    };
    const body = model.body.build();
    body.setAttribute('iC1', this.c1); body.setAttribute('iC2', this.c2); body.setAttribute('iC3', this.c3);
    const edge = model.body.outline(model.edge);
    if (swing) { body.setAttribute('iSwing', this.swing); edge.setAttribute('iSwing', this.swing); }
    add(body, !swing && model.width > .7 ? M.car : M.body[swing], true, true);
    add(edge, M.edge[swing], false, false);
    if (!model.lamps.empty) { const g = model.lamps.build(); g.setAttribute('iLamp', this.lamp); add(g, M.lamp, false, false); }
    if (tex && !model.decal.empty) add(model.decal.build(), Fleet.decalMat ||= new THREE.MeshBasicMaterial({ map: tex }), false, false);
  }

  begin() { this.n = 0; }

  /** queue one instance for this frame */
  put(x, y, z, h, { c1 = WHITE, c2 = WHITE, c3 = WHITE, lamp = LAMPS_OFF, swing = 0, roll = 0, pitch = 0, s = 1 } = {}) {
    if (this.n >= this.max) return;
    const k = this.n++, m = this.matrix.array, o = k * 16;
    // rotation order Y · X · Z (heading, then pitch and roll in the vehicle's own frame)
    const ch = Math.cos(h), sh = Math.sin(h), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    m[o] = (ch * cz + sh * sx * sz) * s; m[o + 1] = cx * sz * s; m[o + 2] = (-sh * cz + ch * sx * sz) * s; m[o + 3] = 0;
    m[o + 4] = (-ch * sz + sh * sx * cz) * s; m[o + 5] = cx * cz * s; m[o + 6] = (sh * sz + ch * sx * cz) * s; m[o + 7] = 0;
    m[o + 8] = sh * cx * s; m[o + 9] = -sx * s; m[o + 10] = ch * cx * s; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.c1.array.set(c1, k * 3); this.c2.array.set(c2, k * 3); this.c3.array.set(c3, k * 3);
    this.lamp.array.set(lamp, k * 4); this.swing.array[k] = swing;
  }

  end() {
    for (const m of this.meshes) { m.count = this.n; m.visible = this.n > 0; }
    if (!this.n) return;
    for (const a of this.all) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

/* ------------------------------------------------------------------ baking one-off groups */
export const bakedToon = () => (materials().static ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap }));
const bakedBasic = () => (materials().flat ||= new THREE.MeshBasicMaterial({ vertexColors: true }));

/**
 * Merge the static meshes of a vehicle group in place: one toon mesh, one outline, one unlit mesh and one mesh
 * per texture. Moving or switchable parts (wheels, lamps, limbs, anything in `keep`) stay as they are.
 */
export function bakeGroup(g, keep = []) {
  const u = g.userData, held = new Set(keep.filter(Boolean));
  for (const k of ['wheels', 'legs', 'revLamps', 'toggles']) for (const o of u[k] || []) held.add(o);
  for (const o of [u.screen, u.arm, u.underglow, u.beacon?.red, u.beacon?.blue]) if (o) held.add(o);
  for (const o of [...(u.indicators?.left || []), ...(u.indicators?.right || [])]) held.add(o);
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3();
  const buckets = new Map(), gone = [];
  const visit = (o) => {
    if (held.has(o) || o.isLight || o.isSprite) return;
    for (const c of [...o.children]) visit(c);
    if (!o.isMesh || Array.isArray(o.material) && !o.geometry.groups.length) return;
    const list = Array.isArray(o.material) ? o.geometry.groups.map(q => [o.material[q.materialIndex], q.start, q.count]) : [[o.material, 0, Infinity]];
    for (const [mat, start, count] of list) {
      const plain = !mat.map && !mat.transparent && mat.side === THREE.FrontSide && (!mat.emissive || mat.emissive.getHex() === 0);
      const key = mat.side === THREE.BackSide ? 'edge' : plain && mat.isMeshToonMaterial ? 'toon' : plain && mat.isMeshBasicMaterial && !u.live?.has(mat) ? 'basic' : mat.map && !mat.transparent ? 'map' + mat.map.uuid : mat.uuid;
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { mat: key === 'toon' ? bakedToon() : key === 'basic' ? bakedBasic() : mat, tint: key === 'toon' || key === 'basic', shadow: key === 'toon' || !!mat.isMeshToonMaterial, p: [], n: [], uv: [], c: [], i: [] });
      const geo = o.geometry, P = geo.attributes.position, Q = geo.attributes.normal, T = geo.attributes.uv, I = geo.index, A = mat.vertexColors && geo.attributes.color;
      M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
      const base = b.p.length / 3, col = mat.color || { r: 1, g: 1, b: 1 };
      for (let k = 0; k < P.count; k++) {
        V.fromBufferAttribute(P, k).applyMatrix4(M); b.p.push(V.x, V.y, V.z);
        if (Q) V.fromBufferAttribute(Q, k).applyMatrix3(N).normalize(); else V.set(0, 1, 0); // outlines carry no normals
        b.n.push(V.x, V.y, V.z);
        b.uv.push(T ? T.getX(k) : 0, T ? T.getY(k) : 0);
        if (A) b.c.push(col.r * A.getX(k), col.g * A.getY(k), col.b * A.getZ(k)); else b.c.push(col.r, col.g, col.b);
      }
      const end = Math.min(start + count, I ? I.count : P.count);
      for (let k = start; k < end; k++) b.i.push(base + (I ? I.getX(k) : k));
    }
    gone.push(o);
  };
  visit(g);
  for (const o of gone) o.parent?.remove(o);
  for (const b of buckets.values()) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    if (b.tint) geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    geo.setIndex(b.i);
    const m = new THREE.Mesh(geo, b.mat);
    m.castShadow = b.shadow; m.receiveShadow = b.shadow;
    g.add(m);
  }
  return g;
}
