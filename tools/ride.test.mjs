import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Trip } from '../assets/js/ride/trip.js';
import { LANE, FINISH, END, GATES, ZONES, limitAt, height, offset, pitch, yaw, lamp } from '../assets/js/ride/road.js';
import { powertrain } from '../assets/js/ride/sound.js';

const DT = 1 / 30;
const car = (lane, s, speed) => ({ lane, x: (lane - 1) * LANE, type: 0, s, speed });
const events = (ride, type) => ride.events.filter(([name]) => name === type).length;

test('ride gates are in order, signs change at zone boundaries and the road descends into the tunnel', () => {
  assert.equal(END.at, FINISH);
  for (const [i, gate] of GATES.entries()) {
    assert.ok(gate.at > (GATES[i - 1]?.at ?? 0) && gate.at < FINISH);
    assert.ok([0, 1, 2].includes(gate.lane));
  }
  for (const [i, [start, limit]] of ZONES.entries()) {
    if (i) assert.equal(limitAt(start - .01), ZONES[i - 1][1]);
    assert.equal(limitAt(start), limit);
  }
  assert.ok(height(3500) < Math.min(height(3100), height(3900)));
  for (let s = 0; s <= FINISH; s += 5) {
    assert.ok([height(s), offset(s), pitch(s), yaw(s)].every(Number.isFinite));
    assert.ok(lamp(s) >= 0 && lamp(s) <= 1);
  }
});

test('cruising in the middle lane finishes once and only earns the middle gates', () => {
  const ride = new Trip();
  assert.deepEqual(ride.cars, new Trip().cars);
  for (let i = 0; i < 300 / DT && !ride.done; i++) ride.step(DT, false, false);
  assert.equal(ride.s, FINISH);
  assert.equal(ride.remaining, 0);
  assert.equal(ride.gate, END);
  assert.equal(ride.checked, GATES.length);
  assert.equal(ride.passed, GATES.filter(g => g.lane === 1).length);
  assert.equal(ride.hits + ride.fines, 0);
  assert.equal(ride.score, 50 + 10 * ride.passed);
  const time = ride.time;
  ride.step(DT, true, false);
  ride.change(-1);
  assert.equal(ride.time, time);
  assert.equal(ride.lane, 1);
  assert.equal(events(ride, 'finish'), 1);
});

test('following the directions with cruise control can score 100 at both 30 and 60 Hz', () => {
  for (const hz of [30, 60]) {
    const ride = new Trip();
    for (let i = 0; i < 300 * hz && !ride.done; i++) {
      if (ride.turn && ride.nextDist < 175 && !ride.blocked(ride.lane + ride.turn)) ride.change(ride.turn);
      ride.step(1 / hz, false, false);
      assert.ok(ride.kmh <= ride.limit + .5);
      assert.ok(ride.near >= 0 && ride.near <= 1);
    }
    assert.ok(ride.done);
    assert.equal(ride.hits + ride.fines, 0);
    assert.equal(events(ride, 'gate'), GATES.length);
    assert.equal(ride.score, 100);
  }
});

test('lane changes account for blind spots, closing speeds, the road edge and ongoing steering', () => {
  const ride = new Trip();
  ride.kmh = 72;
  for (const obstacle of [car(0, -2, 20), car(0, -12, 30), car(0, 10, 10)]) {
    ride.cars = [obstacle];
    ride.change(-1);
    assert.equal(ride.lane, 1);
    assert.equal(ride.blink, 0);
  }
  assert.equal(events(ride, 'warn'), 3);
  ride.cars = [car(0, -12, 15)];
  ride.change(-1);
  ride.change(1);
  ride.step(DT, false, false);
  assert.equal(ride.signal, -1);
  assert.ok(ride.x < 0 && ride.x > -LANE);
  for (let i = 0; i < 60; i++) ride.step(DT, false, false);
  ride.change(-1);
  assert.equal(ride.lane, 0);
  assert.ok(Math.abs(ride.x + LANE) < .01);
  assert.equal(ride.signal, 0);
  assert.equal(events(ride, 'signal'), 1);
});

test('a front impact slows the bike and deducts ten points once, traffic behind brakes', () => {
  const ride = new Trip();
  ride.cars = [car(1, 3.6, 8), car(1, -6, 30)];
  ride.kmh = 108;
  ride.step(DT, true, false);
  assert.ok(ride.impact > 0 && ride.kmh < ride.cars[0].speed * 3.6);
  assert.ok(ride.cars[1].brake && ride.cars[1].s < ride.s);
  for (let i = 0; i < 90; i++) ride.step(DT, false, false);
  assert.equal(ride.hits, 1);
  assert.equal(events(ride, 'hit'), 1);
  assert.equal(ride.score, 40);
  assert.equal(ride.impact, 0);
});

test('speeding through the correct lane misses the gate, sustained speeding incurs a fine', () => {
  const ride = new Trip();
  ride.cars = [];
  ride.s = GATES[0].at - .1;
  ride.lane = GATES[0].lane;
  ride.x = (ride.lane - 1) * LANE;
  ride.kmh = limitAt(ride.s) + 15;
  ride.step(DT, true, false);
  assert.equal(ride.cruise, false);
  assert.equal(ride.checked, 1);
  assert.equal(ride.passed + ride.fines, 0);
  assert.equal(events(ride, 'miss'), 1);
  for (let i = 0; i < 60; i++) ride.step(DT, true, false);
  assert.equal(ride.fines, 1);
  assert.equal(events(ride, 'speed'), 1);
  assert.equal(ride.score, 45);
  for (let i = 0; i < 150; i++) ride.step(DT, false, true);
  assert.equal(ride.kmh, 0);
  assert.equal(ride.over, 0);
  ride.hits = 5;
  assert.equal(ride.score, 0);
});

test('holding the accelerator through a collision does not keep deducting points', () => {
  const ride = new Trip();
  for (let i = 0; i < 30 * 60; i++) ride.step(DT, true, false);
  assert.equal(ride.hits, 1);
  assert.equal(ride.cruise, true);
  ride.step(DT, false, false);
  ride.step(DT, true, false);
  assert.equal(ride.cruise, false);
});

test('the six-speed gearbox revs from idle, holds a gear near the shift point and limits RPM', () => {
  const idle = powertrain(0, 0);
  assert.equal(idle.gear, 1);
  assert.ok(idle.rpm > 0 && idle.rpm < powertrain(0, 1).rpm);
  let engine = idle;
  for (let speed = 1; speed <= 176; speed++) {
    const next = powertrain(speed, 1, engine.gear);
    if (next.gear !== engine.gear) {
      assert.equal(next.gear, engine.gear + 1);
      assert.ok(next.rpm < engine.rpm);
      assert.equal(powertrain(speed - 1, 0, next.gear).gear, next.gear);
    }
    engine = next;
  }
  assert.equal(engine.gear, 6);
  assert.equal(powertrain(220, 1, 6).rpm, 10000);
  assert.deepEqual(powertrain(0, 0, 6), idle);
});
