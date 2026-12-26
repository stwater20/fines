import * as T from 'three';
import { offset } from './road.js';

const TAU = 2 * Math.PI;
const N = 24, R = 33;
const polar = (r, a, z = 0) => [r * Math.cos(a), r * Math.sin(a), z];
const hub = [0, 0];
const palette = [0x7affff, 0x39bcff, 0x9c60ff, 0xff42aa, 0xffb35a, 0xff69aa, 0x9f70ff, 0x49fcd7].map(c => new T.Color(c));
function neon(angle) {
  const n = (angle / TAU + 1) * palette.length, i = Math.floor(n);
  return palette[i % palette.length].clone().lerp(palette[(i + 1) % palette.length], n - i);
}

// A vertex revolves around the axle with its anchor. Steel supports use
// (0,0), the rim uses its own coordinates, and each cabin shares one pivot.
function batch(parent, spin, glow) {
  const vertices = [], anchors = [], rgb = [], uv = [], index = [];
  function quad(points, tint, pivot, disc = false) {
    const n = vertices.length / 3;
    for (const p of points) {
      const a = pivot || p;
      anchors.push(a[0], a[1]);
      vertices.push(...p);
      rgb.push(tint.r, tint.g, tint.b);
    }
    const u = disc ? 1 : 0;
    uv.push(-u,-1, u,-1, u,1, -u,1);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  function line(a, b, w, tint, pivot) {
    const dx = b[0]-a[0], dy = b[1]-a[1], k = w / (2 * Math.hypot(dx,dy));
    const at = (p,s) => [p[0]-s*dy*k,p[1]+s*dx*k,p[2]];
    quad([at(a,-1),at(b,-1),at(b,1),at(a,1)],tint,pivot);
  }
  function halo([x,y,z], r, tint, pivot) {
    quad([[x-r,y-r,z],[x+r,y-r,z],[x+r,y+r,z],[x-r,y+r,z]],tint,pivot,true);
  }
  function finish() {
    const geo = new T.BufferGeometry();
    geo.setIndex(index);
    for (const [name, array, size] of [['position',vertices,3],['anchor',anchors,2],['color',rgb,3],['uv',uv,2]]) {
      geo.setAttribute(name, new T.Float32BufferAttribute(array,size));
    }
    // Includes the swept volume of the hanging gondolas. The wheel can be
    // several kilometres away and should be culled in both camera views.
    geo.boundingSphere = new T.Sphere(new T.Vector3(), 44);
    const material = new T.ShaderMaterial({
      uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), spin },
      vertexColors: true, side: T.DoubleSide, fog: true, transparent: glow,
      blending: glow ? T.AdditiveBlending : T.NormalBlending, depthWrite: !glow,
      vertexShader: `
        #include <fog_pars_vertex>
        attribute vec2 anchor;
        uniform vec2 spin;
        varying vec3 tint;
        varying vec2 fall;
        void main() {
          vec3 p = position;
          p.xy += mat2(spin.x, -spin.y, spin.y, spin.x) * anchor - anchor;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mvPosition;
          tint = color;
          fall = uv;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        varying vec3 tint;
        varying vec2 fall;
        void main() {
          gl_FragColor = vec4(tint,1.);
          #include <colorspace_fragment>
          ${glow ? `
            gl_FragColor.a = .58 * pow(max(0., 1. - length(fall)), 2.);
            #ifdef FOG_EXP2
              gl_FragColor.a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
            #endif
          ` : '#include <fog_fragment>'}
        }`,
    });
    material.forceSinglePass = true;
    parent.add(new T.Mesh(geo, material));
  }
  return { line, quad, halo, finish };
}

export function createWheel(scene, x, z) {
  const root = new T.Group(), spin = {value: new T.Vector2(1,0)};
  root.position.set(x,23,z);
  root.rotation.y = Math.atan2(offset(-z) - x, 190);
  scene.add(root);
  const frame = batch(root,spin,false), light = batch(root,spin,true);
  const steel = new T.Color(0x6579a8), dark = new T.Color(0x182140);
  const white = new T.Color(0xe8fcff), ice = new T.Color(0x53eaff);
  // Paired A-frames and construction lights on the quay.
  for (const s of [-1,1]) {
    frame.quad([[s*14,-36,-7],[s*14,-36,7],[s*14,-35,7],[s*14,-35,-7]],steel,hub);
    for (const f of [-1,1]) {
      const foot = [s*14,-36,f*7], top = [0,0,f*3];
      frame.line(foot,top,1.84,steel,hub);
      frame.line([s*14,-36,f*7.1],[0,0,f*3.1],.36,ice,hub);
    }
  }
  frame.line([-19,-35.6,7.5],[19,-35.6,7.5],1.1,dark,hub);
  frame.line([-19,-35.1,7.6],[19,-35.1,7.6],.16,ice,hub);
  for (let j=0;j<N*4;j++) {
    const a = j * TAU / (N*4), b = (j+1) * TAU / (N*4), tint = neon(a);
    const ring = (r,h,w,c) => frame.quad([polar(r-w,a,h),polar(r-w,b,h),polar(r+w,b,h),polar(r+w,a,h)],c);
    ring(R,-1.24,.17,steel);
    ring(R,1.24,.28,tint);
    ring(R-2.45,1.24,.14,tint);
    ring(2.5,3.3,.26,tint);
    frame.quad([polar(0,a,3.24),polar(1.95,a,3.24),polar(1.95,b,3.24),polar(0,b,3.24)],white);
    light.line(polar(R,a,1.3),polar(R,b,1.3),4.4,tint);
    if (j%2===0) {
      frame.line(polar(R,a,1.24),polar(R-2.45,b,1.24),.16,white);
      frame.line(polar(R-2.45,a,1.24),polar(R,b,1.24),.14,steel);
    }
    if (j%4) continue;
    const pivot = polar(R,a), [px,py] = pivot;
    // Paired cables and a coloured spoke. The rim also has transverse ties.
    frame.line(polar(2,a,1.1),polar(R-2.45,a,1.1),.24,tint);
    frame.line(polar(2,a,-1.1),polar(R,a+TAU/N,-1.1),.14,steel);
    frame.line(polar(R,a,1.2),polar(R-.36,a,-1.2),.52,ice);
    light.line(polar(2,a,1.2),polar(R-2.45,a,1.2),1.6,tint);
    light.halo([px,py,1.45],3.5,tint,pivot);
    // Suspended cabins with curved glazing, roof and luminous floor band.
    const point = (r,y,k) => [px+r*Math.cos(k),py+y,r*Math.sin(k)];
    for (let i=0;i<8;i++) {
      const u=i*TAU/8, v=(i+1)*TAU/8;
      const band = (r,y,r2,y2,c) => frame.quad([point(r,y,u),point(r,y,v),point(r2,y2,v),point(r2,y2,u)],c,pivot);
      band(.18,0,1.33,-.55,tint);
      band(1.33,-.55,1.3,-1.58,i%3 ? dark : white);
      band(1.3,-1.58,.8,-2.34,tint);
    }
  }
  light.halo([0,0,3.5],8,ice,hub);
  frame.finish(); light.finish();
  return time => spin.value.set(Math.cos(time*.053), Math.sin(time*.053));
}
