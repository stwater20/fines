import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { ENV } from './env.js';

// The entire 3D frame (including the mirrors) stays linear until this pass.
// Compress bright lamps gently, keeping detail in shaded shopfronts and dark paint.
export function cityOutput() {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, pulse: { value: [0, 0, -1, 1] } },
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform sampler2D tDiffuse;
      uniform float night, wet;
      uniform vec4 pulse;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        if (pulse.z >= 0.) {
          vec2 delta = uv - pulse.xy;
          float radius = length(delta * vec2(pulse.w,1.));
          float wave = radius - 1.35*pulse.z;
          float falloff = (1.-smoothstep(.0,.065,abs(wave))) * (1.-smoothstep(.09,.49,pulse.z));
          uv -= delta * (.045 * falloff);
        }
        vec3 c = max(texture2D(tDiffuse, uv).rgb, vec3(0.0));
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec2 r = vUv - 0.5;
        float exposure = 1.13 - 0.36 * dot(r, r);
        float twilight = (1. - smoothstep(.0, .38, abs(night - .45))) * (1. - wet);
        float shade = 1. - smoothstep(.018, .35, lum);
        // Keep the light of the shops warm against cooler shadows on the pavement.
        vec3 split = mix(vec3(1.05, 1., .94), vec3(.87, .96, 1.19), shade);
        c *= mix(vec3(1.), split, .86 * night + .5 * twilight);
        c *= mix(vec3(1.), vec3(.87, 1.02, 1.08), wet * shade);
        c = mix(vec3(lum), c, 1.01 - .105 * wet) * exposure;
        c *= 0.79 + 0.27 * smoothstep(0.0, 0.24, lum);
        vec3 highlights = max(c - 0.65, vec3(0.0));
        c = min(c, vec3(0.65)) + 0.35 * highlights / (highlights + 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  // ShaderPass clones its uniforms. Bind the live environment after cloning.
  pass.uniforms.night = ENV.night;
  pass.uniforms.wet = ENV.wet;
  return pass;
}
