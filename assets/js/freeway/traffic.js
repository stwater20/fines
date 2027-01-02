import { box } from '../game/kit.js';
import { sedan, fastback, ModelGeo, C1, C2, HEAD, TAIL } from '../game/models.js';
import { Fleet, rgb } from '../game/fleet.js';
import { LANE, laneX } from './drive.js';

const paint=[0xefeeea,0x354653,0xb7c5c9,0x26456b,0xffbc34,0xa12629,0x72777c,
  0xf8f9f3,0x525a68,0x226665,0xc8c1b6,0x1c2732,0x8ca7bb,0xe3e1dc,0x852c37];
const stripes=[0x176896,0x177d78,0xc9462c,0x3c5886];
const ink=0x191f27, steel=0xbfc8cc, glass=0x203649, tyre=0x171a21;
const sides=[-1,1];
const body=()=>({width:1,body:new ModelGeo(),lamps:new ModelGeo()});

// Local +z points towards the front bumper. Cut the corners of each section,
// then rake the glass and the roof independently of the wheelbase.
function shell(m,rows) {
  let last;
  for(const [y,w,back,front,c,slot] of rows) {
    const ring=[[-w+c,back],[w-c,back],[w,back+c],[w,front-c],
      [w-c,front],[-w+c,front],[-w,front-c],[-w,back+c]].map(([x,z])=>[x,y,z]);
    if(last) {
      const window=slot===glass;
      m.with({slot:slot===C1?C1:0},()=>{
        for(let i=0;i<8;i++) {
          const j=(i+1)%8;
          m.quad(last[i],ring[i],ring[j],last[j],window&&!(i%2)?[-2,0,-1,1]:undefined,
            slot===C1?0xffffff:window&&i%2?ink:slot);
        }
      });
    }
    last=ring;
  }
  m.with({slot:C1},()=>{
    for(let i=1;i<7;i++)m.tri(last[0],last[i+1],last[i],0xffffff);
  });
}

function panel(m,x,y,z,w,h,color,slot=0) {
  const a=w*.5*Math.sign(z), b=h*.5;
  m.with({slot},()=>m.quad([x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z],undefined,color));
}

function plate(m,y,z) {
  const d=Math.sign(z);
  panel(m,0,y,z,.55,.21,ink);
  panel(m,0,y,z+.004*d,.51,.177,0xe4ecdf);
  for(let i=-3;i<=3;i++)panel(m,.06*i,y,z+.009*d,.035,i===0?.014:.1,ink);
}

// Revolve one tyre profile per axle. Both visible rims and the underside of
// the tread are part of the body mesh so the truck pitches as one rigid unit.
function wheels(m,axles,w,r) {
  const face=[[.36,.98],[.16,1],[.028,.94],[0,.76],[.014,.63],[.034,.47],[.025,.27],[0,.22]];
  const colors=[tyre,tyre,tyre,0x252934,steel,0x546170,steel];
  for(const z of axles)for(const s of sides) {
    let prev;
    for(let i=0;i<=16;i++) {
      const a=s*i*Math.PI/8;
      const row=face.map(([depth,k])=>[s*(w-depth),r*(1+k*Math.cos(a)),z+r*k*Math.sin(a)]);
      if(prev) {
        for(let j=0;j<colors.length;j++) {
          const color=j===5&&i%2?0x222b35:colors[j];
          m.quad(prev[j],row[j],row[j+1],prev[j+1],undefined,color);
        }
        m.tri([s*w,r,z],prev.at(-1),row.at(-1),0x687580);
      }
      prev=row;
    }
  }
}

function arch(m,s,w,z,r) {
  const point=(a,k)=>[s*w,r+k*Math.cos(a),z+k*Math.sin(a)];
  for(let i=-6;i<6;i++) {
    const a=i*.29,b=a+.29;
    m.face(point(a,r-.04),point(b,r-.04),point(b,r+.055),point(a,r+.055),ink,[0,r,z]);
  }
}

