import test from 'node:test';
import assert from 'node:assert/strict';
import { bindDrivingPads } from '../assets/js/game/touch.js';

test('sliding across steering pads leaves gas held and cancellation releases only its finger', () => {
  const keys = {};
  const buttons = ['left','right','up'].map(k => Object.assign(new EventTarget(), {
    dataset:{ k }, classList:{ add(){}, remove(){} }, setPointerCapture(){}, closest(){return this;},
  }));
  const reset = bindDrivingPads({
    querySelectorAll:() => buttons,
    contains:b => buttons.includes(b),
    ownerDocument:{ elementFromPoint:x => buttons[x] },
  }, keys);
  function send(from, type, pointerId, x) {
    buttons[from].dispatchEvent(Object.assign(new Event(type), { pointerId, clientX:x, button:0 }));
  }
  send(0, 'pointerdown', 1);
  send(2, 'pointerdown', 2);
  send(0, 'pointermove', 1, -1);
  assert.deepEqual(keys,{left:false,up:true});
  send(0, 'pointermove', 1, 1);
  assert.equal(keys.right,true);
  send(0, 'pointercancel', 1);
  assert.deepEqual(keys,{left:false,up:true,right:false});
  send(2, 'pointerdown', 3);
  send(2, 'lostpointercapture', 2);
  assert.equal(keys.up,true);
  send(2, 'pointerup', 3);
  assert.equal(keys.up,false);
  send(2, 'pointerdown', 4);
  reset();
  assert.equal(keys.up,false);
  send(2, 'pointermove', 4, 1);
  assert.equal(keys.right,false);
});
