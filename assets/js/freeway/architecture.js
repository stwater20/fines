import * as T from 'three';
import { ENV } from '../game/env.js';
import { rng, SIGN_FONT } from '../game/kit.js';

// All four wall finishes have the same module (a bay, a storey). Paint them
// once. Even the most detailed balconies below cost one sample per pixel.
function frontage(style,texture) {
  const r=rng(931+style*31);
  const map=texture(512,g=>{
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    const fade=(x,y,w,h,a,b)=>{
      const gradient=g.createLinearGradient(0,y,0,y+h);
      gradient.addColorStop(0,a);gradient.addColorStop(1,b);
      rect(x,y,w,h,gradient);
    };
    for(let row=0;row<8;row++)for(let col=0;col<8;col++){
      g.save();g.translate(col*64,row*64);
      const closed=r(), balcony=style<2;
      if(style===3){
        // Spandrel, twin panes, individual blinds and recessed curtain wall.
        rect(0,0,64,64,'#253747');
        for(const x of [1,33]){
          fade(x,2,30,48,r.pick(['#385567','#345267','#2b4757']),'#82aac1');
          if(r()<.4)rect(x,2,30,r.int(4,27),'#c5d5d166');
          rect(x,1,1,49,'#a3b5c0');
          rect(x,53,30,9,'#476982');
        }
        rect(0,63,64,1,'#afbecc');
      }else{
        const tiled=style===0;
        rect(0,0,64,64,['#d3ab91','#ece5d5','#bec6c7'][style]);
        if(tiled){
          for(let y=1;y<64;y+=4)rect(0,y,64,1,'#663b2d26');
          for(let x=1;x<64;x+=8)rect(x,0,1,64,'#663b2d19');
        }
        const x=balcony?7:2, width=64-2*x;
        const h=balcony?39:32;
        rect(x-1,9,width+2,h+2,'#fcf6e9');
        fade(x,10,width,h,'#1f2f3e',r.pick(['#728a9f','#3a5162','#506779']));
        if(closed>.4)rect(x,11,r.int(8,28),h-2,'#bdbab2cb');
        if(closed<.2)rect(39,11,16,h-2,'#d9cfb9a9');
        for(let i=1;i<=2;i++)rect(x+Math.floor(width*i/3),10,2,h,'#c9c8bd');
        rect(x,19,width,1,'#b5bcbe');
        fade(0,0,64,23,'#180f18a3','#22111a00');
        if(balcony){
          // Rain hood, balcony shadow, steel cage, laundry and air conditioner.
          rect(4,6,56,4,r.pick(tiled?['#557879','#944738','#947158']:['#fef4de','#897d6c']));
          rect(4,5,56,1,'#f2d9b6');
          rect(4,39,56,19,'#313437af');
          if(r()<.34)rect(12,37,13,12,r.pick(['#c9dedf','#ecae98','#eadeae']));
          for(let i=5;i<60;i+=5)rect(i,38,1,17,'#c6c8c0');
          rect(4,37,56,2,'#e8e4d8');
          rect(1,53,62,8,tiled?'#bc836b':'#c3bbaa');
          rect(0,53,64,2,'#fff4df');
          if(r()<.62){
            const a=r()<.5?6:42;
            rect(a+2,42,16,13,'#34373bac');
            rect(a,40,16,12,'#eae6dc');
            g.fillStyle='#71797a';g.beginPath();g.arc(a+10,46,4,0,7);g.fill();
            rect(a+1,43,3,5,'#bbb8ae');
          }
        }else{
          rect(0,44,64,5,'#3c4c57');
          rect(0,49,64,2,'#f1efdf');
          rect(0,52,64,9,'#889096');
          rect(0,60,64,1,'#707a82');
        }
      }
      g.restore();
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const mat=new T.MeshLambertMaterial({map});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uNight=ENV.night;
    // Scale repeats in physical units, including the narrow returns. A stable
    // offset per building keeps lights on in the same flats while driving.
    const pars='varying vec2 vFloor;\n';
    shader.vertexShader=pars+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      float width=length(instanceMatrix[0].xyz);
      float depth=length(instanceMatrix[2].xyz);
      float height=length(instanceMatrix[1].xyz);
      float bays=mix(width,depth,abs(normal.x));
      vec2 count=max(vec2(1.),floor(vec2(bays/4.15,height/3.2)+.5));
      vec2 offset=floor(vec2(width+depth,height+width)*1.71);
      vMapUv=(uv*count+offset)/8.;
      vFloor=vec2(uv.y,abs(normal.y));
    `);
    shader.fragmentShader=pars+'uniform float uNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      // Cool occlusion at street level. Blue glass alone picks up sky and
      // interior lighting, so balcony rails and external AC stay dark.
      float glass=smoothstep(.014,.065,sampledDiffuseColor.b-sampledDiffuseColor.r)*(1.-vFloor.y);
      float shade=smoothstep(0.,.63,vFloor.x);
      outgoingLight*=mix(vec3(.46,.52,.62),vec3(1.),shade);
      outgoingLight+=glass*(1.-uNight)*mix(vec3(.004,.013,.028),vec3(.16,.23,.32),vFloor.x*vFloor.x);
      if (uNight>.01) {
        vec2 cell=floor(vMapUv*8.);
        vec3 h=fract(cell.xyx*vec3(.1349,.1377,.1227));
        h+=dot(h,h.yzx+21.17);
        float light=fract((h.x+h.y)*h.z);
        vec3 room=mix(vec3(1.,.57,.22),vec3(.55,.84,1.),step(.908,light));
        outgoingLight+=room*uNight*glass*smoothstep(.64,.85,light)*.89;
      }
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function shopSigns(texture){
  // Original, fictional businesses. Keep clear of the green route signs.
  const signs=[['春山茶行','#f5e1b3','#78382c'],['機車修護','#be3728','#fff7df'],
    ['五金百貨','#ffbe23','#193451'],['海風旅店','#28547b','#ffeed3']];
  const map=texture(512,g=>{
    signs.forEach(([name,bg,ink],i)=>{
      const x=i*128;
      g.fillStyle=bg;g.fillRect(x,0,128,512);
      g.strokeStyle=ink;g.lineWidth=3;g.strokeRect(x+7,8,114,496);
      g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.font='900 94px '+SIGN_FONT;
      for(let j=0;j<4;j++)g.fillText(name[j],x+64,84+j*117,100);
    });
  });
  const mat=new T.MeshLambertMaterial({map});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uNight=ENV.night;
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      float panel=floor((length(instanceMatrix[1].xyz)-6.)*2.+.5);
      vMapUv.x=(panel+.025+uv.x*.95)*.25;
    `);
    shader.fragmentShader='uniform float uNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=uNight*diffuseColor.rgb*.8;
      #include <opaque_fragment>
    `);
  };
  return mat;
}

const finishes=[
  [0xfff7ea,0xe6cab4,0xf4f4e8,0xceac9e],
  [0xf6ece1,0xd6cabc,0xe0e6eb,0xdbc7a9],
  [0xf2ebe0,0xd3dfea,0xb4c9ce,0xe6d0be],
  [0xb3dae1,0xf4e4db,0xd4d8ff,0xe1f7f3]
];
const metal=[0x428185,0x9b473b,0x657178,0x426d88];

// Three parallel streets: mid-rise close to the player, more varied setbacks
// behind it, and occasional taller office clusters on the horizon.
export function architecture(scene,batch,batches,texture,drum,flat) {
  const unit=new T.BoxGeometry();
  const walls=finishes.map((_,i)=>batch(scene,unit,96,frontage(i,texture)));
  const detail=batch(scene,unit,680);
  const fascia=batch(scene,new T.PlaneGeometry(),28,shopSigns(texture));
  batches.push(...walls,detail,fascia);
  const box=detail.add;
  function building(p,x,base,side,id,row,city,detailLevel,night,shop){
    const style=row===2?2+(id&1):row===1&&city?(id>>>5)%3+1:
      city&&(id&7)===0?2:(id>>>4)&1;
    const office=style>=2;
    const floors=row===2?13+id%11:row===1?(city?7:3)+(id>>>13)%(city?10:5):
      (office?7:3)+(id>>>10)%(city?6:3);
    const h=floors*3.2, w=(row===2?18:10)+(id>>>8)%8, d=(row===2?22:12)+(id>>>24)%5;
    const tint=finishes[style][(id>>>19)&3],roof=base+h;
    const cap=office?0x536573:0xb5afa4;
    walls[style].add(p,x,base+h/2,w,h,d,tint);
    // A stepped wing breaks up the silhouette. Choose geometry independently
    // of LOD so neither a roof line nor a building pops into existence.
    if(office || (id&1)){
      const rise=h-(office?6.4:3.2);
      walls[(style+1)%4].add(p,x+side*(w*.5+1.91),base+rise/2,4,rise,d*.78,tint);
    }
    box(p,x,roof+.19,w+.45,.44,d+.45,cap);
    if(office){
      box(p,x+side*w*.08,roof+1.7,w*.68,3.3,d*.6,0x657683);
      box(p,x+side*w*.08,roof+3.4,w*.74,.28,d*.65,0xc2cbce);
      if(id&2){
        box(p,x,roof+6.5,.21,7.4,.21,0x626e75);
        if(night)flat(p,x,roof+10.3,.39,.43,.39,0xff4b3b);
      }
      if(detailLevel){
        const trim=style===3?0x9facb3:0xe6decb;
        // Corner piers stop at the returns. Running them the entire depth of
        // the block would cover every window facing the motorway.
        for(const sign of [-1,1]){
          const dz=sign*(d*.5-.22);
          const corner={x:p.x-Math.sin(p.yaw)*dz,y:p.y,z:p.z-Math.cos(p.yaw)*dz,yaw:p.yaw};
          box(corner,x-side*w*.5,base+h*.5,.57,h+.9,.84,trim);
          box(corner,x+side*w*.48,base+h*.5,.67,h+.9,.84,trim);
        }
        box(p,x-side*w*.5,base+h*.5,.39,h+.42,.72,cap);
        box(p,x+side*w*.18,base+h*.5,1.5,h+1.8,d+.26,trim);
        for(let f=4;f<floors;f+=5)box(p,x,base+f*3.2,w+.36,.53,d+.49,cap);
        if(night)flat(p,x,roof+.36,w+.48,.16,d+.48,style===3?0xaaddff:0xffce99);
      }
      return;
    }
    // Roof additions in corrugated steel, stairwells, stainless water tanks.
    const hut=x+side*w*.18;
    box(p,hut,roof+1.46,w*.57,2.65,d*.8,0xbcb5a6);
    box(p,hut,roof+2.89,w*.63,.33,d*.84,metal[(id>>>16)&3],side*.066);
    if(!detailLevel)return;
    const tank=x-side*w*.28;
    drum.add(p,tank,roof+1.52,1.93,2.55,1.93,0xc5cdd1);
    drum.add(p,tank,roof+2.85,2.01,.18,2.01,0x697881);
    if(detailLevel===1)return;
    drum.add(p,tank,roof+1.22,1.98,.1,1.98,0x797e80);
    box(p,hut,roof+4.47,.07,3.64,.07,0x525861);
    box(p,hut,roof+6.04,1.68,.06,.05,0x525861);
    // Facing the approaching player, the returns of balconies, a party
    // wall extending above the roof, and an enclosed vertical lightbox.
    const front={x:p.x-Math.sin(p.yaw)*(d/2+.27),y:p.y,z:p.z-Math.cos(p.yaw)*(d/2+.27),yaw:p.yaw};
    box(p,x+side*(w/2-.18),base+h*.5,.49,h+1.45,d+.77,0xb5a08a);
    for(let f=1;f<floors;f++)box(front,x,base+f*3.2,w-.3,.19,.85,0xd9d3bf);
    if(shop>=0){
      const signHeight=6+shop*.5;
      const sx=x-side*(w/2+.85), sy=base+.62*h;
      box(front,sx,sy,2.04,signHeight+.18,.45,0x46474a);
      front.x-=Math.sin(p.yaw)*.25;front.z-=Math.cos(p.yaw)*.25;
      fascia.add(front,sx,sy,1.85,signHeight,1,0xffffff);
    }
  }
  return (p,edge,side,base,k,z,city,low,night,direction)=>{
    // A tile's address, not the moving camera, determines its architecture.
    const bank=side*direction;
    for(let row=0;row<3;row++){
      if(row===2&&(!city||low))continue;
      const spacing=row===0?2:row===1?3:8;
      if((k+(bank===1?1:0)+row)%spacing!==0)continue;
      const id=(Math.imul(k+42*bank+row*73,0x9e3779b1)^(Math.imul(k+row,0x5bd1e995)>>>9))>>>0;
      if((id>>>9)%10<(city?1:3))continue;
      const x=edge+side*((row===0?19:row===1?43:76)+(id>>>15)%8);
      const level=z>(low?110:185)||row===2?0:row||z>(low?78:135)?1:2;
      // Rotate shops by address, with one opportunity per six lots on
      // each side. A given sign recurs outside the visible shop range.
      const shop=row===0&&(k-(bank===1?1:0))%6===0?(Math.floor(k/6)+(bank===1?2:0))&3:-1;
      building(p,x,base,side,id,row,city,level,night,shop);
    }
  };
}
