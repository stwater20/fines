// 座艙內裝：表皮與烤漆共用環境反射。隨座椅、方向盤、撥桿等各自的
// 轉軸合併靜態零件，避免每條縫線、每顆按鍵都多一次 draw call。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 表皮、髮絲金屬、烤漆使用同一著色器。亮部由當下日照、路燈及後方街景
// 取樣，車內與車外共用既有的後視鏡，不多畫一次街道。
const source = new THREE.MeshBasicMaterial({ vertexColors: true });
export function createFinish(rear) {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: {
      rear: { value: rear }, sunDir: { value: new THREE.Vector3() },
      sunlight: { value: new THREE.Color() }, sky: { value: new THREE.Color() },
      lamp: { value: new THREE.Color() }, lampPos: { value: new THREE.Vector3() },
      meter: { value: new THREE.Vector3() }, night: { value: 0 }, wet: { value: 0 },
    },
    vertexShader: `
      attribute vec3 finish;
      varying vec3 p, n, base, surface, localPos;
      void main(){
        p = (modelMatrix * vec4(position,1.)).xyz;
        n = mat3(modelMatrix) * normal;
        base = color; surface = finish; localPos = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D rear;
      uniform vec3 sunDir, sunlight, sky, lamp, lampPos, meter;
      uniform float night, wet;
      varying vec3 p, n, base, surface, localPos;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
        q += dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main() {
        vec3 V = normalize(cameraPosition-p), N = normalize(n);
        float gloss = surface.x, spec = surface.y;
        float grain = hash(floor((localPos.xy+localPos.z*vec2(.783,.56))*920.))-.5;
        float flake = mix(grain,hash(gl_FragCoord.xy)-.5,.27);
        float leather = step(.5,surface.z)*(1.-step(1.5,surface.z));
        N = normalize(N + flake*leather*vec3(.12,.09,.02));
        vec3 R = reflect(-V,N);
        float edge = pow(1.-clamp(dot(V,N),0.,1.),3.);
        vec3 toLamp = lampPos - p, toPanel = meter-p;
        vec3 L = normalize(toLamp);
        vec3 amber = lamp/(1.+dot(toLamp,toLamp)*.29);
        vec3 blue = vec3(.24,.62,1.)*night/(1.+dot(toPanel,toPanel)*20.);
        float up = max(0.,N.y), direct = max(0.,dot(N,sunDir));
        float open = smoothstep(.63,1.23,p.z);
        vec3 irradiance = sky * (.28+.63*up+.22*abs(N.x)) + vec3(.059,.063,.086);
        irradiance += sunlight*direct*(.18+.64*open) + amber*max(0.,dot(N,L));
        irradiance += blue*.47*max(0.,dot(N,normalize(toPanel)));
        // 天窗及兩側流動光帶在金屬、皮革上形成寬窄不同的高光。
        float band = abs(R.y - .20 + .12*R.x);
        float crease = 1.-smoothstep(.01,.36-.29*gloss,band);
        vec3 highlight = mix(vec3(.27,.35,.45),vec3(.98,.82,.62),smoothstep(-.65,.65,R.x));
        highlight *= .16 + .65*crease + .42*pow(abs(R.x),12.);
        highlight += sky*(.08+.53*max(0.,R.y));
        highlight += sunlight*pow(max(dot(R,sunDir),0.),9.+gloss*144.);
        highlight += amber*pow(max(dot(R,L),0.),5.+gloss*66.)*3.;
        highlight += blue*max(.0,dot(R,normalize(toPanel)));
        // 油漆清漆層反射燈箱與樓面，雨天反光更強。
        if (surface.z > 1.5) {
          vec2 coord = clamp(vec2(.5+.49*R.x,.50+.46*R.y),.0,1.);
          vec3 city = texture2D(rear,coord).rgb;
          highlight += (.65+.55*wet)*city + sky*max(0.,R.y);
          irradiance *= .70;
        }
        vec3 rgb = base * irradiance + highlight * (spec + edge*(.06+.14*gloss));
        rgb *= 1.+flake*mix(.06,.36,leather);
        gl_FragColor = vec4(rgb,1.);
        #include <colorspace_fragment>
      }`,
  });
}
export function lightFinish(cabin, night, wet) {
  const u = cabin.finish.uniforms;
  u.sky.value.copy(cabin.hemi.color).multiplyScalar(cabin.hemi.intensity*.52);
  u.sunDir.value.copy(cabin.sun.position).normalize();
  u.sunlight.value.copy(cabin.sun.color).multiplyScalar(cabin.sun.intensity*.53);
  u.lampPos.value.copy(cabin.street.position);
  u.lamp.value.copy(cabin.street.color).multiplyScalar(cabin.street.intensity*.42);
  u.meter.value.copy(cabin.glow.position);
  u.night.value = night; u.wet.value = wet;
}

export const polished = color => ({ color, finish: [.86,.17,0] });
export const enamel = color => ({ color, finish: [.99,.077,2] });
export const leather = color => ({ color, finish: [.34,.023,1] });
export function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  if (!mat.isMaterial) {
    const c = new THREE.Color(mat.color ?? mat), n = geo.getAttribute('position').count;
    const colors = new Float32Array(n * 3), coatings = new Float32Array(n*3);
    const profile = mat.finish ?? [.52,.012,0];
    for (let i = 0; i < n; i++) {
      c.toArray(colors, i*3);
      coatings.set(profile,i*3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('finish', new THREE.BufferAttribute(coatings, 3));
    geo.deleteAttribute('uv');
    mat = source;
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); parent.add(m); return m;
}

// 每一組會動的零件各自合併，只保留所需的轉軸。
export function bake(group, finish) {
  const meshes = [];
  for (const child of group.children) {
    if (child.isGroup) bake(child, finish);
    if (child.material === source) meshes.push(child);
  }
  if (meshes.length) {
    const geometries = meshes.map(m => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      g.applyMatrix4(m.matrix);
      // 反向縮放用於左右鏡殼，合併前必須同步翻面。
      if (m.matrix.determinant() < 0) for (const a of Object.values(g.attributes)) {
        for (let j=0;j<a.count;j+=3) {
          const x=a.getX(j), y=a.getY(j), z=a.getZ(j);
          a.setXYZ(j,a.getX(j+1),a.getY(j+1),a.getZ(j+1)); a.setXYZ(j+1,x,y,z);
        }
      }
      return g;
    });
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
    group.remove(...meshes);
    group.add(new THREE.Mesh(geometry, finish));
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
