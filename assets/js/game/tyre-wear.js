// Tyre wear follows the actual bends of Xinyi's main roads. Keep both tracks
// on a single ribbon per lane, between the lines at the two intersections.
import * as THREE from 'three';
import { Geo } from './kit.js';
import { noise } from './env.js';

export function tyreWear(scene, map, height) {
  const strips = new Geo();
  for (const way of map.ways) {
    if (!way?.e.major || way.m1 - way.m0 < 10) continue;
    const { e, m0, m1 } = way;
    const bends = e.cum.map(s => way.back ? way.L - s : s).filter(s => s > m0 && s < m1);
    if (way.back) bends.reverse();
    const span = Math.min(1.42, e.lw * .46);
    for (let i = 0; i < way.n; i++) {
      const mid = map.lane(way, i);
      const at = (s, side) => {
        const [x, z] = map.at(way, s, mid + side * span);
        return [x, height, z];
      };
      let a = m0;
      for (const b of [...bends, m1]) {
        strips.quad(at(a, -1), at(a, 1), at(b, 1), at(b, -1), [0, (a - m0) / (m1 - m0), 1, (b - m0) / (m1 - m0)]);
        a = b;
      }
    }
  }
  if (strips.empty) return;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { grit: { value: noise() } },
    vertexShader: `varying vec2 lane;
      varying vec2 ground;
      void main() {
        lane = uv;
        ground = position.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec2 lane;
      varying vec2 ground;
      uniform sampler2D grit;
      void main() {
        vec2 grain = texture2D(grit, ground / 26.).rg - .5;
        float x = abs(lane.x - .5 + grain.x * .065);
        float pair = 1. - smoothstep(.034, .205, abs(x - .273));
        float ends = smoothstep(0., .12, min(lane.y, 1. - lane.y));
        float fade = smoothstep(.012, .04, gl_FragCoord.w);
        gl_FragColor = vec4(.009,.011,.015, (.21 + grain.y * .34) * pair * ends * fade);
      }`,
  });
  scene.add(strips.mesh(material, { receive: false }));
}