function freight(far=false) {
  const model=body(), m=model.body, L=model.lamps;
  m.edge=false;
  const part=(...args)=>box(m,...args);
  part(0,.685,-.05,2.18,.55,8.23,ink);
  shell(m,[[.62,1.08,1.83,4.16,.1],[1.61,1.14,1.83,4.2,.12,C1],
    [2.45,1.1,1.83,4.07,.14,glass],[2.78,1.08,1.83,3.99,.17,C1],
    [3.25,1.02,1.85,3.18,.16,C1]]);
  part(0,2.23,-1.23,2.46,2.63,5.86,0xe3e6e6);
  m.with({slot:C2},()=>part(0,1.33,-1.23,2.475,.24,5.89,0xffffff));
  part(0,2.23,-4.182,.046,2.6,.045,0x4c5863);
  part(0,.74,-4.16,2.39,.28,.11,0x2d333b);
  panel(m,0,1.09,4.216,1.32,.65,ink);
  for(const s of sides) {
    panel(L,s*.91,.93,4.235,.37,.2,0xfff5df,HEAD);
    panel(L,s*.94,.74,-4.23,.33,.145,0xff2815,TAIL);
    panel(L,s*1.12,3.45,-4.194,.14,.062,0xff381b,TAIL);
    if(far) {
      part(s, .32,-2.46,.4,.64,1.89,tyre);
      part(s, .32,2.95,.4,.64,.9,tyre);
      continue;
    }
    // Side skirt, cab step, wing mirrors and refrigerated-box livery.
    part(s*1.09,.72,.23,.17,.4,2.72,steel);
    part(s*1.12,.98,2.1,.16,.082,.66,0x5e6972);
    part(s*1.138,1.463,2.242,.028,.069,.244,ink);
    part(s*1.142,1.114,2.061,.015,.989,.021,0x394653);
    part(s*1.119,2.027,2.366,.036,.832,.071,ink);
    arch(m,s,1.154,2.96,.493);
    part(s*1.17,2.37,3.78,.43,.065,.084,ink);
    part(s*1.34,2.11,3.78,.18,.54,.17,ink);
    part(s*1.34,2.13,3.683,.15,.44,.03,0x607885);
    part(s*1.16,.463,-3.61,.23,.56,.06,ink);
    part(s*1.225,3.51,-1.23,.04,.08,5.86,steel);
    part(s*1.23,1,-1.23,.034,.065,5.86,steel);
    for(const z of [-3.81,-2.35,-.89,.57,1.43])part(s*1.257,1,z,.018,.064,.15,0xffb342);
    const X=s*1.236;
    m.with({slot:C2},()=>{
      for(const z of [-2.61,-2.19,-1.77])m.face([X,1.6,z],[X,1.6,z+.28],
        [X,2.84,z+1.45],[X,2.84,z+1.17],0xffffff,[0,2,0]);
    });
    // Door edges, hinges, cam locks, handles and red/silver reflective tape.
    part(s*1.18,2.23,-4.19,.088,2.63,.063,0x747e84);
    for(const y of [1.42,2.22,3.06])part(s*1.073,y,-4.222,.27,.09,.047,0xabb5ba);
    part(s*.49,2.23,-4.21,.061,2.52,.081,0x5c6872);
    part(s*.49,2.23,-4.252,.025,2.45,.012,steel);
    part(s*.62,1.63,-4.247,.32,.061,.074,ink);
    for(let j=0;j<6;j++)panel(m,s*(.1+j*.19),1.06,-4.268,.19,.09,j%2?0xe64627:0xf2eed0);
    panel(L,s*.69,.74,-4.23,.11,.145,0xff9716,TAIL);
  }
  if(!far) {
    wheels(m,[-3.04,-1.94,2.96],1.22,.493);
    for(const y of [.9,1.05,1.2,1.35])panel(m,0,y,4.222,1.23,.025,steel);
    panel(m,0,1.36,4.228,.23,.118,steel);
    panel(m,0,1.36,4.234,.175,.073,ink);
    panel(m,0,1.636,4.205,2.07,.089,ink);
    for(const s of sides) {
      panel(m,s*.92,.736,4.216,.332,.039,0xf4a31f);
      panel(L,s*.939,2.63,4.051,.125,.052,0xf69122,HEAD);
    }
    part(0,.43,-4.175,2.22,.108,.16,steel);
    plate(m,.735,-4.225);
    plate(m,.696,4.221);
  }
  return model;
}

