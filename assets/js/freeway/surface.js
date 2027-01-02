import * as T from 'three';
import { noise, ENV } from '../game/env.js';
import { makeSky } from '../game/sky.js';
import { LANE } from './drive.js';

export const THEMES={
  day:{sky:[0x164f9c,0x64afea,0xffeed3,0xfffdfa,0xabc5d5,0xfff0c8],fog:0xc5d8de,
    sun:0xfff1da,ambient:0xd5ebff,key:2.68,fill:1.57,night:0,ground:0x829459},
  dusk:{sky:[0x474f93,0xdd8b83,0xffcb77,0xffc08a,0x996389,0xff9c37],fog:0xdfa377,
    sun:0xff9c48,ambient:0xbebaf3,key:2.45,fill:1.27,night:.44,ground:0x7d7845},
  rain:{sky:[0x13243a,0x314d6b,0x7e92a9,0x6c7e94,0x172538,0x6f82ac],fog:0x56687f,
    sun:0xafcbe5,ambient:0xc1d9ff,key:.54,fill:1.13,night:.82,ground:0x344534,rain:true},
  night:{sky:[0x071229,0x133365,0x4b5062,0x445178,0x212d48,0xc3dfff],fog:0x28374b,
    sun:0x8abfff,ambient:0x9dbfff,key:.55,fill:.79,night:1,ground:0x304232}
};
export function skyLight(scene) {
  const sky=makeSky(), u=sky.material.uniforms;
  // The shared city sky normally passes through a final colour transform.
  sky.material.fragmentShader=sky.material.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);',
    'gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n');
  sky.scale.setScalar(.51);
  scene.add(sky);
  // Cool shaded gullies, sunlit folds and a haze falloff toward valley floors.
  // A single vertex-colour strip per ridge keeps the silhouette inexpensive.
  const layers=[];
  for(let j=0;j<3;j++) {
    const v=[],indices=[],colors=[];
    for(let i=0;i<=1024;i++){
      const q=i/1024*2*Math.PI, r=423-26*j;
      const detail=Math.sin(q*97+j*3)+.61*Math.sin(q*213+j)+.4*Math.sin(q*413);
      const h=43-13*j+10*Math.sin(q*9+j*11)+6*Math.sin(q*19+j*6)+3*Math.sin(q*47+j*31)+1.73*detail;
      const fold=Math.sin(q*36+j)*.038+detail*.024;
      for(let l=0;l<3;l++){
        const y=l===0?-60:l===1?h*.42:h;
        const angle=q+Math.sin(q*15+j)*(.013-.0065*l);
        v.push(r*Math.sin(angle),y,r*Math.cos(angle));
        const val=l===0?1.27:l===1?1.08+fold:.9+fold;
        colors.push(val*.95,val,val*1.03);
      }
      if(i)for(const t of [3*i,3*i+1])indices.push(t-3,t-2,t,t,t-2,t+1);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
    const ridge=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}));
    layers.push(ridge);scene.add(ridge);
  }
  let last;
  return (period,heading)=>{
    sky.rotation.y=heading;
    for(const r of layers)r.rotation.y=heading;
    if(period===last)return;
    last=period;
    const theme=THEMES[period];
    ['top','mid','hor','lit','dim','glow'].forEach((k,i)=>u[k].value.set(theme.sky[i]));
    u.cover.value=theme.rain?.93:period==='night'?.17:.38;
    const azimuth=period==='dusk'?4.26:5.45;
    u.sun.value=new T.Vector3(Math.sin(azimuth),period==='dusk'?.17:.86,-Math.cos(azimuth)).normalize();
    layers.forEach((r,j)=>r.material.color.set(theme.fog).lerp(new T.Color(period==='night'?0x081829:0x2c5556),.24+j*.18));
  };
}

