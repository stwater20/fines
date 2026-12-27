// 座艙內裝：表皮與烤漆共用環境反射。隨座椅、方向盤、撥桿等各自的
// 轉軸合併靜態零件，避免每條縫線、每顆按鍵都多一次 draw call。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let env;
function studio() {
  if (env) return env;
  const faces = [];
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 64);
    for (const [p, color] of [[0,'#44506b'], [.21,'#193050'], [.23,'#c5e9ff'], [.26,'#172338'], [.47,'#55678e'], [.52,'#141922'], [.8,'#080a12'], [.9,'#162137'], [1,'#090b10']]) sky.addColorStop(p,color);
    g.fillStyle = i === 2 ? '#44506b' : i === 3 ? '#090b10' : sky;
    g.fillRect(0, 0, 64, 64);
    faces.push(c);
  }
  env = new THREE.CubeTexture(faces);
  env.colorSpace = THREE.SRGBColorSpace;
  env.needsUpdate = true;
  return env;
}

const surfaces = new Map();
// 顏色可合併到頂點。亮面零件才需要鏡面貼圖。
function surface(gloss) {
  if (surfaces.has(gloss)) return surfaces.get(gloss);
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, specular: gloss ? 0x647088 : 0x242635, shininess: gloss ? 55 : 20 });
  if (gloss) { m.envMap = studio(); m.combine = THREE.AddOperation; m.reflectivity = .24; }
  surfaces.set(gloss, m);
  return m;
}

export const polished = color => ({ color, gloss: true });
export function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  if (!mat.isMaterial) {
    const c = new THREE.Color(mat.color ?? mat), n = geo.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i*3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mat = surface(!!mat.gloss);
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); parent.add(m); return m;
}

export function bake(group) {
  const buckets = new Map();
  for (const child of group.children) {
    if (child.isGroup) bake(child);
    if (!child.isMesh || !child.material.vertexColors) continue;
    if (!buckets.has(child.material)) buckets.set(child.material, []);
    buckets.get(child.material).push(child);
  }
  for (const [mat, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map(m => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      return g.applyMatrix4(m.matrix);
    });
    const geometry = mergeGeometries(geometries);
    group.remove(...meshes);
    group.add(new THREE.Mesh(geometry, mat));
  }
  return group;
}
export const slab = (p, w, h, d, mat, x, y, z) => part(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const rounded = (p, w, h, d, r, mat, x, y, z) => part(p, new RoundedBoxGeometry(w,h,d,1,r), mat, x,y,z);

export function beam(parent, a, b, w, d, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = rounded(parent, w, A.distanceTo(B), d, Math.min(w,d)*.22, mat, 0, 0, 0);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return m;
}
export function pipe(parent, pts, r, mat) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  return part(parent, new THREE.TubeGeometry(c, pts.length*3, r, 8), mat);
}
export function oval(parent, mat, x, y, z, w, h, d) {
  const mesh = part(parent, new THREE.SphereGeometry(1, 18, 12), mat, x, y, z);
  mesh.scale.set(w,h,d);
  return mesh;
}
export function glassOf(w, h, u0, u1, v0, v1, mat, r = 0) {
  const x = w/2, y = h/2, s = new THREE.Shape();
  s.moveTo(-x+r, -y); s.lineTo(x-r,-y); s.quadraticCurveTo(x,-y,x,-y+r);
  s.lineTo(x,y-r); s.quadraticCurveTo(x,y,x-r,y);
  s.lineTo(-x+r,y); s.quadraticCurveTo(-x,y,-x,y-r);
  s.lineTo(-x,-y+r); s.quadraticCurveTo(-x,-y,-x+r,-y);
  const g = r ? new THREE.ShapeGeometry(s, 5) : new THREE.PlaneGeometry(w, h);
  const { position, uv } = g.attributes;
  for (let k=0;k<uv.count;k++) uv.setXY(k, u1+(u0-u1)*(position.getX(k)/w+.5), v0+(v1-v0)*(position.getY(k)/h+.5));
  return new THREE.Mesh(g, mat);
}
