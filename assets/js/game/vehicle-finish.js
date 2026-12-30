// View-dependent paint and glazing for the player's car. A shared reflection
// strip is much cheaper here than rendering six extra street views per frame.
import * as T from 'three';
import { ENV } from './env.js';
import { canvasTex } from './toon.js';

let strip, enamel;
function cityStrip() {
  if (strip) return strip;
  strip = canvasTex(1024, 256, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#6089e3'); sky.addColorStop(.5, '#c0eefc');
    sky.addColorStop(.74, '#fff6e2'); sky.addColorStop(1, '#354257');
    ctx.fillStyle = sky;
    ctx.fillRect(0,0,w,h);
    for (let i=0; i<32; i++) {
      const x=i*32, y=72+(i*47)%96;
      ctx.fillStyle = ['#3f5a80','#667ba1','#425774','#536385'][i%4];
      ctx.fillRect(x,y,32,140);
      ctx.fillStyle = '#1f2e48';
      ctx.fillRect(x,y,32,3);
      for (let j=0; j<9; j++) for (let k=0; k<3; k++) {
        ctx.fillStyle = (i*5+j*7+k*23)%9 < 3 ? '#ffe8b9' : '#263854';
        ctx.fillRect(x+3+10*k,y+6+11*j,6,6);
      }
      if (i%3===0) {
        ctx.fillStyle = i%2 ? '#ff7393' : '#60f3fa';
        ctx.fillRect(x,y,3,126);
      }
    }
    ctx.fillStyle = '#344160'; ctx.fillRect(0,199,w,57);
  });
  strip.wrapS = T.RepeatWrapping;
  return strip;
}

