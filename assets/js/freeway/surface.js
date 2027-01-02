import * as T from 'three';
import { noise } from '../game/env.js';
import { makeSky } from '../game/sky.js';
import { LANE } from './drive.js';

export const THEMES={
  day:{sky:[0x2867af,0x87c5ef,0xffeed3,0xfffdfa,0xabc5d5,0xfff0c8],fog:0xc5d8de,
    sun:0xffedcb,ambient:0xe5f2ff,key:2.3,fill:1.52,night:0,ground:0x829459},
  dusk:{sky:[0x474f93,0xdd8b83,0xffcb77,0xffc08a,0x996389,0xff9c37],fog:0xdfa377,
    sun:0xff9c48,ambient:0xbebaf3,key:2.45,fill:1.27,night:.44,ground:0x7d7845},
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
  // Silhouettes sit beyond the fogged 3-D hills. Cut the skyline with
  // several scales of ridges, not billboard buildings or an image panorama.
  const layers=[];
  for(let j=0;j<3;j++) {
    const v=[],indices=[];
    for(let i=0;i<=480;i++){
      const q=i/480*2*Math.PI, r=420-25*j;
      const h=42-13*j+12*Math.sin(q*9+j*11)+7*Math.sin(q*19+j*6)+4*Math.sin(q*47+j*31)+2.4*Math.sin(q*111+j);
      v.push(r*Math.sin(q),-70,r*Math.cos(q),r*Math.sin(q),h,r*Math.cos(q));
      if(i){const t=2*i;indices.push(t-2,t-1,t,t,t-1,t+1);}
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(indices);
    const ridge=new T.Mesh(geo,new T.MeshBasicMaterial({fog:false,side:T.DoubleSide}));
    layers.push(ridge);scene.add(ridge);
  }
  let last;
  return (period,heading)=>{
    sky.rotation.y=-heading;
    for(const r of layers)r.rotation.y=-heading;
    if(period===last)return;
    last=period;
    const theme=THEMES[period];
    ['top','mid','hor','lit','dim','glow'].forEach((k,i)=>u[k].value.set(theme.sky[i]));
    u.cover.value=period==='night'?.17:.47;
    u.sun.value=new T.Vector3(-.35,period==='dusk'?.115:.54,-1).normalize();
    layers.forEach((r,j)=>r.material.color.set(theme.fog).lerp(new T.Color(period==='night'?0x081829:0x2c5556),.24+j*.18));
  };
}

// One continuous strip per carriageway. UVs remain in physical road metres
// when the camera moves, so lane paint and asphalt never swim or step.
export function pavement(scene) {
  const n=91, geo=new T.BufferGeometry(), indices=[];
  const pos=new T.BufferAttribute(new Float32Array(n*4*3),3).setUsage(T.DynamicDrawUsage);
  const coord=new T.BufferAttribute(new Float32Array(n*4*3),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('road',coord);
  for(let i=0;i<n-1;i++)for(const o of [0,2]){
    const a=i*4+o;indices.push(a,a+1,a+4,a+1,a+5,a+4);
  }
  geo.setIndex(indices);
  const uniforms={grain:{value:noise()},halfW:{value:0},night:{value:0},driver:{value:0},dusk:{value:0},
    haze:{value:new T.Color()},far:{value:0},progress:{value:0},brake:{value:0},crossing:{value:0}};
  const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 road;
      varying vec3 v;
      varying float depth;
      void main() {
        v=road;
        vec4 p=modelViewMatrix*vec4(position,1.);
        depth=-p.z;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float halfW,night,driver,dusk,far,progress,brake,crossing;
      uniform vec3 haze;
      varying vec3 v;
      varying float depth;
      float stripe(float d,float w,float aa) {
        return (1.-smoothstep(w-aa,w+aa,abs(d)))*min(1.,w*1.8/aa);
      }
      void main() {
        float x=v.x, s=v.y+progress, tunnel=smoothstep(.04,.96,v.z);
        vec3 n=texture2D(grain,vec2(x*.108,s*.0625)).rgb;
        float grit=texture2D(grain,vec2(x,s)*.46875).b;
        float lane=mod(x+halfW,${LANE})-${LANE/2};
        float tracks=1.-smoothstep(.0,.54,abs(abs(lane)-.87));
        float verge=abs(x)-halfW;
        float wear=.9+.23*(n.g-.5)+.38*(grit-.5)+.17*(n.b-.5)-.077*tracks;
        float edge=smoothstep(-.04,.08,verge);
        float aa=clamp(fwidth(x)*.48,.006,.4);
        vec3 color=vec3(.100,.108,.122)*wear;
        color*=1.-edge*.22;
        color*=1.-.10*stripe(abs(lane)-1.79,.055,aa);
        float dash=1.-smoothstep(1.8,2.05,abs(mod(s,10.)-5.));
        float d=abs(lane)-${LANE/2};
        float paint=mix(dash*stripe(d,.083,aa),stripe(abs(d)-.16,.066,aa),tunnel)*step(verge,-.35);
        paint=max(paint,stripe(verge,.097,aa));
        vec3 ink=mix(vec3(.84,.82,.73),vec3(1.,.61,.035),step(x,-halfW+.29));
        color=mix(color,ink*(.68+.33*grit+.14*n.r),paint);
        float dark=max(night,tunnel*.81);
        float shadow=1.-smoothstep(.1,1.34,x+halfW+1.);
        float bridgeShade=(1.-smoothstep(3.5,6.,abs(v.y-crossing)))*(1.-tunnel);
        color*=mix(vec3(1.,.99,.95),vec3(1.12,.76,.61),dusk);
        color*=1.-.53*shadow;
        color*=1.-.42*bridgeShade*(1.-night);
        float light=mix(pow(max(0.,cos(s*.15708)),3.),.5+.5*cos(s*.62832),tunnel);
        color*=mix(vec3(1.),vec3(.145,.19,.29)+light*vec3(.25,.23,.18),dark);
        float beam=1.-smoothstep(1.5,3.7+max(v.y,0.)*.16,abs(x-driver));
        beam*=smoothstep(1.,9.,v.y)*(1.-smoothstep(17.,72.,v.y));
        color+=beam*dark*vec3(.065,.072,.078)*(.4+wear*.65+paint);
        float tail=max(0.,1.-abs(abs(x-driver)-.84));
        color.r+=tail*tail*(.042+.095*brake)*dark*(1.-smoothstep(0.,4.,abs(v.y+2.7)));
        float gleam=smoothstep(5.,100.,depth)*(.08+.15*dusk)*(1.-dark);
        color+=vec3(1.,.86,.73)*gleam*(.25+n.r);
        float f=smoothstep(far*.20,far,depth);
        gl_FragColor=vec4(mix(color,haze,f),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;scene.add(mesh);
  return (trip,at,theme,brake,crossing)=>{
    uniforms.crossing.value=crossing;
    const w=uniforms.halfW.value=trip.lanes*LANE/2, s=trip.s/trip.scale;
    uniforms.night.value=theme.night;uniforms.dusk.value=theme===THEMES.dusk?1:0;
    uniforms.driver.value=trip.x;uniforms.brake.value=Number(brake);
    uniforms.haze.value.copy(scene.fog.color);uniforms.far.value=scene.fog.far;
    uniforms.progress.value=s%640;
    for(let i=0;i<n;i++) {
      const d=(i-5)*5-s%5,p=at(d),bore=trip.route.tunnel(trip.s+d*trip.scale);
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
