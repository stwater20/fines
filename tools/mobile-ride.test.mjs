import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindRidePad } from '../assets/js/ride/controls.js';
import { Trip } from '../assets/js/ride/trip.js';

function setup(changeLane) {
  const doc = new EventTarget(), pad = new EventTarget();
  const held = new Set(), turns = [], buttons = {};
  let running = true, target;
  for (const pair of [['left', 'right'], ['brake', 'gas']]) {
    for (const id of pair) {
      const classes = new Set();
      buttons[id] = {
        id, parentElement: pair, closest() { return this; },
        setPointerCapture() {}, get pressed() { return classes.has('pressed'); },
        classList: { add: key => classes.add(key), remove: key => classes.delete(key) }
      };
    }
  }
  pad.ownerDocument = doc;
  pad.closest = () => target;
  doc.elementFromPoint = x => buttons[x] || null;
  const reset = bindRidePad(pad, held, () => running, changeLane ?? (d => turns.push(d)));
  function send(type, pointerId, hit, options = {}) {
    target = buttons[hit];
    const event = Object.assign(new Event(type, {cancelable: true}), {
      pointerId, clientX: hit, button: 0, pointerType: 'touch', ...options,
    });
    (type === 'pointerdown' || type === 'click' ? pad : doc).dispatchEvent(event);
    return event;
  }
  return { buttons, turns, held, send, reset, run(value) { running = value; } };
}

test('night ride: sub-frame pedal taps release cruise, cancelled presses leave no input', () => {
  const {send,reset,held} = setup();
  const trip = new Trip();
  send('pointerdown',1,'brake');
  send('pointerup',1);
  assert.equal(held.size,0);
  trip.step(1/90,false,reset.takeTap()==='brake');
  assert.equal(trip.cruise,false);
  assert.equal(reset.takeTap(),undefined);
  for (const event of ['pointercancel','lostpointercapture','pointermove']) {
    send('pointerdown',2,'gas');
    send(event,2,null);
    assert.equal(reset.takeTap(),undefined);
    reset();
  }
  send('pointerdown',2,'gas');
  send('pointermove',2,'brake');
  assert.equal(reset.takeTap(),'brake');
  send('pointerup',2);
  assert.equal(reset.takeTap(),undefined);
});

test('night ride: one thumb changes lanes while the other slides between pedals', () => {
  const trip = new Trip();
  trip.kmh = 50;
  trip.cars = [];
  const { buttons, send, held } = setup(dir => trip.change(dir));
  const step = () => trip.step(1 / 30, held.has('gas'), held.has('brake'));
  assert.ok(send('pointerdown', 1, 'gas').defaultPrevented);
  send('pointerdown', 2, 'left');
  step();
  assert.equal(trip.lane, 0);
  assert.ok(!trip.cruise && trip.kmh > 50);
  send('pointercancel', 2);
  assert.ok(!buttons.left.pressed && buttons.gas.pressed);
  send('pointermove', 1, 'brake');
  assert.ok(!buttons.gas.pressed && buttons.brake.pressed);
  step();
  assert.ok(trip.kmh < 50);
  send('pointermove', 1, 'right');
  assert.ok(!buttons.brake.pressed && !buttons.right.pressed);
  assert.equal(held.size, 0);
  send('pointermove', 1, 'gas');
  assert.ok(held.has('gas'));
  send('pointerup', 1);
  assert.equal(held.size, 0);
});

test('night ride: capture loss and pointerup only release the last thumb on a pedal', () => {
  const { buttons, held, send } = setup();
  send('pointerdown', 1, 'gas');
  send('pointerdown', 2, 'gas');
  send('pointerup', 1);
  send('lostpointercapture', 1);
  assert.ok(buttons.gas.pressed && held.has('gas'));
  send('lostpointercapture', 2);
  assert.ok(!buttons.gas.pressed && !held.has('gas'));
  send('pointermove', 2, 'brake');
  assert.equal(held.size, 0);
});

test('night ride: one direction change per press, no repeats after drift or synthetic click', () => {
  const { send, turns, buttons } = setup();
  send('pointerdown', 1, 'left');
  for (const hit of ['left', null, 'left', 'gas', 'right', 'right']) send('pointermove', 1, hit);
  assert.ok(buttons.right.pressed && !buttons.left.pressed && !buttons.gas.pressed);
  send('pointerup', 1);
  send('click', 1, 'left', {detail: 1});
  assert.deepEqual(turns, [-1, 1]);
  send('click', -1, 'left', {detail: 0, pointerType: ''});
  assert.deepEqual(turns, [-1, 1, -1]);
});

test('night ride: reset disarms all contacts and stale events cannot restart input', () => {
  const { buttons, send, held, reset, run, turns } = setup();
  send('pointerdown', 1, 'brake');
  send('pointerdown', 2, 'right');
  run(false);
  reset();
  send('pointerdown', 3, 'gas');
  send('click', -1, 'left', {detail: 0, pointerType: ''});
  run(true);
  send('pointermove', 1, 'gas');
  send('pointermove', 2, 'left');
  send('pointermove', 3, 'gas');
  assert.ok(!Object.values(buttons).some(b => b.pressed));
  assert.equal(held.size, 0);
  assert.deepEqual(turns, [1]);
  send('pointerdown', 1, 'gas');
  assert.ok(held.has('gas'));
});

test('night ride: ignore secondary mouse clicks and release outside without pointer capture', () => {
  const { send, held, buttons } = setup();
  buttons.gas.setPointerCapture = () => { throw new Error('capture unavailable'); };
  send('pointerdown', 1, 'gas', {button: 2, pointerType: 'mouse'});
  assert.equal(held.size, 0);
  send('pointerdown', 1, 'gas', {pointerType: 'mouse'});
  assert.ok(held.has('gas'));
  send('pointermove', 1, 'gas', {buttons: 0, pointerType: 'mouse'});
  assert.equal(held.size, 0);
});
