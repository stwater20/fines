// Pointer events, rather than click, also fire for the second thumb.
// Each pointer/physical key owns its own press until it is released.
export function bindControls(pads,enabled,rail) {
  const keys={gas:false,brake:false,l:false,r:false};
  const held=new Map(),contacts=new Set();
  let slider=null, pedalTap=null;
  const doc=pads.gas.ownerDocument;
  const targets=new Map(Object.entries(pads).map(([id,button])=>[button,id]));
  const steering=id=>id==='l'||id==='r';
  // A tap can start and finish between animation frames. Keep just the first
  // 50 ms of input, including any frames already spent holding the key.
  let tap=null,remaining=0,strength=1;
  function pulse(id,level=1){
    strength=level;tap=id;remaining=id ? .05 : 0;
  }
  function press(source,id,cancel=false) {
    const was=held.get(source)??null;
    if(was===id)return;
    const fresh=steering(id)&&!keys[id];
    if(id)held.set(source,id);else held.delete(source);
    for(const action of [was,id])if(action) {
      const value=[...held.values()].includes(action);
      keys[action]=value;
      pads[action].classList.toggle('held',value);
    }
    if(id&&!steering(id))pedalTap=id;
    if(cancel&&was===pedalTap)pedalTap=null;
    if((keys.l&&keys.r)||(cancel&&was===tap))pulse(null);
    else if(fresh)pulse(id);
  }
  // Measure once, before a button can move under the thumb. The middle
  // is neutral. Full lock is reachable without driving a finger off screen.
  function slide(e) {
    const {left,top,bottom,width}=slider.bounds;
    const x=(e.clientX-left)*2/width-1;
    const inside=Math.abs(x)<=1.35&&e.clientY>=top-20&&e.clientY<=bottom+20;
    const level=inside?Math.max(0,Math.min(1,(Math.abs(x)-.10)/.69)):0;
    const sign=level?Math.sign(x):0;
    const value=sign*level*(.55+.45*level);
    if(slider.value===value)return;
    if(!sign)pulse(null);
    else if(sign!==Math.sign(slider.value))pulse(sign<0?'l':'r',Math.abs(value));
    else strength=Math.abs(value);
    slider.value=value;
    rail.style.setProperty('--thumb',50+value*36+'%');
  }
  function end(e,cancel=false){
    if(!contacts.delete(e.pointerId))return;
    if(slider?.pointer===e.pointerId){
      slider=null;
      rail.style.removeProperty('--thumb');
      if(cancel)pulse(null);
    }else press(e.pointerId,null,cancel);
  }
  for(const [id,b] of Object.entries(pads)) {
    b.onpointerdown=e=>{
      if(!enabled()||e.button!==0)return;
      e.preventDefault();
      const analogue=steering(id)&&rail?.dataset.method==='slide';
      if(analogue&&slider)return;
      b.setPointerCapture(e.pointerId);
      contacts.add(e.pointerId);
      if(analogue){
        slider={pointer:e.pointerId,bounds:rail.getBoundingClientRect(),value:0};
        pulse(null);slide(e);
      }else press(e.pointerId,id);
    };
    b.onpointermove=e=>{
      if(!enabled()||!contacts.has(e.pointerId)||!b.hasPointerCapture(e.pointerId))return;
      if(slider?.pointer===e.pointerId)return slide(e);
      const hit=doc.elementFromPoint(e.clientX,e.clientY)?.closest('button');
      const dest=targets.get(hit);
      // Keep tracking a finger outside its pair, but release the old input.
      // Sliding back onto either of its original controls re-engages it.
      if(dest&&steering(id)===steering(dest))press(e.pointerId,dest);
      else press(e.pointerId,null,true);
    };
    b.onpointerup=e=>end(e);
    b.onlostpointercapture=b.onpointercancel=e=>end(e,true);
    b.oncontextmenu=e=>e.preventDefault();
    // Keyboard activation & assistive technologies generate detail=0.
    b.onclick=e=>{
      if(!enabled()||e.detail||slider)return;
      if(!steering(id))pedalTap=id;
      else if(!keys.l&&!keys.r)pulse(id);
    };
  }
  const map={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',Space:'brake',
    KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'};
  return {keys,sample(dt){
    const step=Math.min(dt,.08);
    const weight=step>0?Math.min(1,remaining/step):0;
    const axis=slider?.value??0;
    const l=keys.l?1:axis<0?-axis:tap==='l'?weight*strength:0;
    const r=keys.r?1:axis>0?axis:tap==='r'?weight*strength:0;
    const gas=keys.gas||pedalTap==='gas',brake=keys.brake||pedalTap==='brake';
    pedalTap=null;
    if(remaining&&step>0){
      remaining-=step;
      if(remaining<1e-8)pulse(null);
    }
    return {gas,brake,l,r};
  },down(e){
    if(!enabled()||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return false;
    const button=targets.get(e.target);
    const action=steering(button)&&(e.code==='Space'||e.code==='Enter')?button:map[e.code];
    if(!action)return false;
    e.preventDefault();
    if(!e.repeat)press(e.code,action);
    return true;
  },up(e){press(e.code,null);},release(){
    for(const pointerId of contacts)end({pointerId},true);
    for(const source of [...held.keys()])press(source,null);
    pedalTap=null;
    pulse(null);
  }};
}