// The strip turns with the reflected ray, shifting slowly past the car as it
// travels. The signed pane UVs select the dark glass reflection response.
export function coachwork() {
  if (enamel) return enamel;
  const mat = new T.MeshPhongMaterial({
    vertexColors: true, shininess: 80, specular: 0x566480,
  });
  enamel = mat;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { cityStrip: {value: cityStrip()}, night: ENV.night, wet: ENV.wet, sheen: ENV.sheen });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 pane; varying vec3 panel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npane = uv; panel = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec2 pane;
      varying vec3 panel;
      uniform sampler2D cityStrip;
      uniform float night, wet;
      uniform vec3 sheen;
    `).replace('#include <opaque_fragment>', `
      vec3 ray = normalize(vViewPosition);
      vec3 worldN = inverseTransformDirection(normal, viewMatrix);
      vec3 r = inverseTransformDirection(reflect(-ray,normal),viewMatrix);
      float edge = pow(1. - clamp(dot(ray,normal),0.,1.),3.);
      float scroll = dot(cameraPosition.xz,vec2(.0037,.0023));
      float azimuth = atan(r.z,r.x) * .159155 + scroll;
      bool window = pane.x < -.5;
      float horizontal = pane.y-.5;
      if (window) {
        vec3 view = inverseTransformDirection(vec3(0.,0.,-1.),viewMatrix);
        azimuth = atan(view.z,view.x)*.159155+scroll + horizontal*(.214+.067*(pane.x+1.5));
      }
      float elevation = window ? .48 + .43*(pane.x+1.5) + .078*r.y - horizontal*horizontal*.25 : .40+.44*r.y;
      vec2 st = vec2(azimuth,clamp(elevation,.02,.97));
      vec3 city = texture2D(cityStrip,st,window ? 1.45 : .7).rgb;
      vec3 highlights = city * (.22+smoothstep(.52,.95,max(city.r,city.b))) * vec3(1.,.86,.88);
      city = mix(city,highlights*.65,night);
      if (window) {
        float defrost = .008 * smoothstep(.95,1.,fract(pane.x*11.));
        float bevel = smoothstep(0.,.065,min(.5-abs(horizontal),.5-abs(pane.x+1.5)));
        outgoingLight = diffuseColor.rgb * mix(.57,.19,night) + city*(.16+.17*edge)*bevel;
        outgoingLight += sheen * bevel * smoothstep(.2, .9, elevation) * (.085 + .065*edge);
        outgoingLight += sheen * (.026+.056*wet) + vec3(defrost);
      } else {
        float gloss = smoothstep(.03,.31,length(diffuseColor.rgb));
        float fresnel = .056 + .27*edge + wet*.06;
        float glaze = .65+.35*smoothstep(.25,.86,panel.y);
        outgoingLight *= .84*glaze;
        outgoingLight += (city*fresnel + sheen*.024)*gloss;
        outgoingLight += diffuseColor.rgb * (.051+.17*night)*glaze;
        // Clear coat catches a thin ribbon of sky on the shoulder of the body.
        float band = 1. - smoothstep(.0, .16, abs(r.y - .24));
        outgoingLight += gloss * glaze * (band * .105 + .045 * edge) * (sheen + .28 * city);
      }
      // Rain beads use panel space and stay on the vehicle as it moves. Fade the
      // pattern at distance before individual highlights become subpixel noise.
      if (wet > .02 && panel.y > .44 && length(vViewPosition) < 12.) {
        vec3 area = abs(cross(dFdx(panel), dFdy(panel)));
        vec2 surface = area.y > max(area.x, area.z) ? panel.xz : (area.x > area.z ? panel.zy : panel.xy);
        vec2 cell = surface * 33.;
        vec2 id = floor(cell);
        vec3 h = fract(id.xyx * vec3(.1031, .1030, .0973));
        h += dot(h, h.yzx + 33.33);
        h = fract((h.xxy + h.yzz) * h.zyx);
        vec2 p = fract(cell) - .25 - .5 * h.xy;
        float radius = .08 + .16 * h.z;
        float smoothEdge = max(.045, length(fwidth(cell)) * .36);
        float drop = 1. - smoothstep(radius - smoothEdge, radius + smoothEdge, length(p));
        float amount = .78 * wet * smoothstep(.38, .84, h.z) * (1. - smoothstep(.38, .86, smoothEdge));
        amount *= (1. - smoothstep(6., 12., length(vViewPosition))) * (.38 + .62 * abs(worldN.y));
        outgoingLight += amount * drop * (vec3(.14, .19, .22) + p.y * 1.25 - outgoingLight * .19);
      }
      #include <opaque_fragment>
    `);
  };
  return mat;
}

// Radial cross section of the tread, sidewall and inset machined rim.
// The whole wheel rotates together in one draw, including the split spokes.
let wheel;
export function alloyWheel(side) {
  if (!wheel) {
    const p=[], c=[], indices=[];
    const ring = [[-.17,.378],[-.165,.401],[-.135,.431],[-.09,.44],[-.082,.43],[-.07,.44],
      [-.015,.44],[0,.43],[.012,.44],[.07,.44],[.08,.43],[.092,.44],[.137,.432],
      [.169,.409],[.184,.36],[.186,.306],[.194,.302],[.197,.276],[.169,.263],[.17,.105],[.19,.071],[.19,0]];
    const color = new T.Color(), n=36;
    for (let i=0;i<ring.length-1;i++) for (let j=0;j<n;j++) {
      const k=p.length/3, a=j/n*Math.PI*2, b=(j+1)/n*Math.PI*2;
      const [x,r]=ring[i], [u,s]=ring[i+1];
      p.push(x,r*Math.cos(a),r*Math.sin(a), x,r*Math.cos(b),r*Math.sin(b),
        u,s*Math.cos(b),s*Math.sin(b), u,s*Math.cos(a),s*Math.sin(a));
      const spoke = j%6===1 || j%6===3;
      color.setHex(i<15 ? (i===14 ? 0x202635 : 0x151824) : i===18 && !spoke ? 0x263044 : i===20 ? 0x586883 : 0xd5e2ee);
      for (let q=0;q<4;q++) c.push(color.r,color.g,color.b);
      indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    wheel = new T.BufferGeometry();
    wheel.setAttribute('position',new T.Float32BufferAttribute(p,3));
    wheel.setAttribute('color',new T.Float32BufferAttribute(c,3));
    wheel.setIndex(indices); wheel.computeVertexNormals();
  }
  const mesh = new T.Mesh(wheel,coachwork());
  mesh.rotation.order='YXZ';
  mesh.scale.x=side;
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

// The original materials are replaced by the player's live head/brake
// materials after construction. Read the finished meshes at render time.
export function addLampGlow(g, head, tail) {
  const front = g.children.find(m=>m.material===head);
  const rear = g.children.find(m=>m.material===tail);
  if (!front || !rear) return;
  const p=[], uv=[], kind=[], index=[];
  function patch(x,y,z,w,h,id) {
    const k=kind.length;
    for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      p.push(x+a*w, y+(id===2?0:b*h), z+(id===2?b*h:0));
      uv.push(a,b); kind.push(id);
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  for (const [m,dir] of [[front,1],[rear,-1]]) {
    m.geometry.computeBoundingBox();
    const {min,max} = m.geometry.boundingBox;
    const x = max.x - .195, y=(min.y+max.y)*.5, z = dir>0 ? max.z+.055 : min.z-.055;
    for (const s of [-1,1]) {
      patch(s*x,y,z,.8,.53,dir);
      if (dir<0) patch(s*x,.086,z-.72,.64,1.8,2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('kind',new T.Float32BufferAttribute(kind,1));
  geo.setIndex(index);
  const mat = new T.ShaderMaterial({
    transparent:true, blending:T.AdditiveBlending, depthWrite:false, side:T.DoubleSide,
    uniforms:{night:ENV.night,wet:ENV.wet,head:{value:0},brake:{value:0}},
    vertexShader:`
      attribute float kind;
      uniform float night,wet,head,brake;
      varying vec2 q;
      varying vec3 tint;
      void main(){
        q=uv;
        vec4 p=modelMatrix*vec4(position,1.);
        if(kind==2.) {
          p.y=modelMatrix[3].y+position.y;
          tint=vec3(1.,.025,.013)*(.16+.52*brake)*(.25+night+.54*wet);
        } else {
          float facing=dot(normalize(cameraPosition-modelMatrix[3].xyz),modelMatrix[2].xyz)*kind;
          tint=kind>0. ? vec3(.83,.92,1.)*head : vec3(1.,.025,.018)*(.29+.95*brake);
          tint*=smoothstep(.05,.64,facing)*(.18+.82*night+.4*wet);
        }
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 q;
      varying vec3 tint;
      void main(){
        gl_FragColor=vec4(tint,pow(max(0.,1.-length(q)),3.));
        #include <colorspace_fragment>
      }`,
  });
  mat.forceSinglePass=true;
  const mesh = new T.Mesh(geo,mat);
  mesh.onBeforeRender = () => {
    mat.uniforms.head.value = front.material.color.r>1 ? 1:0;
    mat.uniforms.brake.value = rear.material.color.r>2 ? 1:0;
  };
  g.add(mesh);
}
