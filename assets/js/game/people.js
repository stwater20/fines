// Close-up characters. Local +Z faces forward. Bake each rigid part once,
// keeping the hips, knees, shoulders and torso as separate animation pivots.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, canvasTex } from './toon.js';
import { bakedToon, bakeGroup } from './fleet.js';

const ink = 0x202337, cream = 0xfff2d4, gold = 0xffb421, coral = 0xff6035;
const ocean = 0x167884, petrol = 0x14394d, midnight = 0x172b3d;
const sphere = new THREE.SphereGeometry(1, 16, 12);
const small = new THREE.SphereGeometry(1, 10, 7);
const axis = new THREE.Vector3(0, 1, 0);

function joint(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}
function part(parent, color, geo, x,y,z) {
  const o = new THREE.Mesh(geo, color.isMaterial ? color : toon(color));
  o.position.set(x,y,z);
  parent.add(o);
  return o;
}
function oval(parent, color, x,y,z, w,h,d) {
  const o = part(parent, color, Math.max(w,h,d) > .14 ? sphere : small, x,y,z);
  o.scale.set(w,h,d);
  return o;
}
function soft(parent, color, x,y,z, w,h,d,r) {
  return part(parent, color, new RoundedBoxGeometry(w,h,d,1,r), x,y,z);
}
function link(parent, color, a,b, ra,rb=ra) {
  const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const o = part(parent, color, new THREE.CylinderGeometry(rb,ra,v.length(),12),
    (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  o.quaternion.setFromUnitVectors(axis,v.normalize());
  return o;
}
function seam(parent, color, width, ...points) {
  const line = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return part(parent, color, new THREE.TubeGeometry(line,points.length*3,width,6),0,0,0);
}

// Rounded cross-sections with different widths at the hem, waist and shoulders.
function cloth(parent, color, sections) {
  const n = 20, p = [], indices = [];
  const shape = v => Math.sign(v)*Math.pow(Math.abs(v),.8);
  for (const [j,[y,w,d,z=0]] of sections.entries()) {
    for (let i=0;i<n;i++) {
      const a = Math.PI*2*i/n;
      p.push(shape(Math.sin(a))*w, y, z+shape(Math.cos(a))*d);
      if (!j) continue;
      const l = (j-1)*n+i, r = (j-1)*n+(i+1)%n;
      indices.push(l,r,l+n, r,r+n,l+n);
    }
  }
  const end = (sections.length-1)*n;
  for (let i=1;i<n-1;i++) indices.push(0,i+1,i, end,end+i,end+i+1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return part(parent,color,geo,0,0,0);
}

function head(g, skin, hair, cap, glasses) {
  const face = joint(g,0,1.535,.017);
  face.rotation.x = .055;
  oval(face,skin,0,0,0,.207,.215,.199);
  oval(face,skin,0,-.059,.021,.19,.155,.18);
  oval(face,hair,0,.066,-.054,.228,.201,.21);
  for (let i=-3;i<=3;i++) {
    const a = i*.403;
    const tuft = oval(face,hair,Math.sin(a)*.183,-.011+.013*Math.cos(i*3),-.176*Math.cos(a)-.028,.072,.129,.059);
    tuft.rotation.z = .18-.15*i;
  }
  for (const s of [-1,1]) {
    oval(face,skin,s*.204,-.022,0,.041,.056,.031);
    oval(face,0xd88764,s*.217,-.023,.018,.019,.031,.014);
    oval(face,hair,s*.183,.063,.076,.035,.092,.053).rotation.x=-.24;
    oval(face,ink,s*.078,-.012,.185,.019,.032,.011);
    oval(face,0xfffaf1,s*.078-.004,-.001,.196,.006,.008,.004);
    oval(face,hair,s*.077,.043,.182,.038,.009,.011).rotation.z=s*-.1;
    oval(face,0xed966f,s*.117,-.066,.156,.032,.012,.009).rotation.y=s*.6;
    if (glasses) {
      const frame = part(face,ink,new THREE.TorusGeometry(.064,.006,6,24),s*.083,-.013,.206);
      frame.scale.y = .85;
      frame.rotation.y=s*.16;
      seam(face,ink,.006,[s*.143,.009,.195],[s*.185,.01,.12],[s*.212,.015,0]);
    }
  }
  if (glasses) seam(face,ink,.006,[-.023,0,.21],[0,.005,.218],[.023,0,.21]);
  oval(face,0xf0a579,0,-.054,.195,.017,.016,.019);
  seam(face,0x88432d,.005,[-.034,-.1,.19],[0,-.112,.19],[.035,-.1,.19]);
  // Side-swept fringe. A few longer strands break the line below the brim.
  for (let k=-2;k<=2;k++) {
    const wisp = oval(face,hair,k*.066,.125+.009*k,.16-.018*k*k,.062,.075,.04);
    wisp.rotation.z=-.73;
  }
  if (!cap) {
    oval(face,hair,.01,.183,.04,.226,.097,.18).rotation.z=.16;
    oval(face,hair,-.094,.178,.092,.139,.086,.136).rotation.z=-.2;
    return;
  }
  const hat = joint(face,0,.082,-.015);
  hat.rotation.z = -.038;
  hat.rotation.x = -.06;
  const top = new THREE.SphereGeometry(1,24,11,0,2*Math.PI,0,Math.PI/2);
  part(hat,cap,top,0,.008,0).scale.set(.246,.203,.251);
  // Cap piping follows the panel seams, including two eyelets and the size adjuster.
  for (let i=0;i<6;i++) {
    const a = Math.PI*i/3;
    const panel = Array.from({length:6},(_,k)=>{
      const b=k*Math.PI/10;
      return [.246*Math.sin(a)*Math.cos(b),.009+.204*Math.sin(b),.251*Math.cos(a)*Math.cos(b)];
    });
    seam(hat,petrol,.0035,...panel);
  }
  for (const s of [-1,1]) oval(hat,midnight,s*.112,.107,-.19,.009,.009,.009);
  oval(hat,coral,0,.213,0,.022,.013,.022);
  oval(hat,midnight,0,.012,.214,.227,.025,.19);
  oval(hat,cap,0,.023,.214,.226,.023,.189);
  oval(hat,midnight,0,.005,0,.25,.023,.254);
  oval(hat,hair,0,.016,-.239,.083,.054,.018);
  soft(hat,cap,0,.002,-.256,.159,.033,.018,.008);
  soft(hat,coral,.052,.002,-.268,.027,.035,.01,.005);
  for (let i=-2;i<=1;i++) oval(hat,midnight,i*.022,0,-.266,.005,.005,.003);
  oval(hat,cream,0,.093,.231,.06,.052,.011).rotation.x=-.46;
  seam(hat,coral,.008,[-.031,.073,.254],[0,.108,.239],[.029,.073,.254]);
}

function backpack(g) {
  for (const s of [-1,1]) {
    seam(g,midnight,.031,[s*.173,.89,-.138],[s*.2,1.065,.124],[s*.169,1.274,.08],
      [s*.157,1.28,-.064],[s*.117,1.144,-.213]);
    soft(g,petrol,s*.19,1.115,.146,.06,.066,.03,.011);
  }
  const bag = joint(g,0,.997,-.195);
  bag.rotation.x=.071;
  seam(bag,midnight,.012,[-.065,.163,0],[-.037,.236,0],[.037,.236,0],[.065,.163,0]);
  soft(bag,midnight,0,0,0,.4,.443,.194,.092);
  soft(bag,ocean,0,.019,-.035,.38,.401,.18,.085);
  soft(bag,petrol,0,-.079,-.123,.31,.184,.097,.045);
  soft(bag,0x299da1,0,-.086,-.134,.293,.151,.096,.037);
  soft(bag,midnight,0,-.04,-.181,.245,.013,.008,.004);
  soft(bag,coral,-.096,-.067,-.189,.021,.057,.011,.004).rotation.z=.22;
  soft(bag,cream,0,.106,-.126,.099,.055,.012,.005);
  seam(bag,petrol,.006,[-.035,.09,-.134],[-.009,.12,-.134],[.011,.095,-.134],[.024,.108,-.134],[.035,.09,-.134]);
  oval(bag,coral,.022,.118,-.135,.008,.008,.004);
  // Side pocket with an enamel bottle.
  link(bag,cream,[.19,-.091,0],[.19,.057,0],.04);
  link(bag,coral,[.19,.057,0],[.19,.081,0],.029);
  soft(bag,petrol,.18,-.096,0,.105,.138,.14,.038);
}

let display;
function viewfinder() {
  return display ??= canvasTex(128,224,(ctx,w,h)=>{
    ctx.fillStyle='#131d2b';ctx.fillRect(0,0,w,h);
    const gradient = ctx.createLinearGradient(0,28,0,167);
    gradient.addColorStop(0,'#67b0da'); gradient.addColorStop(.53,'#f7dca0'); gradient.addColorStop(.54,'#637483'); gradient.addColorStop(1,'#2c3849');
    ctx.fillStyle=gradient;ctx.fillRect(4,26,w-8,150);
    ctx.fillStyle='#df453e';ctx.beginPath();ctx.arc(16,13,6,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='white';ctx.lineWidth=4;ctx.beginPath();ctx.arc(64,199,14,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#fff5bd';ctx.strokeRect(39,78,50,47);
    ctx.fillStyle='#efefef';ctx.fillRect(94,10,18,6);
  });
}

function phone(g, cloth, skin) {
  const a = joint(g,.216,1.19,0);
  const elbow = [.124,-.145,.205], wrist = [.122,.024,.422];
  link(a,cloth,[0,0,0],elbow,.103,.084);
  oval(a,cloth,...elbow,.086,.086,.086);
  link(a,cloth,elbow,wrist,.086,.061);
  link(a,cream,[.122,-.036,.345],[.122,-.011,.377],.072,.069);
  link(a,petrol,[.122,.011,.404],[.122,.041,.443],.064,.059);
  oval(a,skin,.114,.074,.454,.061,.077,.049);
  const device = joint(a,.091,.169,.463);
  device.rotation.x = .09;
  soft(device,ink,0,0,0,.153,.276,.029,.014);
  const screen = part(device,new THREE.MeshBasicMaterial({map:viewfinder()}),new THREE.PlaneGeometry(.131,.242),0,0,-.016);
  screen.rotation.y = Math.PI;
  for (let i=0;i<3;i++) oval(device,skin,.063,-.068+.026*i,.018,.038,.013,.012);
  oval(device,skin,.051,-.072,-.023,.014,.039,.013).rotation.z=.53;
  soft(device,midnight,-.038,.099,.017,.051,.05,.012,.006);
  for (const x of [-.05,-.026]) oval(device,0x526677,x,.099,.025,.01,.01,.004);
  a.userData.screen=screen;
  bakeGroup(a);
  return a;
}

function legs(g) {
  const hips = [];
  for (const s of [-1,1]) {
    const thigh = joint(g,s*.109,.772,0);
    const shin = joint(thigh,0,-.337,0);
    link(thigh,0x333f59,[0,0,0],[0,-.335,0],.108,.092);
    oval(thigh,0x333f59,0,-.334,0,.092,.091,.092);
    link(shin,0x333f59,[0,0,0],[0,-.27,0],.092,.073);
    link(shin,ink,[0,-.243,0],[0,-.279,0],.075);
    link(shin,cream,[0,-.277,0],[0,-.34,0],.058);
    soft(shin,cream,0,-.406,.045,.169,.058,.299,.028);
    soft(shin,petrol,0,-.364,.038,.16,.101,.284,.045);
    soft(shin,coral,0,-.351,-.086,.103,.062,.045,.015);
    oval(shin,cream,0,-.368,.145,.075,.042,.052);
    for (const z of [.059,.09]) soft(shin,cream,0,-.315,z,.09,.012,.016,.005);
    thigh.userData.knee=shin;
    bakeGroup(shin);
    bakeGroup(thigh,[shin]);
    hips.push(thigh);
  }
  return hips;
}

// Preserve jacket colour in deep street shadows. A soft edge light separates
// the character from distant shops without adding a light to the entire scene.
let fabric;
function clothLight(g) {
  if (!fabric) {
    fabric = bakedToon().clone();
    fabric.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        outgoingLight += diffuseColor.rgb * vec3(.18,.175,.16) + rim * vec3(.068,.092,.107);
        #include <opaque_fragment>
      `);
    };
    fabric.customProgramCacheKey = () => 'street-clothes';
  }
  g.traverse(o => { if (o.material === bakedToon()) o.material = fabric; });
}

export function makePed({ cloth: jacket=gold, variant=0, player=false, officer=false }={}) {
  const skin=[0xffc79f,0xe7a176,0xfbc6a0,0xe4a17e,0xffd2ac][variant];
  const hair=[0x3d2931,0x211f2a,0x67392b,0x553b36,0x2e2533][variant];
  const g = new THREE.Group(), torso = joint(g,0,.77,0);
  const upper = joint(torso,0,-.77,0);
  // The lower hem sits over the hips. A dropped hood, zip and striped
  // cuffs make the jacket readable even from the third-person camera.
  oval(upper,0x333f59,0,.771,0,.217,.11,.145);
  cloth(upper,jacket,[[.732,.185,.134],[.764,.223,.152],[.835,.242,.172],
    [.97,.218,.16],[1.115,.232,.17],[1.206,.244,.138],[1.262,.175,.116],[1.29,.1,.088]]);
  cloth(upper,player?0xdd7621:petrol,[[.727,.199,.145],[.764,.225,.153]]);
  link(upper,skin,[0,1.225,0],[0,1.376,0],.098);
  oval(upper,player?0xe78524:petrol,0,1.208,-.097,.234,.118,.136);
  oval(upper,jacket,0,1.264,-.094,.216,.093,.138);
  for (const s of [-1,1]) {
    const roll = oval(upper,jacket,s*.103,1.25,.077,.068,.059,.123);
    roll.rotation.y=s*.58;
    seam(upper,cream,.008,[s*.055,1.251,.152],[s*.064,1.171,.169],[s*.059,1.116,.174]);
    link(upper,ink,[s*.059,1.12,.173],[s*.059,1.096,.174],.01);
    oval(upper,jacket,s*.212,1.184,0,.111,.106,.106);
  }
  seam(upper,petrol,.007,[0,.739,.148],[0,.84,.173],[0,.97,.162],[0,1.11,.172],[0,1.256,.141]);
  soft(upper,cream,0,1.185,.166,.016,.047,.013,.005);
  head(upper,skin,hair,officer ? midnight : player ? ocean : [false,petrol,false,coral,false][variant],player || variant%2===0);
  if (officer) {
    for (const s of [-1,1]) soft(upper,0xe4f38a,s*.133,1.08,-.139,.05,.29,.022,.008);
    soft(upper,0xc8e935,0,1.046,-.16,.39,.102,.026,.01);
    soft(upper,0x26364d,0,1.046,-.178,.24,.072,.018,.005);
    for (let i=-2; i<=2; i++) soft(upper,cream,i*.04,1.046,-.19,.022,.04,.007,.002);
    soft(upper,0xfad75b,.104,1.128,.158,.069,.076,.021,.008);
    soft(upper,midnight,.205,.856,-.03,.104,.2,.127,.02);
  } else if (player) backpack(upper);
  const arm = joint(upper,-.223,1.19,0);
  link(arm,jacket,[0,0,0],[-.073,-.26,-.034],.104,.084);
  oval(arm,jacket,-.073,-.26,-.034,.085,.086,.086);
  link(arm,jacket,[-.073,-.26,-.034],[-.069,-.474,.061],.085,.063);
  link(arm,cream,[-.07,-.405,.03],[-.069,-.433,.043],.072,.07);
  link(arm,petrol,[-.069,-.474,.061],[-.067,-.513,.078],.064,.056);
  oval(arm,skin,-.066,-.557,.094,.053,.078,.056);
  const phoneArm = phone(upper,jacket,skin);
  bakeGroup(arm);
  bakeGroup(upper,[arm,phoneArm]);
  const hips = legs(g);
  // Stationary witnesses only animate the arm, so their remaining meshes can
  // share a single draw call. Keep each phone's screen independently lit.
  if (!player) bakeGroup(g,[phoneArm]);
  g.userData = { torso, legs:hips, arm, phoneArm, screen:phoneArm.userData.screen, radius:.38 };
  clothLight(g);
  return g;
}

export const makeWalker = (officer=false) => makePed({ player:true, officer, cloth:officer?0x233f68:gold });

// The foot returning to the front lifts at the knee. The other foot stays
// planted. Use actual travel rather than time so a blocked walker stands still.
export function animateWalker(g, distance, dt, aiming, calm) {
  const u=g.userData, ease=1-Math.exp(-dt*12);
  u.stride=(u.stride || 0)+distance*4.15;
  u.gait=(u.gait || 0)+((Math.abs(distance)>.0005 ? 1 : 0)-(u.gait || 0))*ease;
  const wave=Math.sin(u.stride), recovery=Math.cos(u.stride)*Math.sign(distance || 1);
  const amount=u.gait*(calm ? .68 : 1);
  // Lower the hips as the legs separate, keeping the planted heel on the ground.
  const drop=.62*(1-Math.cos(wave*amount*.52));
  for (const [i,leg] of u.legs.entries()) {
    const sign=i===0 ? 1 : -1;
    const knee=leg.userData.knee;
    const lift=Math.max(0,sign*recovery)*amount;
    knee.rotation.x+=(lift*.73-knee.rotation.x)*ease;
    const hip = -sign*wave*amount*.52-knee.rotation.x*.43;
    leg.rotation.x=hip;
    // Account for the shoe's offset and rounded sole. Roll onto the toe
    // instead of letting the front of a tilted sneaker sink into the kerb.
    const foot = hip + knee.rotation.x;
    const contact = .337*Math.cos(hip) + .407*Math.cos(foot) + .045*Math.sin(foot)
      + .1215*Math.abs(Math.sin(foot)) + .028;
    leg.position.y=Math.max(.772-drop,contact);
  }
  u.arm.rotation.x=wave*amount*.43-.09;
  u.phoneArm.rotation.x+=((aiming ? -.115 : .63)-u.phoneArm.rotation.x)*ease;
  u.torso.rotation.y=calm ? 0 : .068*wave*amount;
  u.torso.position.y=.77-drop;
}
