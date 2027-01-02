import test from 'node:test';
import assert from 'node:assert/strict';
import { bindActions, bindDrivingPads } from '../assets/js/game/touch.js';
import { bindPhotoGesture } from '../assets/js/game/photo.js';

function controls() {
  const keys = {}, actions = [];
  const buttons = {};
  for (const [key, x] of Object.entries({ left:32, right:104, space:240, down:312, up:384, Tab:456 })) {
    buttons[key] = Object.assign(new EventTarget(), {
      x, dataset:key === 'Tab' ? { tap:key } : { k:key },
      classList:new Set(), setPointerCapture(){},
      closest(){return this.dataset.k ? this : null;},
      getBoundingClientRect(){ return { left:x-32,right:x+32,top:8,bottom:72,width:64,height:64 }; },
    });
    buttons[key].classList.remove = buttons[key].classList.delete;
  }
  const root = {
    querySelectorAll:s => Object.values(buttons).filter(b => s === '[data-k]' ? b.dataset.k : b.dataset.tap),
    contains:b => Object.values(buttons).includes(b),
    ownerDocument:{ elementFromPoint:(x,y) => Object.values(buttons).find(b => Math.abs(x-b.x)<=32 && y>=8 && y<=72) },
  };
  const reset = bindDrivingPads(root, keys);
  const clear = bindActions(root, action => actions.push(action));
  function send(from, type, pointerId=1, x=buttons[from].x, y=40, detail=1) {
    buttons[from].dispatchEvent(Object.assign(new Event(type), { pointerId, clientX:x, clientY:y, detail, button:0 }));
  }
  return {keys, buttons, reset, clear, send, actions};
}

test('sliding across steering pads leaves gas held and cancellation releases only its finger', () => {
  const { keys, reset, send } = controls();
  send('left', 'pointerdown', 1);
  send('up', 'pointerdown', 2);
  send('left', 'pointermove', 1, -22);
  assert.deepEqual(keys,{left:false,up:true});
  send('left', 'pointermove', 1, 104);
  assert.equal(keys.right,true);
  send('left', 'pointercancel', 1);
  assert.deepEqual(keys,{left:false,up:true,right:false});
  send('up', 'pointerdown', 3);
  send('up', 'lostpointercapture', 2);
  assert.equal(keys.up,true);
  send('up', 'pointerup', 3);
  assert.equal(keys.up,false);
  send('up', 'pointerdown', 4);
  reset();
  assert.equal(keys.up,false);
  send('up', 'pointermove', 4, 104);
  assert.equal(keys.right,false);
});

test('narrow gutters keep the previous press, drift across groups cannot activate a pedal or steer', () => {
  const { keys, reset, send, buttons } = controls();
  send('left','pointerdown',1);
  send('up','pointerdown',2);
  send('left','pointermove',1,67);
  send('up','pointermove',2,346);
  assert.deepEqual(keys,{ left:true, up:true });
  send('up','pointermove',2,312);
  assert.deepEqual(keys,{ left:true, up:false, down:true });
  assert.ok(buttons.down.classList.has('on') && !buttons.up.classList.has('on'));
  send('left','pointermove',1,384);
  send('up','pointermove',2,104);
  assert.deepEqual(reset.sample(.016),{ left:false, up:false, down:false });
  send('left','pointermove',1,104);
  send('up','pointermove',2,384);
  assert.deepEqual(keys,{ left:false, up:true, down:false, right:true });
});

test('a tap between frames is sampled, a long hold has no extra steering on release', () => {
  for (const fps of [20,30,60,120]) {
    const { reset, send } = controls();
    const dt = 1/fps;
    send('right','pointerdown');
    send('right','pointerup');
    send('right','lostpointercapture');
    let amount = 0;
    for (let i=0; i<fps; i++) amount += Number(reset.sample(dt).right) * dt;
    assert.ok(Math.abs(amount - .045) < 1e-8);
    send('left','pointerdown');
    for (let i=0; i<fps; i++) assert.equal(reset.sample(dt).left,true);
    send('left','pointerup');
    assert.equal(reset.sample(dt).left,false);
    send('up','pointerdown');
    send('up','pointerup');
    assert.equal(reset.sample(dt).up,true);
    assert.equal(reset.sample(dt).up,false);
  }
});

test('lost capture, slide reversal and pausing discard buffered taps', () => {
  const { reset, send } = controls();
  send('left','pointerdown');
  send('left','lostpointercapture');
  assert.equal(reset.sample(.016).left,false);
  send('left','pointerdown');
  send('left','pointermove',1,104);
  send('left','pointerup');
  assert.deepEqual(reset.sample(.016), { left:false, right:true });
  reset();
  assert.deepEqual(reset.sample(.016), { left:false, right:false });
});

test('the second thumb can use actions, with no duplicates or activation after a cancellation', () => {
  const { send, clear, buttons, keys, actions } = controls();
  send('up','pointerdown',1);
  send('Tab','pointerdown',2);
  assert.equal(actions.length,0);
  send('Tab','pointerup',2);
  send('Tab','click',2);
  assert.deepEqual(actions,['Tab']);
  assert.equal(keys.up,true);
  send('Tab','pointerdown',3);
  send('Tab','pointerup',3,391);
  send('Tab','pointerdown',4);
  send('Tab','pointercancel',4);
  send('Tab','pointerup',4);
  send('Tab','pointerdown',5);
  clear();
  send('Tab','pointerup',5);
  send('Tab','pointerdown',6);
  buttons.Tab.dataset.tap = 'KeyV';
  send('Tab','pointerup',6);
  assert.deepEqual(actions,['Tab']);
  send('Tab','click',0,456,40,0);
  assert.deepEqual(actions,['Tab','KeyV']);
});

test('pinch zoom is bounded, lifting one finger resumes camera drag without jumping', () => {
  const canvas = { setPointerCapture(){} }, moves = [], zooms = [];
  const zoom = { value:'100', min:'70', max:'170', get valueAsNumber(){ return Number(this.value); } };
  const release = bindPhotoGesture(canvas,(x,y)=>moves.push([x,y]),zoom,()=>zooms.push(zoom.valueAsNumber));
  const at = (pointerId,clientX,clientY=0) => ({ pointerId,clientX,clientY,button:0 });
  canvas.onpointerdown(at(1,0));
  canvas.onpointermove(at(1,2));
  canvas.onpointerdown(at(2,102));
  canvas.onpointermove(at(2,152));
  canvas.onpointermove(at(2,222));
  canvas.onpointermove(at(2,42));
  assert.deepEqual(zooms,[150,170,70]);
  canvas.onpointercancel(at(1,2));
  canvas.onpointermove(at(2,44,1));
  release();
  canvas.onpointermove(at(2,50));
  assert.deepEqual(moves,[[2,0],[2,1]]);
});
