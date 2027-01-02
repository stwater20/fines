// Pointer events, rather than click, also fire for the second thumb.
// Each pointer/physical key owns its own press until it is released.
export function bindControls(pads,enabled,turn) {
  const keys={gas:false,brake:false,l:false,r:false};
  const held=new Map();
  const doc=pads.gas.ownerDocument;
  const targets=new Map(Object.entries(pads).map(([id,button])=>[button,id]));
  const steering=id=>id==='l'||id==='r';
  function press(source,id) {
    const was=held.get(source);
    if(was===id)return;
    if(id)held.set(source,id);else held.delete(source);
    for(const action of [was,id])if(action) {
      const value=[...held.values()].includes(action);
      keys[action]=value;
      pads[action].classList.toggle('held',value);
    }
    if(steering(id))turn(id==='l'?-1:1);
  }
  for(const [id,b] of Object.entries(pads)) {
    b.onpointerdown=e=>{
      if(!enabled()||e.button!==0)return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      press(e.pointerId,id);
    };
    b.onpointermove=e=>{
      if(!enabled()||!b.hasPointerCapture(e.pointerId))return;
      const hit=doc.elementFromPoint(e.clientX,e.clientY)?.closest('button');
      const dest=targets.get(hit);
      if(dest && steering(id)===steering(dest))press(e.pointerId,dest);
    };
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>press(e.pointerId,null);
    b.oncontextmenu=e=>e.preventDefault();
    // Keyboard activation & assistive technologies generate detail=0.
    b.onclick=e=>{
      if(enabled() && !e.detail && steering(id))turn(id==='l'?-1:1);
    };
  }
  const map={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',Space:'brake',
    KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'};
  return {keys,down(e){
    if(!enabled()||!map[e.code])return false;
    e.preventDefault();
    if(!e.repeat)press(e.code,map[e.code]);
    return true;
  },up(e){press(e.code,null);},release(){
    for(const source of [...held.keys()])press(source,null);
  }};
}
