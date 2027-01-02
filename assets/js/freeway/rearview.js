import * as T from 'three';
import { ENV } from '../game/env.js';

// Use the same traffic simulation and road cross-section for the rear camera.
// Render the narrow texture at most 25 times/s, including on high refresh displays.
export function rearView(renderer,world) {
  const lens=new T.PerspectiveCamera(18,4.25,.5,500);
  lens.layers.enable(1);
  const target=new T.WebGLRenderTarget(408,96);
  const overlay=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,3);
  ortho.position.z=1;
  const glass=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{rear:{value:target.texture}},
    depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D rear;
      void main(){
        vec2 q=abs(st-.5)*vec2(4.25,1.);
        float d=length(max(q-vec2(2.00,.375),0.))-.125;
        if(d>0.)discard;
        vec3 v=texture2D(rear,vec2(1.-st.x,st.y)).rgb;
        v=v*vec3(.75,.91,.98)+vec3(.007,.012,.016);
        float border=min(min(.5-q.y,2.125-q.x),-d);
        v*=.85+.15*smoothstep(.04,.32,border);
        vec3 trim=mix(vec3(.018,.021,.027),vec3(.17,.19,.23),1.-smoothstep(0.,.019,border));
        gl_FragColor=vec4(mix(trim,v,smoothstep(.054,.064,border)),1.);
        #include <colorspace_fragment>
      }`
  }));
  overlay.add(glass);
  let last,previous;
  return (trip,grade,canvas)=>{
    if(previous!==trip||trip.elapsed-last>=.04){
      const {near,far}=world.fog,reflect=ENV.reflect.value;
      world.fog.near=19;world.fog.far=80;ENV.reflect.value=0;
      lens.position.set(trip.x,1.61,1.8);
      lens.lookAt(trip.x-12*trip.yaw,.38-24*grade,24);
      renderer.setRenderTarget(target);
      renderer.render(world,lens);
      renderer.setRenderTarget(null);
      world.fog.near=near;world.fog.far=far;ENV.reflect.value=reflect;
      previous=trip;last=trip.elapsed;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight,half=Math.min(167,w*.14);
    glass.scale.set(half*2/w,half*2/4.25/h,1);
    glass.position.y=1-glass.scale.y-2*Math.min(w*.02,26)/h;
    renderer.autoClear=false;
    renderer.render(overlay,ortho);
    renderer.autoClear=true;
  };
}