// At long range a low-poly passenger silhouette and two pairs of live lamps
// replace the full running gear, trim and windows of all three car styles.
function passenger(far=false) {
  const model=body(), m=model.body, L=model.lamps;
  m.edge=false;
  const z=far?2.15:2.29, roof=far?1.445:1.78;
  shell(m,[[.23,.9,-z+.06,z-.06,.12],[.72,.967,-z,z,.13,C1],
    [.96,.943,-z+.061,z-.44,.135,C1],[roof-.08,.796,far?-1.18:-1.96,.655,.14,glass],
    [roof,.752,far?-1.092:-1.88,.551,.17,C1]]);
  for(const s of sides) {
    if(far) {
      panel(L,s*.706,.74,-z-.009,.359,.088,0xff2015,TAIL);
      panel(L,s*.708,.68,z+.009,.34,.103,0xf0f7ff,HEAD);
      box(m,s*.797,.14,0,.247,.28,3.38,tyre);
    }
    else {
      panel(m,s*.706,.744,-z-.008,.326,.156,ink);
      panel(L,s*.69,.74,-z-.012,.298,.066,0xff2015,TAIL);
      panel(L,s*.79,.819,-z-.014,.066,.227,0xff2a23,TAIL);
      panel(m,s*.647,.368,-z-.008,.13,.066,0xa61e20);
      panel(m,s*.703,.593,z+.009,.329,.236,ink);
      panel(L,s*.704,.674,z+.014,.307,.052,0xf5fcff,HEAD);
      for(const offset of [.63,.715,.8])panel(L,s*offset,.595,z+.016,.059,.044,0xe2ebff,HEAD);
      panel(m,s*.686,.362,z+.005,.233,.071,ink);
      panel(m,s*.686,.368,z+.013,.186,.018,steel);
      for(const axle of [-1.436,1.436])arch(m,s,.972,axle,.372);
      box(m,s*.95,.285,0,.061,.103,2.19,ink);
      box(m,s*.945,.963,-.225,.021,.031,3.764,steel);
      box(m,s*1.024,.992,1.197,.234,.125,.18,ink);
      box(m,s*.633,roof+.015,-.718,.052,.053,2.26,ink);
      for(const a of [.24,-1.08]) {
        m.face([s*.947,.958,a],[s*.947,.958,a+.109],
          [s*.8,roof-.08,a+.109],[s*.8,roof-.08,a],ink,[0,1,0]);
        m.face([s*.93,.387,a],[s*.93,.387,a+.016],
          [s*.973,.722,a+.016],[s*.973,.722,a],0x4f5c63,[0,1,0]);
        box(m,s*.964,.825,a+.23,.029,.04,.186,0x51616a);
      }
    }
  }
  if(!far) {
    box(m,0,roof-.053,-1.998,1.62,.054,.31,ink);
    panel(L,0,roof-.072,-2.162,.49,.041,0xff2219,TAIL);
    panel(m,0,.748,-z-.008,1.12,.089,ink);
    panel(L,0,.763,-z-.012,1.1,.023,0xd7271a,TAIL);
    panel(m,0,.736,-z-.015,.1,.046,steel);
    panel(m,0,1.005,-2.23,.649,.031,ink);
    panel(m,0,.34,-z-.008,1.51,.13,ink);
    panel(m,0,.51,z+.009,1.099,.411,ink);
    for(let i=0;i<4;i++)panel(m,0,.605-i*.065,z+.013,1.047,.018,steel);
    plate(m,.563,-z-.011);
    plate(m,.426,z+.02);
    wheels(m,[-1.436,1.436],.993,.372);
  }
  return model;
}

const day=[.78,.51,0,0], night=[2.8,1.41,0,0], stopDay=[.78,3.2,0,0], stopNight=[2.8,3.2,0,0];
export function createTraffic(scene,shadow,glow) {
  const cars=[sedan(),fastback(),passenger(),freight(),passenger(true),freight(true)]
    .map(model=>new Fleet(scene,{...model,width:1},40));
  // The small near-field shadow camera never sees the distant batches.
  for(const fleet of cars.slice(4))for(const mesh of fleet.meshes)mesh.castShadow=false;
  return function drawTraffic(trip,pos,theme,low,onLamps,rear) {
    for(const fleet of cars)fleet.begin();
    const horizon=trip.tunnel?201:theme.rain?224:low?234:360, detail=low?49:88;
    const draw=(c,dir)=>{
      const d=c.z;
      if(d<(rear?-86:-9)||d>horizon)return;
      const tunnel=trip.route.tunnel(trip.s+d*trip.scale);
      if(dir<0&&tunnel)return;
      const x=dir>0?laneX(c.lane,trip.lanes):-trip.lanes*LANE-2.7-laneX(c.lane,trip.lanes);
      const p=pos(d), truck=c.truck, index=c.color||0;
      const pitch=Math.atan((pos(d+2).y-pos(d-2).y)*.25);
      const lights=theme.night||theme.rain||tunnel;
      const lamp=c.brake?(lights?stopNight:stopDay):(lights?night:day);
      const type=d>detail||d< -34?(truck?5:4):truck?3:index%5===2?2:index%4===0?1:0;
      cars[type].put(p.x+Math.cos(p.yaw)*x,p.y+.022,-p.z+Math.sin(p.yaw)*x,dir>0?Math.PI-p.yaw:-p.yaw,
        {c1:rgb(paint[index%paint.length]),c2:rgb(stripes[index%stripes.length]),lamp,pitch:-pitch*dir});
      shadow.add(p,x,.052,truck?3.84:3.13,1,truck?10.71:6.35,0xffffff,0,0,pitch);
      if(lights||dir<0||c.brake) {
        const spot=pos(d-(truck?4.29:2.31));
        const size=(dir>0?(c.brake?1.08:.74):lights?1.56:.58)+Math.max(0,d)*.006;
        for(const side of sides)glow.add(spot,x+side*(truck?.92:.709),truck?(dir>0?.74:.93):.742,
          size,size*.76,1,dir>0?0xff2718:0xfff3d7);
      }
      onLamps?.(d,x,dir,truck);
    };
    for(const c of trip.cars)draw(c,1);
    for(const c of trip.oncoming)draw(c,-1);
    for(const fleet of cars)fleet.end();
  };
}
