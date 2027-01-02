// Pointer events, rather than click, also fire for the second thumb.
// Each pointer/physical key owns its own press until it is released.
export function bindControls(pads,enabled) {
  const keys={gas:false,brake:false,l:false,r:false};
  const held=new Map();
  const doc=pads.gas.ownerDocument;
  const targets=new Map(Object.entries(pads).map(([id,button])=>[button,id]));
  const steering=id=>id==='l'||id==='r';
  // A tap can start and finish between animation frames. Keep just the first
  // 50 ms of input, including any frames already spent holding the key.
  let tap=null,remaining=0;
  function pulse(id){
    tap=id;remaining=id ? .05 : 0;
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
    if((keys.l&&keys.r)||(cancel&&was===tap))pulse(null);
    else if(fresh)pulse(id);
  }
  for(const [id,b] of Object.entries(pads)) {
    b.onpointerdown=e=>{
      if(!enabled()||e.button!==0)return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      press(e.pointerId,id);
    };
    b.onpointermove=e=>{
      if(!enabled()||!held.has(e.pointerId)||!b.hasPointerCapture(e.pointerId))return;
      const hit=doc.elementFromPoint(e.clientX,e.clientY)?.closest('button');
      const dest=targets.get(hit);
      if(dest && steering(id)===steering(dest))press(e.pointerId,dest);
    };
    b.onpointerup=e=>press(e.pointerId,null);
    b.onlostpointercapture=b.onpointercancel=e=>press(e.pointerId,null,true);
    b.oncontextmenu=e=>e.preventDefault();
    // Keyboard activation & assistive technologies generate detail=0.
    b.onclick=e=>{
      if(enabled()&&!e.detail&&steering(id)&&!keys.l&&!keys.r)pulse(id);
    };
  }
  const map={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',Space:'brake',
    KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'};
  return {keys,sample(dt){
    const step=Math.min(dt,.08);
    const weight=step>0?Math.min(1,remaining/step):0;
    const l=keys.l?1:tap==='l'?weight:0;
    const r=keys.r?1:tap==='r'?weight:0;
    if(remaining&&step>0){
      remaining-=step;
      if(remaining<1e-8)pulse(null);
    }
    return {gas:keys.gas,brake:keys.brake,l,r};
  },down(e){
    if(!enabled()||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return false;
    const button=targets.get(e.target);
    const action=steering(button)&&(e.code==='Space'||e.code==='Enter')?button:map[e.code];
    if(!action)return false;
    e.preventDefault();
    if(!e.repeat)press(e.code,action);
    return true;
  },up(e){press(e.code,null);},release(){
    for(const source of [...held.keys()])press(source,null);
    pulse(null);
  }};
}
