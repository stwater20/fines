import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// The entire 3D frame (including the mirrors) stays linear until this pass.
// Compress bright lamps gently, keeping detail in shaded shopfronts and dark paint.
export function cityOutput() {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform sampler2D tDiffuse;
      varying vec2 vUv;
      void main() {
        vec3 c = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec2 r = vUv - 0.5;
        float exposure = 1.13 - 0.36 * dot(r, r);
        c = mix(vec3(lum), c, 0.933) * exposure;
        c *= 0.79 + 0.27 * smoothstep(0.0, 0.24, lum);
        vec3 highlights = max(c - 0.65, vec3(0.0));
        c = min(c, vec3(0.65)) + 0.35 * highlights / (highlights + 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
