import * as T from 'three';
import { rng } from '../game/kit.js';
import { ENV } from '../game/env.js';

// A small off-screen view reflected about the road's tangent plane. Move the
// near clip plane onto the pavement so earth and bridge piers below it cannot
// occlude the reflections. No second pass in dry weather or power-saving mode.
export function wetView(renderer,scene) {
  const reflected=new T.PerspectiveCamera(), up=new T.Vector3(), look=new T.Vector3();
  const plane=new T.Plane(), clip=new T.Vector4(), q=new T.Vector4();
  let target;
  return (cam,grade,enabled)=>{
    ENV.reflect.value=0;
    if(!enabled)return;
    const w=Math.round(360*Math.sqrt(cam.aspect)),h=Math.round(w/cam.aspect);
    if(!target)target=new T.WebGLRenderTarget(w,h);
    target.setSize(w,h);
    up.set(0,Math.cos(grade),Math.sin(grade));
    reflected.position.copy(cam.position).reflect(up);
    cam.getWorldDirection(look).reflect(up);
    reflected.up.copy(cam.up).reflect(up).negate();
    reflected.lookAt(look.add(reflected.position));
    reflected.updateMatrixWorld();
    const P=reflected.projectionMatrix.copy(cam.projectionMatrix), m=P.elements;
    plane.set(up,.035).applyMatrix4(reflected.matrixWorldInverse);
    clip.set(...plane.normal,plane.constant);
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    clip.multiplyScalar(2/clip.dot(q));
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
    ENV.project.value.multiplyMatrices(P,reflected.matrixWorldInverse);
    // Neither the wet road nor precipitation is part of layer zero.
    renderer.setRenderTarget(target);renderer.render(scene,reflected);renderer.setRenderTarget(null);
    ENV.street.value=target.texture;ENV.reflect.value=1;
  };
}

// Rain falls in world space. Camera speed adds an apparent forward streak.
export function weather(scene) {
  const r=rng(724),geo=new T.BufferGeometry(),v=[],alpha=[];
  for(let i=0;i<2300;i++){
    const x=r.range(-17,17),y=r.range(0,13),z=r.range(0,44);
    v.push(x,y,z,x,y,z);alpha.push(-.12,r.range(.18,.56));
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('end',new T.Float32BufferAttribute(alpha,1));
  const uniforms={time:ENV.time,speed:{value:0},travel:{value:0},density:{value:0}};
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute float end;
      uniform float speed,time,travel,density;
      varying float amount;
      void main(){
        vec3 p=position;
        p.x=mod(p.x+time*1.45+17.,34.)-17.;
        p.z=mod(p.z+travel,44.)-34.;
        p.y=mod(p.y-time*15.,13.);
        float t=max(end,0.);
        p+=t*vec3(.1,-1.,speed*.065);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        amount=abs(end)*density*smoothstep(1.,5.,-mv.z)*(1.-smoothstep(18.,34.,-mv.z));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying float amount;
      void main(){gl_FragColor=vec4(.77,.89,.98,amount*.62);}`
  }));
  rain.frustumCulled=false;rain.layers.set(1);scene.add(rain);
  const mist=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{grain:ENV.noise,time:ENV.time},
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D grain;
      uniform float time;
      void main(){
        float cloud=texture2D(grain,st*.8-vec2(0.,time*.42)).g;
        float a=(1.-smoothstep(.04,.5,length(st-.5)))*cloud;
        gl_FragColor=vec4(.60,.70,.78,a*.51);
      }`
  }),40);
  mist.frustumCulled=false;mist.layers.set(1);scene.add(mist);
  const matrix=new T.Matrix4();
  return (trip,pos,low,intensity)=>{
    rain.visible=intensity>.01;
    mist.count=0;mist.visible=false;
    if(!rain.visible)return;
    uniforms.travel.value=trip.s/trip.scale%44;uniforms.density.value=intensity;
    uniforms.speed.value=trip.speed/3.6;
    geo.setDrawRange(0,low?1350:4600);
    return (d,x,dir,truck)=>{
      if(dir<0||d<-5||d>(low?43:84)||mist.count>=40||trip.route.tunnel(trip.s+d*trip.scale))return;
      const p=pos(d-(truck?5.2:3.1));
      for(const side of [-1,1]){
        const ox=x+side*(truck?1.08:.77);
        matrix.makeScale(truck?2.4:1.86,truck?1.85:1.22,1);
        matrix.setPosition(p.x+Math.cos(p.yaw)*ox,p.y+.32,-p.z+Math.sin(p.yaw)*ox);
        mist.setMatrixAt(mist.count++,matrix);
      }
      mist.visible=true;mist.instanceMatrix.needsUpdate=true;
    };
  };
}
