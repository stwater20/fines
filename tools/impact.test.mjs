import test from 'node:test';
import assert from 'node:assert/strict';
import { VehicleDamage, closingSpeed, collision, REPAIR_TIME, samplePeer } from '../assets/js/game/impact.js';
import { PATROL_PAINT, validPose, pose } from '../assets/js/game/online-protocol.js';

const car = () => ({ role:'car', x:0, z:0, h:0, half:2.15, vx:0, vz:22 });

test('a rear-end impact transfers momentum to traffic, not to a remote object', () => {
  const p = car(), c = { h:0, r:1.1, half:2.15, v:0 };
  assert.equal(collision(p, c, 0, -1), 22);
  assert.ok(c.v > p.vf && p.vf > 0);
  assert.ok(Math.abs(c.v + p.vf - 22) < 1e-9);
  const peer = Object.freeze({ ...c, peer:{}, vx:0, vz:-11 });
  assert.equal(collision(car(), peer, 0, -1), 33);
});

test('a parallel scrape and a receding vehicle have no closing speed', () => {
  assert.equal(closingSpeed(car(), car(), 0, -1), 0);
  assert.equal(closingSpeed(car(), {h:0,v:25}, 0, -1), 0);
  const p = { ...car(), vx:4 };
  assert.equal(collision(p, null, -1, 0), 4);
  assert.ok(p.vx < 0);
  assert.equal(p.vz, 22);
});

test('a single crash warns, contacts are debounced, and repairs protect the respawn', () => {
  const d = new VehicleDamage();
  assert.equal(d.hit(5), false);
  assert.equal(d.hit(90), true);
  assert.equal(d.health, 32);
  assert.equal(d.hit(90), false);
  d.advance(.73);
  assert.equal(d.hit(24), true);
  assert.equal(d.health, 0);
  assert.ok(d.wrecked);
  assert.equal(d.advance(REPAIR_TIME - .1), false);
  assert.equal(d.hit(30), false);
  assert.equal(d.advance(.11), true);
  assert.equal(d.health, 100);
  assert.equal(d.hit(30), false);
  assert.equal(d.wrecked, false);
  assert.equal(d.advance(3), false);
  assert.equal(d.hit(30), true);
});

test('a spawn, a stale packet and a teleport do not synthesize collision velocity', () => {
  const v = {};
  samplePeer(v, [5,0], 0);
  assert.equal(v.vx, 0);
  const next = [8,-1.5];
  samplePeer(v, next, 150);
  assert.equal(v.vx,20);
  assert.equal(v.vz,-10);
  samplePeer(v, next, 480);
  assert.equal(v.vx,0);
  samplePeer(v, [20,0], 1150);
  assert.equal(v.vx,0);
  samplePeer(v, [100,300], 1300);
  assert.equal(v.vz,0);
  assert.equal(v.jumped,true);
  samplePeer(v, [100,301], 1450);
  assert.equal(v.jumped,false);
});

test('police paint and wreck state travel in a valid car pose, separate from helmets', () => {
  const mesh = { position:{y:.12}, rotation:{z:-.09} };
  const encode = fields => pose({ ...car(), ...fields }, 'pickup', 0x112233, mesh);
  const police = encode({ officer:true, wrecked:true });
  assert.ok(validPose(police));
  assert.deepEqual(police.slice(3,6), [16,0,PATROL_PAINT]);
  assert.deepEqual(encode({ helmet:true }).slice(3,6), [0,5,0x112233]);
  assert.equal(encode({role:'scooter',helmet:true})[3],16);
  assert.equal(encode({role:'scooter',wrecked:true})[3],0);
});