// One continuous strip per carriageway. UVs remain in physical road metres
// when the camera moves, so lane paint and asphalt never swim or step.
export function pavement(scene) {
  const n=104, geo=new T.BufferGeometry(), indices=[];
  const pos=new T.BufferAttribute(new Float32Array(n*4*3),3).setUsage(T.DynamicDrawUsage);
  const coord=new T.BufferAttribute(new Float32Array(n*4*3),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('road',coord);
  for(let i=0;i<n-1;i++)for(const o of [0,2]){
    const a=i*4+o;indices.push(a,a+1,a+4,a+1,a+5,a+4);
  }
  geo.setIndex(indices);
  const uniforms={...T.UniformsUtils.clone(T.UniformsLib.lights),
    wet:ENV.wet,mirror:ENV.street,project:ENV.project,reflections:ENV.reflect,sunCast:{value:0},yaw:{value:0},
    grain:{value:noise()},halfW:{value:0},night:{value:0},driver:{value:0},dusk:{value:0},
    haze:{value:new T.Color()},far:{value:0},progress:{value:0},brake:{value:0},crossing:{value:0}};
  const mat=new T.ShaderMaterial({uniforms,lights:true,side:T.DoubleSide,
    vertexShader:`
      #include <shadowmap_pars_vertex>
      attribute vec3 road;
      uniform mat4 project;
      varying vec4 reflected;
      varying vec3 v;
      varying float depth;
      void main() {
        v=road;
        reflected=project*vec4(position,1.);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(position,1.);
        #endif
        vec4 p=modelViewMatrix*vec4(position,1.);
        depth=-p.z;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      #include <common>
      #include <packing>
      #include <shadowmap_pars_fragment>
      uniform sampler2D grain,mirror;
      uniform float wet,reflections,sunCast;
      varying vec4 reflected;
      uniform float halfW,night,driver,dusk,far,progress,brake,crossing,yaw;
      uniform vec3 haze;
      varying vec3 v;
      varying float depth;
      float stripe(float d,float w,float aa) {
        return (1.-smoothstep(w-aa,w+aa,abs(d)))*min(1.,w*1.8/aa);
      }
      void main() {
        float x=v.x, s=v.y+progress, tunnel=smoothstep(.04,.96,v.z);
        vec3 n=texture2D(grain,vec2(x*.108,s*.0625)).rgb;
        vec3 stone=texture2D(grain,vec2(x,s)*.46875).rgb;
        float grit=stone.b;
        float chips=texture2D(grain,vec2(x*.32,s*.125)).b;
        float lane=mod(x+halfW,${LANE})-${LANE/2};
        float tracks=1.-smoothstep(.0,.54,abs(abs(lane)-.87));
        float verge=abs(x)-halfW;
        float wear=.9+.38*(n.g-.5)+.62*(grit-.5)+.29*(n.b-.5)-.105*tracks+.32*(chips-.5);
        wear*=1.-.17*smoothstep(.69,.72,n.r+.1*stone.g);
        float edge=smoothstep(-.04,.08,verge);
        float aa=clamp(fwidth(x)*.48,.006,.4);
        vec3 color=vec3(.106,.116,.133)*wear;
        float joint=abs(mod(s+9.,80.)-40.);
        color*=1.-stripe(joint-.08,.033,aa)*.56;
        color*=1.-stripe(verge-.47,.143,aa)*(.1+.18*step(.21,mod(s,.33)));
        color*=1.-edge*.22;
        color*=1.-.10*stripe(abs(lane)-1.79,.055,aa);
        float dash=1.-smoothstep(1.8,2.05,abs(mod(s,10.)-5.));
        float d=abs(lane)-${LANE/2};
        float paint=mix(dash*stripe(d,.083,aa),stripe(abs(d)-.16,.066,aa),tunnel)*step(verge,-.35);
        paint=max(paint,stripe(verge,.097,aa));
        vec3 ink=mix(vec3(.84,.82,.73),vec3(1.,.61,.035),step(x,-halfW+.29));
        color=mix(color,ink*(.68+.33*grit+.14*n.r),paint);
        // Recessed lane reflectors and compact bright cores seen at night.
        float marker=stripe(verge-.22,.054,aa)*(1.-smoothstep(.06,.16,abs(mod(s+5.,10.)-5.)));
        color=mix(color,vec3(.68,.62,.45),marker);
        float dark=max(night,tunnel*.81);
        float shadow=1.-smoothstep(.1,1.34,x+halfW+1.);
        float bridgeShade=(1.-smoothstep(3.5,6.,abs(v.y-crossing)))*(1.-tunnel);
        color*=mix(vec3(1.,.99,.95),vec3(1.12,.76,.61),dusk);
        color*=1.-.53*shadow;
        color*=1.-.42*bridgeShade*(1.-night);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          if(sunCast>.5 && depth<56.){
            float shade=1.-getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,
              -.00048,1.,vDirectionalShadowCoord[0]);
            color*=mix(vec3(1.),vec3(.43,.53,.68),shade*(1.-smoothstep(35.,56.,depth))*(1.-tunnel));
          }
        #endif
        if(sunCast<.5 && dark<.6){
          float along=abs(mod(s+x*.41+20.,40.)-20.);
          color*=1.-.23*stripe(along,.105,aa)*smoothstep(-halfW,0.,x);
        }
        float light=mix(pow(max(0.,cos(s*.15708)),3.),.5+.5*cos(s*.62832),tunnel);
        color*=mix(vec3(1.),vec3(.145,.19,.29)+light*vec3(.25,.23,.18),dark);
        color+=vec3(.85,.61,.26)*marker*dark;
        float beam=1.-smoothstep(1.5,3.7+max(v.y,0.)*.16,abs(x-driver-yaw*v.y));
        beam*=smoothstep(1.,9.,v.y)*(1.-smoothstep(17.,72.,v.y));
        color+=beam*dark*vec3(.065,.072,.078)*(.4+wear*.65+paint);
        float tail=max(0.,1.-abs(abs(x-driver)-.84));
        color.r+=tail*tail*(.042+.095*brake)*dark*(1.-smoothstep(0.,4.,abs(v.y+2.7)));
        float bands=1./(1.+pow(abs(abs(x)-halfW+.65)*1.85,2.));
        color+=bands*(.19+n.g)*light*dark*vec3(.053,.045,.029);
        float gleam=smoothstep(5.,100.,depth)*(.08+.15*dusk)*(1.-dark);
        color+=vec3(1.,.86,.73)*gleam*(.25+n.r);
        // A brighter Fresnel band between wheel tracks, broken into rough
        // specular streaks by the aggregate. Project world-space reflections.
        float damp=wet*(1.-tunnel);
        if(damp>.003){
          float puddle=smoothstep(.28,.68,n.g+stone.r*.19-tracks*.13);
          float ripple=.46*stone.g+.27*n.b+.27*chips-.5;
          float glancing=smoothstep(-1.,19.,depth);
          vec3 sky=vec3(.088,.145,.217)*(.48+.44*n.g);
          if(reflections>.5){
            vec2 uv=reflected.xy/max(.01,reflected.w)*.5+.5;
            uv+=vec2((grit-.5)*.011,ripple*.24)*(.92-.47*puddle);
            sky=texture2D(mirror,clamp(uv,.002,.998)).rgb;
          }
          float pole=abs(x)-(halfW-1.);
          float lightStrip=1./(1.+pow(abs(pole+ripple)*2.6,2.));
          float pool=1.-smoothstep(3.,18.,abs(mod(s+28.,40.)-20.));
          color=mix(color,color*.64+sky*(.13+.43*glancing+.16*puddle)+
            vec3(.37,.244,.119)*lightStrip*pool*(.45+2.*ripple),damp);
          float trail=1.-smoothstep(.08,.62,abs(abs(x-driver+ripple*.39)-.76));
          color+=vec3(.44,.018,.009)*damp*trail*smoothstep(1.8,2.8,-v.y)*
            (1.-smoothstep(2.8,7.2,-v.y))*(.48+1.1*ripple+brake);
        }
        float f=v.y< -10.?smoothstep(17.,80.,depth):smoothstep(far*.20,far,depth);
        gl_FragColor=vec4(mix(color,haze,f),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geo,mat);mesh.layers.set(1);mesh.receiveShadow=true;mesh.frustumCulled=false;scene.add(mesh);
  return (trip,at,theme,brake,crossing,sunCast,rear)=>{
    uniforms.sunCast.value=Number(sunCast);
    uniforms.crossing.value=crossing;
    const w=uniforms.halfW.value=trip.lanes*LANE/2, s=trip.s/trip.scale;
    uniforms.night.value=theme.night;uniforms.dusk.value=theme===THEMES.dusk?1:0;
    uniforms.driver.value=trip.x;uniforms.yaw.value=Math.tan(trip.yaw);uniforms.brake.value=Number(brake);
    uniforms.haze.value.copy(scene.fog.color);uniforms.far.value=scene.fog.far;
    uniforms.progress.value=s%640;
    const rows=rear?n:n-13;
    geo.setDrawRange(0,12*(rows-1));
    for(let i=0;i<rows;i++) {
      const d=(i-(rear?18:5))*5-s%5,p=at(d),bore=trip.route.tunnel(trip.s+d*trip.scale);
      const put=(j,x,u,y=0)=>{
        pos.setXYZ(i*4+j,p.x+Math.cos(p.yaw)*x,p.y+y,-p.z+Math.sin(p.yaw)*x);
        coord.setXYZ(i*4+j,u,d,bore?1:0);
      };
      put(0,-w-1.35,-w-1.35);put(1,w+2.7,w+2.7);
      const offset=-2*w-2.7;
      put(2,offset-w-2.65,w+2.65,bore?-12:0);put(3,offset+w+1.34,-w-1.34,bore?-12:0);
    }
    pos.needsUpdate=coord.needsUpdate=true;
  };
}
